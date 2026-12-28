// ═══════════════════════════════════════════════════════════════════════
// SABOOT.in — Admin Control Plane API pure logic & security guards
//
// Compatible with both Deno (Supabase Edge Functions) and Node.js / Vitest.
// Zero external dependencies; uses standard WebCrypto APIs only.
// ═══════════════════════════════════════════════════════════════════════

import {
  buildAndSignLicenseJwt,
  calculateLicenseExpiry,
  LICENSE_ISSUER,
  VALID_PLANS
} from '../razorpay-webhook/pure.ts';

export type AdminPlan = 'starter' | 'claimradar' | 'warehouse';
export type BillingCycle = 'monthly' | 'annual' | 'custom';
export type LicenseStatus =
  | 'active'
  | 'expired'
  | 'revoked'
  | 'halted'
  | 'payment_failed'
  | 'cancelled';

/**
 * Canonical plan pricing in INTEGER PAISE (Rule 8).
 * Matches claimproof/src/config/plans.ts:
 * - Starter: ₹349/mo | ₹2,499/yr
 * - ClaimRadar Pro: ₹599/mo | ₹4,499/yr
 * - Warehouse: ₹1,199/mo | ₹8,999/yr
 */
export const PLAN_PRICING_PAISE: Record<AdminPlan, { monthly: number; annual: number }> = {
  starter: { monthly: 34900, annual: 249900 },
  claimradar: { monthly: 59900, annual: 449900 },
  warehouse: { monthly: 119900, annual: 899900 }
};

import {
  BASE_SECURITY_HEADERS,
  BoundedSlidingWindowRateLimiter,
  buildRateLimitHeaders,
  extractClientIp,
  type RateLimitResult
} from '../_shared/security.ts';

export const ADMIN_SECURITY_HEADERS: Record<string, string> = {
  ...BASE_SECURITY_HEADERS
};

export interface VerifiedAdminContext {
  userId: string;
  email: string;
  role: string;
  aal: string;
  ipHash: string | null;
}

export interface AuthGuardConfig {
  allowedEmails: string[];
  /** Unit-test escape hatch ONLY; defaults to false (strict aal2 enforcement). */
  allowBypassMfaForUnitTest?: boolean;
  /** Optional Cloudflare Access zero-trust dual gate. */
  requireCfAccess?: boolean;
  cfAccessAud?: string;
  cfAccessTeamDomain?: string;
}

const VALID_BILLING_CYCLES = new Set<string>(['monthly', 'annual', 'custom']);
const VALID_ADMIN_LICENSE_STATUSES = new Set<string>([
  'active',
  'expired',
  'revoked',
  'halted',
  'payment_failed',
  'cancelled',
  'refunded'
]);

function safeDecodeParam(raw: string): string | null {
  try {
    const decoded = decodeURIComponent(raw).trim();
    return decoded.length > 0 && decoded.length <= 256 ? decoded : null;
  } catch {
    return null;
  }
}

function stripRawTokenForList(lic: LicenseRow): LicenseRow {
  const { token, ...rest } = lic;
  if (!token) return lic;
  return {
    ...rest,
    signed_token_hash: rest.signed_token_hash ?? null
  };
}
const FORBIDDEN_PROTO_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const UTR_REGEX = /^[A-Za-z0-9_-]{6,64}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[+\d][\d\s-]{6,20}$/;

/**
 * Sanitizes free-text notes/reasons: strips ASCII control chars and trims to max length.
 */
export function sanitizeAdminText(input: unknown, maxLen = 500): string {
  if (typeof input !== 'string') return '';
  return input
    // eslint-disable-next-line no-control-regex
    .replace(/[\x00-\x1F\x7F]/g, '')
    .trim()
    .slice(0, maxLen);
}

/**
 * Validates that a JSON object has no prototype-pollution keys and no unknown fields.
 */
export function validateStrictObject(
  body: Record<string, unknown>,
  allowedKeys: string[]
): { ok: true } | { ok: false; error: string } {
  const allowed = new Set(allowedKeys);
  for (const key of Object.keys(body)) {
    if (FORBIDDEN_PROTO_KEYS.has(key)) {
      return { ok: false, error: `Forbidden key "${key}" in request body.` };
    }
    if (!allowed.has(key)) {
      return { ok: false, error: `Unknown field "${key}" rejected by strict schema validation.` };
    }
  }
  return { ok: true };
}

export function isValidUtr(value: string): boolean {
  return UTR_REGEX.test(value.trim());
}

export function isValidEmail(value: string): boolean {
  return EMAIL_REGEX.test(value.trim());
}

export function isValidPhone(value: string): boolean {
  return PHONE_REGEX.test(value.trim());
}

const CF_ACCESS_JWKS_TTL_MS = 10 * 60 * 1000;
const CF_DOMAIN_REGEX = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;

interface CfJwksKey extends JsonWebKey {
  kid?: string;
  alg?: string;
  use?: string;
}

interface CfJwksCacheEntry {
  keys: CfJwksKey[];
  fetchedAtMs: number;
}

const cfJwksCache = new Map<string, CfJwksCacheEntry>();

export function clearCfAccessJwksCache(): void {
  cfJwksCache.clear();
}

function normalizeCfTeamDomain(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/^https:\/\//i, '').replace(/\/+$/, '');
  if (!trimmed || !CF_DOMAIN_REGEX.test(trimmed)) return null;
  return trimmed.toLowerCase();
}

function base64UrlToUint8Array(b64url: string): Uint8Array | null {
  try {
    const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

function decodeJwtHeader(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const bytes = base64UrlToUint8Array(parts[0]);
  if (!bytes) return null;
  try {
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

async function fetchCfAccessJwks(
  teamDomain: string,
  nowMs: number,
  fetchImpl: typeof fetch,
  forceRefresh = false
): Promise<CfJwksKey[] | null> {
  const cached = cfJwksCache.get(teamDomain);
  if (!forceRefresh && cached && nowMs - cached.fetchedAtMs < CF_ACCESS_JWKS_TTL_MS) {
    return cached.keys;
  }
  try {
    const res = await fetchImpl(`https://${teamDomain}/cdn-cgi/access/certs`, {
      method: 'GET',
      headers: { Accept: 'application/json' }
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { keys?: unknown };
    if (!Array.isArray(body?.keys)) return null;
    const keys = body.keys.filter(
      (k): k is CfJwksKey => Boolean(k && typeof k === 'object' && (k as CfJwksKey).kty === 'RSA')
    );
    cfJwksCache.set(teamDomain, { keys, fetchedAtMs: nowMs });
    return keys;
  } catch {
    return null;
  }
}

/**
 * Optional Cloudflare Access Zero-Trust dual-gate verifier.
 * Active only when `REQUIRE_CF_ACCESS=true`.
 * Verifies the RS256 cryptographic signature against Cloudflare Access JWKS
 * (`https://${CF_ACCESS_TEAM_DOMAIN}/cdn-cgi/access/certs`, cached in memory).
 */
export async function verifyCfAccessHeader(
  req: Request,
  config: {
    requireCfAccess?: boolean;
    cfAccessAud?: string;
    cfAccessTeamDomain?: string;
    fetchImpl?: typeof fetch;
  },
  nowMs: number = Date.now()
): Promise<{ ok: true } | { ok: false; status: 403; error: string }> {
  if (!config.requireCfAccess) return { ok: true };

  const assertion = req.headers.get('cf-access-jwt-assertion')?.trim() ?? '';
  if (!assertion) {
    return {
      ok: false,
      status: 403,
      error: 'Forbidden: missing Cf-Access-Jwt-Assertion header (Zero-Trust gate enabled).'
    };
  }

  const parts = assertion.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    return {
      ok: false,
      status: 403,
      error: 'Forbidden: malformed Cloudflare Access assertion JWT.'
    };
  }

  const header = decodeJwtHeader(assertion);
  const payload = decodeJwtPayload(assertion);
  if (!header || !payload) {
    return {
      ok: false,
      status: 403,
      error: 'Forbidden: malformed Cloudflare Access assertion JWT.'
    };
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid.trim()) {
    return {
      ok: false,
      status: 403,
      error: 'Forbidden: Cloudflare Access assertion must use RS256 with a valid kid.'
    };
  }
  const kid = header.kid.trim();

  const teamDomain = normalizeCfTeamDomain(config.cfAccessTeamDomain);
  if (!teamDomain) {
    return {
      ok: false,
      status: 403,
      error: 'Forbidden: Cloudflare Access team domain is not configured.'
    };
  }

  const fetchImpl = config.fetchImpl ?? globalThis.fetch;
  let keys = await fetchCfAccessJwks(teamDomain, nowMs, fetchImpl, false);
  let jwk = keys?.find((k) => k.kid === kid);
  if (!jwk) {
    // Key may have rotated — force one refresh before rejecting
    keys = await fetchCfAccessJwks(teamDomain, nowMs, fetchImpl, true);
    jwk = keys?.find((k) => k.kid === kid);
  }
  if (!jwk) {
    return {
      ok: false,
      status: 403,
      error: 'Forbidden: Cloudflare Access signing key not found in JWKS.'
    };
  }

  const sigBytes = base64UrlToUint8Array(parts[2]);
  if (!sigBytes) {
    return {
      ok: false,
      status: 403,
      error: 'Forbidden: invalid Cloudflare Access signature encoding.'
    };
  }

  let signatureValid = false;
  try {
    const verifyKey = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
    signatureValid = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      verifyKey,
      sigBytes as BufferSource,
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`)
    );
  } catch {
    signatureValid = false;
  }

  if (!signatureValid) {
    return {
      ok: false,
      status: 403,
      error: 'Forbidden: invalid Cloudflare Access assertion signature.'
    };
  }

  if (typeof payload.exp !== 'number' || payload.exp * 1000 <= nowMs) {
    return {
      ok: false,
      status: 403,
      error: 'Forbidden: Cloudflare Access assertion has expired.'
    };
  }

  if (typeof payload.nbf === 'number' && payload.nbf * 1000 > nowMs) {
    return {
      ok: false,
      status: 403,
      error: 'Forbidden: Cloudflare Access assertion is not yet valid.'
    };
  }

  const expectedAud = (config.cfAccessAud ?? '').trim();
  if (!expectedAud) {
    return {
      ok: false,
      status: 403,
      error: 'Forbidden: Cloudflare Access audience (CF_ACCESS_AUD) is not configured.'
    };
  }
  const aud = payload.aud;
  const matches =
    aud === expectedAud || (Array.isArray(aud) && aud.some((a) => a === expectedAud));
  if (!matches) {
    return {
      ok: false,
      status: 403,
      error: 'Forbidden: Cloudflare Access audience mismatch.'
    };
  }

  return { ok: true };
}

export interface AuthUserLike {
  id: string;
  email?: string | null;
  app_metadata?: Record<string, unknown> | null;
}

export type AuthVerifierFn = (token: string) => Promise<AuthUserLike | null>;

export interface CustomerRow {
  id: string;
  email: string;
  phone?: string | null;
  business_name?: string | null;
  gstin?: string | null;
  notes?: string | null;
  status: string;
  created_at: string;
  updated_at?: string;
}

export interface LicenseRow {
  id: string;
  customer_id?: string | null;
  jti: string;
  plan: string;
  billing_cycle?: BillingCycle | string | null;
  status: LicenseStatus | string;
  seats?: number;
  max_seats?: number;
  fingerprint_sha?: string | null;
  issued_at: string;
  expires_at: string | null;
  grace_until?: string | null;
  razorpay_payment_id?: string | null;
  razorpay_subscription_id?: string | null;
  subscription_id?: string | null;
  payment_ref?: string | null;
  abuse_flagged?: boolean;
  abuse_reason?: string | null;
  abuse_flagged_at?: string | null;
  signed_token_hash?: string | null;
  token?: string | null;
  updated_by?: string | null;
  updated_at?: string | null;
}

export const SYSTEM_FLAG_KEYS = [
  'maintenanceBanner',
  'pauseSelfServeCheckout',
  'enforceStrictSeatBinding'
] as const;

export type SystemFlagKey = (typeof SYSTEM_FLAG_KEYS)[number];

export const DEFAULT_SYSTEM_FLAGS: Record<SystemFlagKey, boolean> = {
  maintenanceBanner: false,
  pauseSelfServeCheckout: false,
  enforceStrictSeatBinding: true
};

export interface SystemFlagRow {
  key: string;
  value: unknown;
  updated_by?: string | null;
  updated_at?: string;
}

export interface RevenueTrendPoint {
  date: string;
  amountPaise: number;
  count: number;
}

export const MANUAL_SALES_MILESTONE = 20;

export interface DeviceRow {
  id: string;
  license_jti?: string | null;
  fingerprint_hash?: string | null;
  fingerprint_sha?: string | null;
  label?: string | null;
  first_seen_at?: string;
  last_seen_at?: string;
  revoked_at?: string | null;
}

export interface RevocationRow {
  jti: string;
  reason: string;
  revoked_by: string;
  revoked_at: string;
}

export interface PaymentRow {
  razorpay_payment_id: string;
  razorpay_order_id?: string | null;
  amount: number;
  currency: string;
  status: string;
  plan?: string | null;
  license_id?: string | null;
  created_at: string;
}

export interface WebhookEventRow {
  event_id: string;
  event_type: string;
  payload?: Record<string, unknown> | null;
  processed_at: string;
}

export interface AuditLogInput {
  admin_user_id: string;
  admin_email: string;
  action: string;
  target_type: string;
  target_id: string;
  before_state: Record<string, unknown> | null;
  after_state: Record<string, unknown> | null;
  ip_hash: string | null;
}

export interface AuditLogRow extends AuditLogInput {
  id: string;
  created_at: string;
}

export interface AdminDbAdapter {
  listCustomers(filters: {
    search?: string;
    plan?: string;
    status?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ customers: CustomerRow[]; total: number }>;
  getCustomerById(id: string): Promise<{
    customer: CustomerRow;
    licenses: LicenseRow[];
    devices: DeviceRow[];
    payments: PaymentRow[];
    webhooks: WebhookEventRow[];
  } | null>;
  createCustomer?(row: {
    email: string;
    business_name?: string | null;
    phone?: string | null;
    notes?: string | null;
    status?: string;
  }): Promise<CustomerRow>;
  listLicenses(filters?: { status?: string; limit?: number }): Promise<LicenseRow[]>;
  getLicenseByJti(jti: string): Promise<LicenseRow | null>;
  createLicense(row: Partial<LicenseRow> & { jti: string; plan: string; status: string }): Promise<LicenseRow>;
  updateLicenseByJti(jti: string, updates: Partial<LicenseRow>): Promise<LicenseRow | null>;
  upsertRevocation(row: RevocationRow): Promise<RevocationRow>;
  deleteRevocation(jti: string): Promise<RevocationRow | null>;
  listRevocations(): Promise<RevocationRow[]>;
  getDeviceById(id: string): Promise<DeviceRow | null>;
  deleteDeviceById(id: string): Promise<DeviceRow | null>;
  listWebhooks(filters?: { limit?: number; offset?: number; eventType?: string }): Promise<{
    webhooks: WebhookEventRow[];
    total: number;
  }>;
  getWebhookById(eventId: string): Promise<WebhookEventRow | null>;
  updateWebhookPayload(eventId: string, payload: Record<string, unknown>): Promise<WebhookEventRow | null>;
  insertAuditLog(entry: AuditLogInput): Promise<AuditLogRow>;
  listAuditLogs(filters?: {
    action?: string;
    targetId?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ logs: AuditLogRow[]; total: number }>;
  listPayments?(filters?: { sinceIso?: string; limit?: number }): Promise<PaymentRow[]>;
  listDevices?(filters?: { jtis?: string[]; limit?: number }): Promise<DeviceRow[]>;
  listSystemFlags?(): Promise<SystemFlagRow[]>;
  upsertSystemFlag?(row: SystemFlagRow): Promise<SystemFlagRow>;
}

const IST_OFFSET_MS = 5.5 * 3600 * 1000;
const DAY_MS = 86_400_000;

export function formatIstDateKey(epochMs: number): string {
  return new Date(epochMs + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * Extracts a boolean flag value from a cp_system_flags row JSONB value.
 */
function readBooleanFlagValue(value: unknown, fallback: boolean): boolean {
  if (typeof value === 'boolean') return value;
  if (value && typeof value === 'object' && 'enabled' in value) {
    const enabled = (value as Record<string, unknown>).enabled;
    if (typeof enabled === 'boolean') return enabled;
  }
  return fallback;
}

export function resolveSystemFlags(rows: SystemFlagRow[]): Record<SystemFlagKey, boolean> {
  const resolved: Record<SystemFlagKey, boolean> = { ...DEFAULT_SYSTEM_FLAGS };
  for (const row of rows) {
    if ((SYSTEM_FLAG_KEYS as readonly string[]).includes(row.key)) {
      const k = row.key as SystemFlagKey;
      resolved[k] = readBooleanFlagValue(row.value, DEFAULT_SYSTEM_FLAGS[k]);
    }
  }
  return resolved;
}

/**
 * Aggregates real daily captured integer-paise totals over the last 30 IST days.
 * Deduplicates by Razorpay payment ID across cp_payments and cp_webhook_events.
 */
export function computeRevenueTrend30dIst(params: {
  payments?: PaymentRow[];
  webhooks?: WebhookEventRow[];
  nowMs?: number;
}): RevenueTrendPoint[] {
  const nowMs = params.nowMs ?? Date.now();
  const todayIstDate = formatIstDateKey(nowMs);
  const todayUtcMidnightMs = Date.parse(`${todayIstDate}T00:00:00.000Z`);

  const buckets = new Map<string, { amountPaise: number; count: number }>();
  const orderedDates: string[] = [];
  for (let i = 29; i >= 0; i--) {
    const dateKey = new Date(todayUtcMidnightMs - i * DAY_MS).toISOString().slice(0, 10);
    orderedDates.push(dateKey);
    buckets.set(dateKey, { amountPaise: 0, count: 0 });
  }

  const seenPaymentIds = new Set<string>();

  for (const p of params.payments ?? []) {
    const status = String(p.status ?? '').toLowerCase();
    const currency = String(p.currency ?? 'INR').toUpperCase();
    const amount = Number(p.amount);
    if (status !== 'captured' || currency !== 'INR' || !Number.isFinite(amount) || amount <= 0) {
      continue;
    }
    const createdMs = Date.parse(p.created_at);
    if (!Number.isFinite(createdMs)) continue;
    const dateKey = formatIstDateKey(createdMs);
    if (p.razorpay_payment_id) seenPaymentIds.add(p.razorpay_payment_id);
    const bucket = buckets.get(dateKey);
    if (bucket) {
      bucket.amountPaise += Math.round(amount);
      bucket.count += 1;
    }
  }

  for (const w of params.webhooks ?? []) {
    if (w.event_type !== 'payment.captured' && w.event_type !== 'order.paid') continue;
    const payload = w.payload ?? {};
    const payloadObj = payload as Record<string, unknown>;
    const entity =
      ((payloadObj.payload as Record<string, unknown> | undefined)?.payment as
        | Record<string, unknown>
        | undefined)?.entity as Record<string, unknown> | undefined;
    const paymentId = String(entity?.id ?? payloadObj.razorpay_payment_id ?? '').trim();
    if (paymentId && seenPaymentIds.has(paymentId)) continue;
    const currency = String(entity?.currency ?? payloadObj.currency ?? 'INR').toUpperCase();
    const amount = Number(entity?.amount ?? payloadObj.amount);
    if (currency !== 'INR' || !Number.isFinite(amount) || amount <= 0) continue;
    const tsMs = Date.parse(w.processed_at);
    if (!Number.isFinite(tsMs)) continue;
    const dateKey = formatIstDateKey(tsMs);
    if (paymentId) seenPaymentIds.add(paymentId);
    const bucket = buckets.get(dateKey);
    if (bucket) {
      bucket.amountPaise += Math.round(amount);
      bucket.count += 1;
    }
  }

  return orderedDates.map((date) => {
    const bucket = buckets.get(date)!;
    return {
      date,
      amountPaise: bucket.amountPaise,
      count: bucket.count
    };
  });
}

/**
 * Cryptographic SHA-256 hex digest using WebCrypto.
 */
export async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Generates a unique license JWT ID (`jti`).
 */
export function generateLicenseJti(prefix = 'sab'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '')}`;
  }
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return `${prefix}_${Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')}`;
}

/**
 * Decodes a JWT payload section (base64url) without verifying the signature.
 * Signature verification MUST always be performed by `supabase.auth.getUser(token)`.
 */
export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const json = atob(padded);
    const parsed = JSON.parse(json);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * Strict CORS allowlist resolver.
 * NEVER returns wildcard `*`. Rejects empty or non-matching origins.
 */
export function resolveCorsHeaders(
  requestOrigin: string | null,
  allowedOriginConfig: string | undefined
): { allowed: boolean; headers: Record<string, string> } {
  const allowedList = (allowedOriginConfig ?? '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter((o) => o.length > 0 && o !== '*');

  if (allowedList.length === 0) {
    return { allowed: false, headers: {} };
  }

  const normalizedReq = requestOrigin ? requestOrigin.trim().replace(/\/+$/, '') : '';
  if (!normalizedReq) {
    // Same-origin / server-to-server requests with no Origin header
    return {
      allowed: true,
      headers: {
        Vary: 'Origin'
      }
    };
  }

  if (!allowedList.includes(normalizedReq)) {
    return { allowed: false, headers: {} };
  }

  return {
    allowed: true,
    headers: {
      'Access-Control-Allow-Origin': normalizedReq,
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'authorization, content-type, x-client-info, apikey',
      'Access-Control-Max-Age': '600',
      Vary: 'Origin'
    }
  };
}

/**
 * Per-admin bounded sliding-window in-memory rate limiter (with expired-bucket eviction).
 */
export class SlidingWindowRateLimiter {
  private readonly inner: BoundedSlidingWindowRateLimiter;

  constructor(
    maxRequests: number = 60,
    windowMs: number = 60_000,
    maxBuckets: number = 10_000
  ) {
    this.inner = new BoundedSlidingWindowRateLimiter(maxRequests, windowMs, maxBuckets);
  }

  check(
    key: string,
    nowMs: number = Date.now()
  ): { allowed: boolean; remaining: number; limit: number; retryAfterSec: number } {
    const res = this.inner.check(key, nowMs);
    return {
      allowed: res.allowed,
      remaining: res.remaining,
      limit: res.limit,
      retryAfterSec: res.retryAfterSec
    };
  }
}

/**
 * Strict Admin Auth Guard. Run BEFORE any database access.
 * Enforces:
 * 1. `Authorization: Bearer <jwt>` present
 * 2. Verified Supabase user via `verifyAuthUser(token)`
 * 3. `user.app_metadata.role === 'super_admin'`
 * 4. Email present in `ADMIN_ALLOWED_EMAILS` allowlist
 * 5. JWT `aal === 'aal2'` (mandatory MFA) unless explicitly bypassed in unit tests
 */
export async function verifyAdminAccess(
  authHeader: string | null,
  clientIp: string | null,
  verifyAuthUser: AuthVerifierFn,
  config: AuthGuardConfig
): Promise<
  | { ok: true; admin: VerifiedAdminContext }
  | { ok: false; status: 401 | 403; error: string }
> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Missing or invalid Authorization header.' };
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return { ok: false, status: 401, error: 'Empty bearer token.' };
  }

  const user = await verifyAuthUser(token);
  if (!user || !user.id) {
    return { ok: false, status: 401, error: 'Invalid or expired authentication token.' };
  }

  const role = typeof user.app_metadata?.role === 'string' ? user.app_metadata.role : '';
  if (role !== 'super_admin') {
    return { ok: false, status: 403, error: 'Forbidden: super_admin role required.' };
  }

  const email = (user.email ?? '').trim().toLowerCase();
  const allowlist = new Set(
    config.allowedEmails.map((e) => e.trim().toLowerCase()).filter(Boolean)
  );
  if (!email || !allowlist.has(email)) {
    return { ok: false, status: 403, error: 'Forbidden: admin email is not allowlisted.' };
  }

  const payload = decodeJwtPayload(token);
  const aal = typeof payload?.aal === 'string' ? payload.aal : '';
  if (!config.allowBypassMfaForUnitTest && aal !== 'aal2') {
    return { ok: false, status: 403, error: 'Forbidden: MFA assurance level aal2 is required.' };
  }

  const ipHash = clientIp ? await sha256Hex(clientIp) : null;
  return {
    ok: true,
    admin: {
      userId: user.id,
      email,
      role,
      aal: aal || 'bypass',
      ipHash
    }
  };
}

/**
 * Computes exact MRR and ARR in INTEGER PAISE from active paid licenses.
 */
export function computeMrrArrPaise(
  licenses: LicenseRow[],
  nowMs: number = Date.now()
): {
  mrrPaise: number;
  arrPaise: number;
  activeByPlan: Record<AdminPlan, number>;
} {
  const activeByPlan: Record<AdminPlan, number> = {
    starter: 0,
    claimradar: 0,
    warehouse: 0
  };
  let mrrPaise = 0;

  for (const lic of licenses) {
    if (lic.status !== 'active') continue;
    if (lic.expires_at) {
      const expMs = Date.parse(lic.expires_at);
      if (Number.isFinite(expMs) && expMs <= nowMs) continue;
    }
    const plan = lic.plan as AdminPlan;
    if (!(plan in PLAN_PRICING_PAISE)) continue;

    activeByPlan[plan] += 1;
    const pricing = PLAN_PRICING_PAISE[plan];
    if (lic.billing_cycle === 'monthly') {
      mrrPaise += pricing.monthly;
    } else {
      // Annual / custom: integer rounded monthly equivalent in paise
      mrrPaise += Math.round(pricing.annual / 12);
    }
  }

  return {
    mrrPaise,
    arrPaise: mrrPaise * 12,
    activeByPlan
  };
}

/**
 * Computes real Admin Overview KPIs (all money in integer paise).
 */
export function computeOverviewKpis(params: {
  totalCustomers: number;
  licenses: LicenseRow[];
  revocationsCount: number;
  webhooks: WebhookEventRow[];
  payments?: PaymentRow[];
  activeJwtKid?: string;
  nowMs?: number;
}) {
  const nowMs = params.nowMs ?? Date.now();
  const sevenDaysMs = nowMs + 7 * 24 * 3600 * 1000;
  const { mrrPaise, arrPaise, activeByPlan } = computeMrrArrPaise(params.licenses, nowMs);

  let expiringIn7Days = 0;
  let failedOrHalted = 0;
  let revokedCount = 0;
  let abuseFlaggedCount = 0;
  let manualSalesCount = 0;

  for (const lic of params.licenses) {
    if (lic.status === 'active' && lic.expires_at) {
      const expMs = Date.parse(lic.expires_at);
      if (Number.isFinite(expMs) && expMs >= nowMs && expMs <= sevenDaysMs) {
        expiringIn7Days += 1;
      }
    }
    if (lic.status === 'halted' || lic.status === 'payment_failed') {
      failedOrHalted += 1;
    }
    if (lic.status === 'revoked') {
      revokedCount += 1;
    }
    if (lic.abuse_flagged) {
      abuseFlaggedCount += 1;
    }
    const isManualSale =
      lic.status !== 'revoked' &&
      lic.status !== 'refunded' &&
      !lic.razorpay_subscription_id &&
      !lic.subscription_id;
    if (isManualSale) {
      manualSalesCount += 1;
    }
  }

  const allWebhooks = params.webhooks;
  const failedAllCount = allWebhooks.filter(
    (w) =>
      w.event_type === 'payment.failed' ||
      (w.payload && w.payload.status === 'failed')
  ).length;
  const webhookSuccessRatePct =
    allWebhooks.length === 0
      ? 100
      : Math.round(((allWebhooks.length - failedAllCount) / allWebhooks.length) * 1000) / 10;

  const recentWebhooks = allWebhooks.slice(0, 10);
  let failedWebhooks = 0;
  for (const w of recentWebhooks) {
    if (w.event_type === 'payment.failed' || (w.payload && w.payload.status === 'failed')) {
      failedWebhooks += 1;
    }
  }

  const revenueTrend30d = computeRevenueTrend30dIst({
    payments: params.payments,
    webhooks: allWebhooks,
    nowMs
  });

  return {
    totalCustomers: params.totalCustomers,
    activePaidLicenses:
      activeByPlan.starter + activeByPlan.claimradar + activeByPlan.warehouse,
    activeByPlan,
    mrrPaise,
    arrPaise,
    expiringIn7Days,
    failedOrHaltedPayments: failedOrHalted,
    abuseFlaggedCount,
    revocationCount: Math.max(params.revocationsCount, revokedCount),
    activeJwtKid: params.activeJwtKid ?? 'cp-dev-1',
    manualSalesCount,
    manualSalesMilestone: MANUAL_SALES_MILESTONE,
    razorpaySubscriptionsUnlocked: manualSalesCount >= MANUAL_SALES_MILESTONE,
    webhookSuccessRatePct,
    revenueTrend30d,
    webhookHealth: {
      recentCount: recentWebhooks.length,
      failedCount: failedWebhooks,
      healthy: failedWebhooks === 0
    }
  };
}

export const MAX_ADMIN_BODY_BYTES = 128 * 1024; // 128 KB strict ceiling

const ADMIN_AUTH_FAIL_FALLBACK = new BoundedSlidingWindowRateLimiter(5, 15 * 60 * 1000);

export interface AdminApiOptions {
  allowedOrigin: string | undefined;
  allowedEmails: string[];
  verifyAuthUser: AuthVerifierFn;
  db: AdminDbAdapter;
  signingKeyJwk?: JsonWebKey | null;
  kid?: string;
  rateLimiter?: SlidingWindowRateLimiter;
  /** Optional distributed rate-limit check (Postgres RPC in production Edge Function). */
  checkRateLimit?: (adminUserId: string, nowMs: number) => Promise<RateLimitResult>;
  /** Optional distributed rate-limit check for failed auth attempts (brute-force defense). */
  checkAuthFailureRateLimit?: (ipHash: string, nowMs: number) => Promise<RateLimitResult>;
  allowBypassMfaForUnitTest?: boolean;
  /** Optional Cloudflare Access zero-trust header enforcement (REQUIRE_CF_ACCESS=true). */
  requireCfAccess?: boolean;
  cfAccessAud?: string;
  cfAccessTeamDomain?: string;
  cfAccessFetchImpl?: typeof fetch;
  nowMs?: () => number;
}

function makeJsonResponse(
  body: unknown,
  status: number,
  corsHeaders: Record<string, string>,
  extraHeaders: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...ADMIN_SECURITY_HEADERS,
      ...corsHeaders,
      ...extraHeaders,
      'Content-Type': 'application/json'
    }
  });
}

function parseJsonBody(raw: string): Record<string, unknown> | null {
  if (!raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

async function readBoundedAdminBody(
  req: Request
): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; status: number; error: string }> {
  const declared = Number(req.headers.get('content-length') ?? '0');
  if (Number.isFinite(declared) && declared > MAX_ADMIN_BODY_BYTES) {
    return { ok: false, status: 413, error: 'Payload too large (max 128 KB).' };
  }
  const raw = await req.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_ADMIN_BODY_BYTES) {
    return { ok: false, status: 413, error: 'Payload too large (max 128 KB).' };
  }
  const body = parseJsonBody(raw);
  if (!body) {
    return { ok: false, status: 400, error: 'Invalid JSON body.' };
  }
  return { ok: true, body };
}

/**
 * Pure HTTP handler for the SABOOT Admin Control Plane Edge Function.
 */
export async function handleAdminApiRequest(
  req: Request,
  options: AdminApiOptions
): Promise<Response> {
  const origin = req.headers.get('origin');
  const cors = resolveCorsHeaders(origin, options.allowedOrigin);

  if (!cors.allowed) {
    return makeJsonResponse(
      { ok: false, error: 'Forbidden: origin not allowed by CORS policy.' },
      403,
      {}
    );
  }

  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: { ...ADMIN_SECURITY_HEADERS, ...cors.headers }
    });
  }

  // 0. Optional Cloudflare Access Zero-Trust dual-gate (when REQUIRE_CF_ACCESS=true)
  const nowMs = options.nowMs ? options.nowMs() : Date.now();
  const cfGate = await verifyCfAccessHeader(
    req,
    {
      requireCfAccess: options.requireCfAccess,
      cfAccessAud: options.cfAccessAud,
      cfAccessTeamDomain: options.cfAccessTeamDomain,
      fetchImpl: options.cfAccessFetchImpl
    },
    nowMs
  );
  if (!cfGate.ok) {
    return makeJsonResponse({ ok: false, error: cfGate.error }, cfGate.status, cors.headers);
  }

  // 1. Strict Auth Guard BEFORE any database access
  const extractedIp = extractClientIp(req);
  const rawClientIp = extractedIp === 'unknown' ? null : extractedIp;
  const authResult = await verifyAdminAccess(
    req.headers.get('authorization'),
    rawClientIp,
    options.verifyAuthUser,
    {
      allowedEmails: options.allowedEmails,
      allowBypassMfaForUnitTest: options.allowBypassMfaForUnitTest
    }
  );
  if (!authResult.ok) {
    const ipHash = await sha256Hex(rawClientIp || 'unknown');
    const failLimit = options.checkAuthFailureRateLimit
      ? await options.checkAuthFailureRateLimit(ipHash, nowMs)
      : ADMIN_AUTH_FAIL_FALLBACK.check(ipHash, nowMs);
    try {
      await options.db.insertAuditLog({
        admin_user_id: 'unauthenticated',
        admin_email: 'unknown',
        action: failLimit.allowed ? 'auth_failed_alert' : 'auth_bruteforce_blocked',
        target_type: 'auth',
        target_id: ipHash.slice(0, 16),
        before_state: null,
        after_state: { status: authResult.status, remaining: failLimit.remaining },
        ip_hash: ipHash
      });
    } catch {
      // Never block error response if audit write fails
    }
    if (!failLimit.allowed) {
      return makeJsonResponse(
        { ok: false, error: 'Too many failed authentication attempts. Try again later.' },
        429,
        cors.headers,
        buildRateLimitHeaders(failLimit)
      );
    }
    return makeJsonResponse({ ok: false, error: authResult.error }, authResult.status, cors.headers);
  }
  const admin = authResult.admin;

  // 2. Per-admin distributed (or bounded in-memory) sliding-window rate limit
  if (options.checkRateLimit) {
    const rl = await options.checkRateLimit(admin.userId, nowMs);
    if (!rl.allowed) {
      return makeJsonResponse(
        { ok: false, error: 'Too many requests. Please wait before retrying.' },
        429,
        cors.headers,
        buildRateLimitHeaders(rl)
      );
    }
  } else if (options.rateLimiter) {
    const rl = options.rateLimiter.check(admin.userId, nowMs);
    if (!rl.allowed) {
      return makeJsonResponse(
        { ok: false, error: 'Too many requests. Please wait before retrying.' },
        429,
        cors.headers,
        buildRateLimitHeaders({ ...rl, source: 'memory' })
      );
    }
  }

  const url = new URL(req.url);
  // Strip optional /functions/v1/admin-api or /admin-api prefix
  const rawPath = url.pathname
    .replace(/^\/functions\/v1\/admin-api/, '')
    .replace(/^\/admin-api/, '')
    .replace(/\/+$/, '');
  const path = rawPath || '/';
  const method = req.method.toUpperCase();
  const kid = options.kid ?? 'cp-dev-1';

  // ── GET /overview ──────────────────────────────────────────────────────
  if (method === 'GET' && path === '/overview') {
    const sinceIso = new Date(nowMs - 31 * DAY_MS).toISOString();
    const [{ total: totalCustomers }, licenses, revocations, { webhooks }, payments] =
      await Promise.all([
        options.db.listCustomers({ limit: 1, offset: 0 }),
        options.db.listLicenses({ limit: 5000 }),
        options.db.listRevocations(),
        options.db.listWebhooks({ limit: 200, offset: 0 }),
        options.db.listPayments
          ? options.db.listPayments({ sinceIso, limit: 2000 })
          : Promise.resolve([] as PaymentRow[])
      ]);
    const kpis = computeOverviewKpis({
      totalCustomers,
      licenses,
      revocationsCount: revocations.length,
      webhooks,
      payments,
      activeJwtKid: kid,
      nowMs
    });
    return makeJsonResponse({ ok: true, data: kpis, ...kpis }, 200, cors.headers);
  }

  // ── GET /system-flags ──────────────────────────────────────────────────
  if (method === 'GET' && path === '/system-flags') {
    const rows = options.db.listSystemFlags ? await options.db.listSystemFlags() : [];
    const flags = resolveSystemFlags(rows);
    return makeJsonResponse({ ok: true, flags, rows }, 200, cors.headers);
  }

  // ── PATCH /system-flags ────────────────────────────────────────────────
  if (method === 'PATCH' && path === '/system-flags') {
    const parsedReq = await readBoundedAdminBody(req);
    if (!parsedReq.ok) {
      return makeJsonResponse({ ok: false, error: parsedReq.error }, parsedReq.status, cors.headers);
    }
    const body = parsedReq.body;
    const strictCheck = validateStrictObject(body, ['key', 'value', 'reason']);
    if (!strictCheck.ok) {
      return makeJsonResponse({ ok: false, error: strictCheck.error }, 400, cors.headers);
    }

    const key = String(body.key ?? '').trim();
    if (!(SYSTEM_FLAG_KEYS as readonly string[]).includes(key)) {
      return makeJsonResponse(
        {
          ok: false,
          error: `Invalid system flag key. Allowed keys: ${SYSTEM_FLAG_KEYS.join(', ')}.`
        },
        400,
        cors.headers
      );
    }
    if (typeof body.value !== 'boolean') {
      return makeJsonResponse(
        { ok: false, error: 'System flag value must be a boolean.' },
        400,
        cors.headers
      );
    }
    const reason = body.reason !== undefined ? sanitizeAdminText(body.reason, 500) : '';

    if (!options.db.upsertSystemFlag) {
      return makeJsonResponse(
        { ok: false, error: 'System flags storage is not configured.' },
        500,
        cors.headers
      );
    }

    const existingRows = options.db.listSystemFlags ? await options.db.listSystemFlags() : [];
    const beforeFlags = resolveSystemFlags(existingRows);
    const flagKey = key as SystemFlagKey;
    const beforeVal = beforeFlags[flagKey];

    const saved = await options.db.upsertSystemFlag({
      key: flagKey,
      value: { enabled: body.value },
      updated_by: admin.email,
      updated_at: new Date(nowMs).toISOString()
    });

    const nextFlags = { ...beforeFlags, [flagKey]: body.value };

    const auditLog = await options.db.insertAuditLog({
      admin_user_id: admin.userId,
      admin_email: admin.email,
      action: 'system.flag_update',
      target_type: 'system_flag',
      target_id: flagKey,
      before_state: { [flagKey]: beforeVal },
      after_state: { [flagKey]: body.value, ...(reason ? { reason } : {}) },
      ip_hash: admin.ipHash
    });

    return makeJsonResponse(
      { ok: true, key: flagKey, value: body.value, flags: nextFlags, flag: saved, auditLog },
      200,
      cors.headers
    );
  }

  // ── GET /customers ─────────────────────────────────────────────────────
  if (method === 'GET' && path === '/customers') {
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 25));
    const offset = Math.max(0, Number(url.searchParams.get('offset')) || 0);
    const result = await options.db.listCustomers({
      search: url.searchParams.get('search') ?? undefined,
      plan: url.searchParams.get('plan') ?? undefined,
      status: url.searchParams.get('status') ?? undefined,
      limit,
      offset
    });
    const allLicenses = await options.db.listLicenses({ limit: 5000 });
    const customerIds = new Set(result.customers.map((c) => c.id));
    const licensesByCustomer = new Map<string, LicenseRow[]>();
    const relevantJtis: string[] = [];
    for (const lic of allLicenses) {
      if (!lic.customer_id || !customerIds.has(lic.customer_id)) continue;
      const list = licensesByCustomer.get(lic.customer_id) ?? [];
      list.push(lic);
      licensesByCustomer.set(lic.customer_id, list);
      if (lic.jti) relevantJtis.push(lic.jti);
    }
    const allDevices =
      options.db.listDevices && relevantJtis.length > 0
        ? await options.db.listDevices({ jtis: relevantJtis, limit: 5000 })
        : ([] as DeviceRow[]);
    const devicesByJti = new Map<string, DeviceRow[]>();
    for (const dev of allDevices) {
      if (!dev.license_jti) continue;
      const list = devicesByJti.get(dev.license_jti) ?? [];
      list.push(dev);
      devicesByJti.set(dev.license_jti, list);
    }
    const customers = result.customers.map((c) => {
      const custLicenses = (licensesByCustomer.get(c.id) ?? [])
        .slice()
        .sort((a, b) => {
          const aTs = Date.parse(a.issued_at || '') || 0;
          const bTs = Date.parse(b.issued_at || '') || 0;
          return bTs - aTs;
        })
        .map(stripRawTokenForList);
      const custDevices: DeviceRow[] = [];
      for (const lic of custLicenses) {
        if (!lic.jti) continue;
        const matched = devicesByJti.get(lic.jti);
        if (matched) custDevices.push(...matched);
      }
      return {
        ...c,
        licenses: custLicenses,
        devices: custDevices
      };
    });
    return makeJsonResponse({ ok: true, customers, total: result.total }, 200, cors.headers);
  }

  // ── POST /customers ────────────────────────────────────────────────────
  if (method === 'POST' && path === '/customers') {
    const parsedReq = await readBoundedAdminBody(req);
    if (!parsedReq.ok) {
      return makeJsonResponse({ ok: false, error: parsedReq.error }, parsedReq.status, cors.headers);
    }
    const body = parsedReq.body;
    const strict = validateStrictObject(body, ['email', 'business_name', 'phone', 'notes', 'status']);
    if (!strict.ok) {
      return makeJsonResponse({ ok: false, error: strict.error }, 400, cors.headers);
    }

    const email = sanitizeAdminText(body.email, 254).toLowerCase();
    if (!email || !isValidEmail(email)) {
      return makeJsonResponse({ ok: false, error: 'A valid customer email is required.' }, 400, cors.headers);
    }

    const businessName = body.business_name !== undefined && body.business_name !== null
      ? sanitizeAdminText(body.business_name, 160) || null
      : null;

    let phone: string | null = null;
    if (body.phone !== undefined && body.phone !== null && String(body.phone).trim() !== '') {
      const cleanPhone = sanitizeAdminText(body.phone, 24);
      if (!isValidPhone(cleanPhone)) {
        return makeJsonResponse({ ok: false, error: 'Invalid phone number format.' }, 400, cors.headers);
      }
      phone = cleanPhone;
    }

    const notes = body.notes !== undefined && body.notes !== null
      ? sanitizeAdminText(body.notes, 500) || null
      : null;

    const status = body.status === undefined || body.status === null ? 'active' : String(body.status);
    if (!['active', 'suspended', 'churned'].includes(status)) {
      return makeJsonResponse({ ok: false, error: 'Invalid customer status.' }, 400, cors.headers);
    }

    if (!options.db.createCustomer) {
      return makeJsonResponse({ ok: false, error: 'Customer creation is not enabled on this server.' }, 501, cors.headers);
    }

    // Prevent duplicate email cleanly
    const existing = await options.db.listCustomers({ search: email, limit: 10, offset: 0 });
    if (existing.customers.some((c) => c.email.toLowerCase() === email)) {
      return makeJsonResponse({ ok: false, error: `Customer "${email}" already exists.` }, 409, cors.headers);
    }

    const created = await options.db.createCustomer({
      email,
      business_name: businessName,
      phone,
      notes,
      status
    });

    await options.db.insertAuditLog({
      actor_id: admin.userId,
      actor_email: admin.email,
      action: 'customer.created',
      target_type: 'customer',
      target_id: created.id,
      before_state: null,
      after_state: { email: created.email, business_name: created.business_name, status: created.status },
      ip_hash: admin.ipHash
    });

    return makeJsonResponse({ ok: true, customer: created }, 201, cors.headers);
  }

  // ── GET /customers/:id ─────────────────────────────────────────────────
  const customerMatch = path.match(/^\/customers\/([^/]+)$/);
  if (method === 'GET' && customerMatch) {
    const customerId = safeDecodeParam(customerMatch[1]);
    if (!customerId) {
      return makeJsonResponse({ ok: false, error: 'Invalid customer identifier.' }, 400, cors.headers);
    }
    const detail = await options.db.getCustomerById(customerId);
    if (!detail) {
      return makeJsonResponse({ ok: false, error: 'Customer not found.' }, 404, cors.headers);
    }
    return makeJsonResponse({ ok: true, data: detail }, 200, cors.headers);
  }

  // ── POST /licenses/issue ───────────────────────────────────────────────
  if (method === 'POST' && path === '/licenses/issue') {
    const parsedReq = await readBoundedAdminBody(req);
    if (!parsedReq.ok) {
      return makeJsonResponse({ ok: false, error: parsedReq.error }, parsedReq.status, cors.headers);
    }
    const body = parsedReq.body;

    const strictCheck = validateStrictObject(body, [
      'plan',
      'days',
      'seats',
      'customer_id',
      'billing_cycle',
      'fingerprint',
      'payment_ref',
      'utr',
      'note',
      'email',
      'phone',
      'confirm_token'
    ]);
    if (!strictCheck.ok) {
      return makeJsonResponse({ ok: false, error: strictCheck.error }, 400, cors.headers);
    }

    const plan = String(body.plan ?? '').trim();
    if (!VALID_PLANS.has(plan)) {
      return makeJsonResponse({ ok: false, error: 'Invalid plan specified.' }, 400, cors.headers);
    }

    const rawDays = body.days !== undefined ? Number(body.days) : 365;
    if (!Number.isInteger(rawDays) || rawDays < 1 || rawDays > 730) {
      return makeJsonResponse(
        { ok: false, error: 'Invalid days: must be an integer between 1 and 730.' },
        400,
        cors.headers
      );
    }
    const days = rawDays;

    const rawSeats = body.seats !== undefined ? Number(body.seats) : 1;
    if (!Number.isInteger(rawSeats) || rawSeats < 1 || rawSeats > 10) {
      return makeJsonResponse(
        { ok: false, error: 'Invalid seats: must be an integer between 1 and 10.' },
        400,
        cors.headers
      );
    }
    const seats = rawSeats;

    if (body.email !== undefined && !isValidEmail(String(body.email))) {
      return makeJsonResponse({ ok: false, error: 'Invalid email format.' }, 400, cors.headers);
    }
    if (body.phone !== undefined && !isValidPhone(String(body.phone))) {
      return makeJsonResponse({ ok: false, error: 'Invalid phone format.' }, 400, cors.headers);
    }

    const rawUtr = body.payment_ref ?? body.utr;
    const paymentRef = rawUtr !== undefined ? String(rawUtr).trim() : '';
    if (paymentRef) {
      if (!isValidUtr(paymentRef)) {
        return makeJsonResponse(
          { ok: false, error: 'Invalid payment reference / UTR format (6–64 alphanumeric chars).' },
          400,
          cors.headers
        );
      }
      // Duplicate UTR server-side check
      const existingLicenses = await options.db.listLicenses({ limit: 5000 });
      const duplicate = existingLicenses.find(
        (l) => l.payment_ref && l.payment_ref.toLowerCase() === paymentRef.toLowerCase()
      );
      if (duplicate) {
        return makeJsonResponse(
          {
            ok: false,
            error: `Duplicate payment reference / UTR already used on license ${duplicate.jti}.`,
            code: 'DUPLICATE_UTR'
          },
          409,
          cors.headers
        );
      }
    }

    const note = body.note !== undefined ? sanitizeAdminText(body.note, 500) : undefined;
    const customerId = body.customer_id ? sanitizeAdminText(body.customer_id, 128) : null;
    const rawBillingCycle = body.billing_cycle !== undefined ? String(body.billing_cycle).trim() : '';
    if (rawBillingCycle && !VALID_BILLING_CYCLES.has(rawBillingCycle)) {
      return makeJsonResponse(
        { ok: false, error: 'Invalid billing_cycle: must be monthly, annual, or custom.' },
        400,
        cors.headers
      );
    }
    const billingCycle = (rawBillingCycle || (days <= 35 ? 'monthly' : 'annual')) as BillingCycle;
    const fingerprint = sanitizeAdminText(body.fingerprint ?? '', 128);

    if (!options.signingKeyJwk) {
      return makeJsonResponse(
        { ok: false, error: 'Server signing key is not configured.' },
        500,
        cors.headers
      );
    }

    const jti = generateLicenseJti('sab');
    const { expiresAt, exp } = calculateLicenseExpiry(nowMs, days);
    const iat = Math.floor(nowMs / 1000);

    const token = await buildAndSignLicenseJwt(
      {
        licenseId: jti,
        customerId: customerId ?? jti,
        plan,
        seats,
        fingerprint,
        iat,
        exp,
        jti,
        iss: LICENSE_ISSUER
      },
      options.signingKeyJwk,
      { kid }
    );
    const signedTokenHash = await sha256Hex(token);

    let created: LicenseRow;
    try {
      created = await options.db.createLicense({
        jti,
        customer_id: customerId,
        plan,
        billing_cycle: billingCycle,
        status: 'active',
        seats,
        max_seats: seats,
        fingerprint_sha: fingerprint || null,
        payment_ref: paymentRef || null,
        issued_at: new Date(nowMs).toISOString(),
        expires_at: expiresAt,
        token,
        signed_token_hash: signedTokenHash,
        updated_by: admin.email,
        updated_at: new Date(nowMs).toISOString()
      });
    } catch (err) {
      const code = (err as { code?: string })?.code;
      const msg = err instanceof Error ? err.message : String(err);
      if (code === '23505' || msg.includes('duplicate key')) {
        return makeJsonResponse(
          {
            ok: false,
            error: 'Duplicate payment reference / UTR already used on another license.',
            code: 'DUPLICATE_UTR'
          },
          409,
          cors.headers
        );
      }
      throw err;
    }

    await options.db.insertAuditLog({
      admin_user_id: admin.userId,
      admin_email: admin.email,
      action: 'license.issue',
      target_type: 'license',
      target_id: jti,
      before_state: null,
      after_state: {
        jti: created.jti,
        customer_id: created.customer_id,
        plan: created.plan,
        billing_cycle: created.billing_cycle,
        max_seats: created.max_seats ?? seats,
        expires_at: created.expires_at,
        payment_ref: paymentRef || null,
        note: note || null,
        status: created.status,
        signed_token_hash: signedTokenHash
      },
      ip_hash: admin.ipHash
    });

    return makeJsonResponse(
      { ok: true, license: created, license_key: token },
      201,
      cors.headers
    );
  }

  // ── PATCH /licenses/:jti ───────────────────────────────────────────────
  const licensePatchMatch = path.match(/^\/licenses\/([^/]+)$/);
  if (method === 'PATCH' && licensePatchMatch) {
    const jti = safeDecodeParam(licensePatchMatch[1]);
    if (!jti) {
      return makeJsonResponse({ ok: false, error: 'Invalid license identifier.' }, 400, cors.headers);
    }
    const existing = await options.db.getLicenseByJti(jti);
    if (!existing) {
      return makeJsonResponse({ ok: false, error: 'License not found.' }, 404, cors.headers);
    }

    const parsedReq = await readBoundedAdminBody(req);
    if (!parsedReq.ok) {
      return makeJsonResponse({ ok: false, error: parsedReq.error }, parsedReq.status, cors.headers);
    }
    const body = parsedReq.body;
    const strictCheck = validateStrictObject(body, [
      'plan',
      'seats',
      'status',
      'billing_cycle',
      'expires_at',
      'extend_days',
      'clearAbuseFlag',
      'clear_abuse_flag',
      'reason'
    ]);
    if (!strictCheck.ok) {
      return makeJsonResponse({ ok: false, error: strictCheck.error }, 400, cors.headers);
    }

    if (body.clearAbuseFlag !== undefined && typeof body.clearAbuseFlag !== 'boolean') {
      return makeJsonResponse(
        { ok: false, error: 'clearAbuseFlag must be a boolean.' },
        400,
        cors.headers
      );
    }
    if (body.clear_abuse_flag !== undefined && typeof body.clear_abuse_flag !== 'boolean') {
      return makeJsonResponse(
        { ok: false, error: 'clear_abuse_flag must be a boolean.' },
        400,
        cors.headers
      );
    }
    const clearAbuseFlag = body.clearAbuseFlag === true || body.clear_abuse_flag === true;
    const reason = body.reason !== undefined ? sanitizeAdminText(body.reason, 500) : '';
    if (clearAbuseFlag && reason.length < 5) {
      return makeJsonResponse(
        { ok: false, error: 'A reason of at least 5 characters is required to clear an abuse flag.' },
        400,
        cors.headers
      );
    }

    const nextPlan = body.plan !== undefined ? String(body.plan).trim() : existing.plan;
    if (!VALID_PLANS.has(nextPlan)) {
      return makeJsonResponse({ ok: false, error: 'Invalid plan specified.' }, 400, cors.headers);
    }

    let nextSeats = existing.max_seats ?? existing.seats ?? 1;
    if (body.seats !== undefined) {
      const parsedSeats = Number(body.seats);
      if (!Number.isInteger(parsedSeats) || parsedSeats < 1 || parsedSeats > 10) {
        return makeJsonResponse(
          { ok: false, error: 'Invalid seats: must be an integer between 1 and 10.' },
          400,
          cors.headers
        );
      }
      nextSeats = parsedSeats;
    }

    let nextStatus = existing.status;
    if (body.status !== undefined) {
      const rawStatus = String(body.status).trim();
      if (!VALID_ADMIN_LICENSE_STATUSES.has(rawStatus)) {
        return makeJsonResponse({ ok: false, error: 'Invalid status specified.' }, 400, cors.headers);
      }
      nextStatus = rawStatus as LicenseStatus;
    }

    let nextBillingCycle = existing.billing_cycle;
    if (body.billing_cycle !== undefined) {
      const rawCycle = String(body.billing_cycle).trim();
      if (!VALID_BILLING_CYCLES.has(rawCycle)) {
        return makeJsonResponse(
          { ok: false, error: 'Invalid billing_cycle: must be monthly, annual, or custom.' },
          400,
          cors.headers
        );
      }
      nextBillingCycle = rawCycle as BillingCycle;
    }

    let nextExpiresAt = existing.expires_at;
    if (body.expires_at !== undefined) {
      const rawExp = String(body.expires_at).trim();
      const parsedExpMs = Date.parse(rawExp);
      if (!Number.isFinite(parsedExpMs)) {
        return makeJsonResponse({ ok: false, error: 'Invalid expires_at timestamp.' }, 400, cors.headers);
      }
      nextExpiresAt = new Date(parsedExpMs).toISOString();
    } else if (body.extend_days !== undefined) {
      const extendDays = Number(body.extend_days);
      if (!Number.isInteger(extendDays) || extendDays < 1 || extendDays > 730) {
        return makeJsonResponse(
          { ok: false, error: 'Invalid extend_days: must be an integer between 1 and 730.' },
          400,
          cors.headers
        );
      }
      const existingExpMs = existing.expires_at ? Date.parse(existing.expires_at) : NaN;
      const baseMs = Number.isFinite(existingExpMs) ? Math.max(existingExpMs, nowMs) : nowMs;
      nextExpiresAt = calculateLicenseExpiry(baseMs, extendDays).expiresAt;
    }

    let refreshedToken: string | undefined;
    let signedTokenHash = existing.signed_token_hash ?? null;
    if (options.signingKeyJwk && nextExpiresAt) {
      const exp = Math.floor(Date.parse(nextExpiresAt) / 1000);
      refreshedToken = await buildAndSignLicenseJwt(
        {
          licenseId: existing.id,
          customerId: existing.customer_id ?? existing.id,
          plan: nextPlan,
          seats: nextSeats,
          fingerprint: existing.fingerprint_sha ?? '',
          iat: Math.floor(nowMs / 1000),
          exp,
          jti,
          iss: LICENSE_ISSUER
        },
        options.signingKeyJwk,
        { kid }
      );
      signedTokenHash = await sha256Hex(refreshedToken);
    }

    const updatePayload: Partial<LicenseRow> = {
      plan: nextPlan,
      seats: nextSeats,
      max_seats: nextSeats,
      status: nextStatus,
      billing_cycle: nextBillingCycle,
      expires_at: nextExpiresAt,
      signed_token_hash: signedTokenHash,
      updated_by: admin.email,
      updated_at: new Date(nowMs).toISOString()
    };
    if (refreshedToken) {
      updatePayload.token = refreshedToken;
    }
    if (clearAbuseFlag) {
      updatePayload.abuse_flagged = false;
      updatePayload.abuse_reason = null;
      updatePayload.abuse_flagged_at = null;
    }

    const updated = await options.db.updateLicenseByJti(jti, updatePayload);

    const beforeState: Record<string, unknown> = {
      plan: existing.plan,
      status: existing.status,
      max_seats: existing.max_seats ?? existing.seats,
      expires_at: existing.expires_at,
      billing_cycle: existing.billing_cycle
    };
    const afterState: Record<string, unknown> = {
      plan: updated?.plan ?? nextPlan,
      status: updated?.status ?? nextStatus,
      max_seats: updated?.max_seats ?? nextSeats,
      expires_at: updated?.expires_at ?? nextExpiresAt,
      billing_cycle: updated?.billing_cycle ?? nextBillingCycle
    };
    if (clearAbuseFlag) {
      beforeState.abuse_flagged = Boolean(existing.abuse_flagged);
      beforeState.abuse_reason = existing.abuse_reason ?? null;
      afterState.abuse_flagged = false;
      afterState.abuse_reason = null;
    }
    if (reason) {
      afterState.reason = reason;
    }

    const auditLog = await options.db.insertAuditLog({
      admin_user_id: admin.userId,
      admin_email: admin.email,
      action: clearAbuseFlag ? 'license.clear_abuse_flag' : 'license.update',
      target_type: 'license',
      target_id: jti,
      before_state: beforeState,
      after_state: afterState,
      ip_hash: admin.ipHash
    });

    return makeJsonResponse(
      { ok: true, license: updated, license_key: refreshedToken, auditLog },
      200,
      cors.headers
    );
  }

  // ── POST /licenses/:jti/revoke ─────────────────────────────────────────
  const revokeMatch = path.match(/^\/licenses\/([^/]+)\/revoke$/);
  if (method === 'POST' && revokeMatch) {
    const jti = safeDecodeParam(revokeMatch[1]);
    if (!jti) {
      return makeJsonResponse({ ok: false, error: 'Invalid license identifier.' }, 400, cors.headers);
    }
    const existing = await options.db.getLicenseByJti(jti);
    if (!existing) {
      return makeJsonResponse({ ok: false, error: 'License not found.' }, 404, cors.headers);
    }
    const parsedReq = await readBoundedAdminBody(req);
    if (!parsedReq.ok) {
      return makeJsonResponse({ ok: false, error: parsedReq.error }, parsedReq.status, cors.headers);
    }
    const body = parsedReq.body;
    const strictCheck = validateStrictObject(body, ['reason']);
    if (!strictCheck.ok) {
      return makeJsonResponse({ ok: false, error: strictCheck.error }, 400, cors.headers);
    }
    const reason = sanitizeAdminText(body?.reason ?? '', 500);
    if (reason.length < 5) {
      return makeJsonResponse(
        { ok: false, error: 'A step-up revocation reason of at least 5 characters is required.' },
        400,
        cors.headers
      );
    }

    const revocation = await options.db.upsertRevocation({
      jti,
      reason,
      revoked_by: admin.email,
      revoked_at: new Date(nowMs).toISOString()
    });
    const updated = await options.db.updateLicenseByJti(jti, {
      status: 'revoked',
      updated_by: admin.email,
      updated_at: new Date(nowMs).toISOString()
    });

    await options.db.insertAuditLog({
      admin_user_id: admin.userId,
      admin_email: admin.email,
      action: 'license.revoke',
      target_type: 'license',
      target_id: jti,
      before_state: { status: existing.status },
      after_state: { status: 'revoked', reason },
      ip_hash: admin.ipHash
    });

    return makeJsonResponse({ ok: true, license: updated, revocation }, 200, cors.headers);
  }

  // ── POST /licenses/:jti/reinstate ──────────────────────────────────────
  const reinstateMatch = path.match(/^\/licenses\/([^/]+)\/reinstate$/);
  if (method === 'POST' && reinstateMatch) {
    const jti = safeDecodeParam(reinstateMatch[1]);
    if (!jti) {
      return makeJsonResponse({ ok: false, error: 'Invalid license identifier.' }, 400, cors.headers);
    }
    const existing = await options.db.getLicenseByJti(jti);
    if (!existing) {
      return makeJsonResponse({ ok: false, error: 'License not found.' }, 404, cors.headers);
    }

    const parsedReq = await readBoundedAdminBody(req);
    if (!parsedReq.ok) {
      return makeJsonResponse({ ok: false, error: parsedReq.error }, parsedReq.status, cors.headers);
    }
    const strictCheck = validateStrictObject(parsedReq.body, ['reason']);
    if (!strictCheck.ok) {
      return makeJsonResponse({ ok: false, error: strictCheck.error }, 400, cors.headers);
    }
    const reason = sanitizeAdminText(parsedReq.body?.reason ?? '', 500);

    await options.db.deleteRevocation(jti);
    const updated = await options.db.updateLicenseByJti(jti, {
      status: 'active',
      updated_by: admin.email,
      updated_at: new Date(nowMs).toISOString()
    });

    const auditLog = await options.db.insertAuditLog({
      admin_user_id: admin.userId,
      admin_email: admin.email,
      action: 'license.reinstate',
      target_type: 'license',
      target_id: jti,
      before_state: { status: existing.status },
      after_state: { status: 'active', ...(reason ? { reason } : {}) },
      ip_hash: admin.ipHash
    });

    return makeJsonResponse({ ok: true, license: updated, auditLog }, 200, cors.headers);
  }

  // ── DELETE /devices/:id ────────────────────────────────────────────────
  const deviceMatch = path.match(/^\/devices\/([^/]+)$/);
  if (method === 'DELETE' && deviceMatch) {
    const deviceId = safeDecodeParam(deviceMatch[1]);
    if (!deviceId) {
      return makeJsonResponse({ ok: false, error: 'Invalid device identifier.' }, 400, cors.headers);
    }
    const existing = await options.db.getDeviceById(deviceId);
    if (!existing) {
      return makeJsonResponse({ ok: false, error: 'Device not found.' }, 404, cors.headers);
    }

    const removed = await options.db.deleteDeviceById(deviceId);

    await options.db.insertAuditLog({
      admin_user_id: admin.userId,
      admin_email: admin.email,
      action: 'device.unbind',
      target_type: 'device',
      target_id: deviceId,
      before_state: {
        id: existing.id,
        license_jti: existing.license_jti,
        label: existing.label,
        fingerprint_hash: existing.fingerprint_hash ?? existing.fingerprint_sha
      },
      after_state: null,
      ip_hash: admin.ipHash
    });

    return makeJsonResponse({ ok: true, deleted: removed }, 200, cors.headers);
  }

  // ── GET /webhooks ──────────────────────────────────────────────────────
  if (method === 'GET' && path === '/webhooks') {
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 25));
    const offset = Math.max(0, Number(url.searchParams.get('offset')) || 0);
    const result = await options.db.listWebhooks({
      limit,
      offset,
      eventType: url.searchParams.get('event_type') ?? undefined
    });
    return makeJsonResponse({ ok: true, ...result }, 200, cors.headers);
  }

  // ── POST /webhooks/:id/reconcile ───────────────────────────────────────
  const reconcileMatch = path.match(/^\/webhooks\/([^/]+)\/reconcile$/);
  if (method === 'POST' && reconcileMatch) {
    const eventId = safeDecodeParam(reconcileMatch[1]);
    if (!eventId) {
      return makeJsonResponse({ ok: false, error: 'Invalid webhook event identifier.' }, 400, cors.headers);
    }
    const existing = await options.db.getWebhookById(eventId);
    if (!existing) {
      return makeJsonResponse({ ok: false, error: 'Webhook event not found.' }, 404, cors.headers);
    }
    const parsedReq = await readBoundedAdminBody(req);
    if (!parsedReq.ok) {
      return makeJsonResponse({ ok: false, error: parsedReq.error }, parsedReq.status, cors.headers);
    }
    const body = parsedReq.body;
    const strictCheck = validateStrictObject(body, ['note']);
    if (!strictCheck.ok) {
      return makeJsonResponse({ ok: false, error: strictCheck.error }, 400, cors.headers);
    }
    const resolutionNote = sanitizeAdminText(body?.note, 500) || 'Manually reconciled by admin';
    const beforePayload = existing.payload ?? {};
    const afterPayload: Record<string, unknown> = {
      ...beforePayload,
      reconciled: true,
      reconciled_by: admin.email,
      reconciled_at: new Date(nowMs).toISOString(),
      reconcile_note: resolutionNote
    };

    const updated = await options.db.updateWebhookPayload(eventId, afterPayload);

    await options.db.insertAuditLog({
      admin_user_id: admin.userId,
      admin_email: admin.email,
      action: 'webhook.reconcile',
      target_type: 'webhook',
      target_id: eventId,
      before_state: { reconciled: Boolean(beforePayload.reconciled), status: beforePayload.status },
      after_state: { reconciled: true, reconcile_note: resolutionNote },
      ip_hash: admin.ipHash
    });

    return makeJsonResponse({ ok: true, webhook: updated }, 200, cors.headers);
  }

  // ── GET /audit-logs ────────────────────────────────────────────────────
  if (method === 'GET' && path === '/audit-logs') {
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 25));
    const offset = Math.max(0, Number(url.searchParams.get('offset')) || 0);
    const result = await options.db.listAuditLogs({
      action: url.searchParams.get('action') ?? undefined,
      targetId: url.searchParams.get('target_id') ?? undefined,
      limit,
      offset
    });
    return makeJsonResponse({ ok: true, ...result }, 200, cors.headers);
  }

  return makeJsonResponse({ ok: false, error: 'Route not found.' }, 404, cors.headers);
}

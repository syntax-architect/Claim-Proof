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
  signed_token_hash?: string | null;
  token?: string | null;
  updated_by?: string | null;
  updated_at?: string | null;
}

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
export function computeMrrArrPaise(licenses: LicenseRow[]): {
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
  nowMs?: number;
}) {
  const nowMs = params.nowMs ?? Date.now();
  const sevenDaysMs = nowMs + 7 * 24 * 3600 * 1000;
  const { mrrPaise, arrPaise, activeByPlan } = computeMrrArrPaise(params.licenses);

  let expiringIn7Days = 0;
  let failedOrHalted = 0;
  let revokedCount = 0;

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
  }

  const recentWebhooks = params.webhooks.slice(0, 10);
  let failedWebhooks = 0;
  for (const w of recentWebhooks) {
    if (w.payload && w.payload.status === 'failed') failedWebhooks += 1;
  }

  return {
    totalCustomers: params.totalCustomers,
    activePaidLicenses:
      activeByPlan.starter + activeByPlan.claimradar + activeByPlan.warehouse,
    activeByPlan,
    mrrPaise,
    arrPaise,
    expiringIn7Days,
    failedOrHaltedPayments: failedOrHalted,
    revocationCount: Math.max(params.revocationsCount, revokedCount),
    webhookHealth: {
      recentCount: recentWebhooks.length,
      failedCount: failedWebhooks,
      healthy: failedWebhooks === 0
    }
  };
}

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
  allowBypassMfaForUnitTest?: boolean;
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
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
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

  // 1. Strict Auth Guard BEFORE any database access
  const authResult = await verifyAdminAccess(
    req.headers.get('authorization'),
    req.headers.get('x-forwarded-for') ?? req.headers.get('cf-connecting-ip'),
    options.verifyAuthUser,
    {
      allowedEmails: options.allowedEmails,
      allowBypassMfaForUnitTest: options.allowBypassMfaForUnitTest
    }
  );
  if (!authResult.ok) {
    return makeJsonResponse({ ok: false, error: authResult.error }, authResult.status, cors.headers);
  }
  const admin = authResult.admin;

  // 2. Per-admin distributed (or bounded in-memory) sliding-window rate limit
  const nowMs = options.nowMs ? options.nowMs() : Date.now();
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
  const kid = options.kid ?? 'saboot-admin-1';

  // ── GET /overview ──────────────────────────────────────────────────────
  if (method === 'GET' && path === '/overview') {
    const [{ total: totalCustomers }, licenses, revocations, { webhooks }] = await Promise.all([
      options.db.listCustomers({ limit: 1, offset: 0 }),
      options.db.listLicenses({ limit: 5000 }),
      options.db.listRevocations(),
      options.db.listWebhooks({ limit: 25, offset: 0 })
    ]);
    const kpis = computeOverviewKpis({
      totalCustomers,
      licenses,
      revocationsCount: revocations.length,
      webhooks,
      nowMs
    });
    return makeJsonResponse({ ok: true, data: kpis }, 200, cors.headers);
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
    return makeJsonResponse({ ok: true, ...result }, 200, cors.headers);
  }

  // ── GET /customers/:id ─────────────────────────────────────────────────
  const customerMatch = path.match(/^\/customers\/([^/]+)$/);
  if (method === 'GET' && customerMatch) {
    const detail = await options.db.getCustomerById(decodeURIComponent(customerMatch[1]));
    if (!detail) {
      return makeJsonResponse({ ok: false, error: 'Customer not found.' }, 404, cors.headers);
    }
    return makeJsonResponse({ ok: true, data: detail }, 200, cors.headers);
  }

  // ── POST /licenses/issue ───────────────────────────────────────────────
  if (method === 'POST' && path === '/licenses/issue') {
    const body = parseJsonBody(await req.text());
    if (!body) {
      return makeJsonResponse({ ok: false, error: 'Invalid JSON body.' }, 400, cors.headers);
    }

    const plan = String(body.plan ?? '').trim();
    const days = Math.max(1, Math.min(3650, Number(body.days) || 365));
    const seats = Math.max(1, Math.min(25, Number(body.seats) || 1));
    const customerId = body.customer_id ? String(body.customer_id).trim() : null;
    const billingCycle = (body.billing_cycle ? String(body.billing_cycle) : days <= 35 ? 'monthly' : 'annual') as BillingCycle;
    const fingerprint = String(body.fingerprint ?? '').trim();

    if (!VALID_PLANS.has(plan)) {
      return makeJsonResponse({ ok: false, error: 'Invalid plan specified.' }, 400, cors.headers);
    }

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

    const created = await options.db.createLicense({
      jti,
      customer_id: customerId,
      plan,
      billing_cycle: billingCycle,
      status: 'active',
      seats,
      max_seats: seats,
      fingerprint_sha: fingerprint || null,
      issued_at: new Date(nowMs).toISOString(),
      expires_at: expiresAt,
      signed_token_hash: signedTokenHash,
      updated_by: admin.email,
      updated_at: new Date(nowMs).toISOString()
    });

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
    const jti = decodeURIComponent(licensePatchMatch[1]);
    const existing = await options.db.getLicenseByJti(jti);
    if (!existing) {
      return makeJsonResponse({ ok: false, error: 'License not found.' }, 404, cors.headers);
    }

    const body = parseJsonBody(await req.text());
    if (!body) {
      return makeJsonResponse({ ok: false, error: 'Invalid JSON body.' }, 400, cors.headers);
    }

    const nextPlan = body.plan ? String(body.plan).trim() : existing.plan;
    if (!VALID_PLANS.has(nextPlan)) {
      return makeJsonResponse({ ok: false, error: 'Invalid plan specified.' }, 400, cors.headers);
    }

    const nextSeats =
      body.seats !== undefined
        ? Math.max(1, Math.min(25, Number(body.seats) || 1))
        : (existing.max_seats ?? existing.seats ?? 1);
    const nextStatus = body.status ? (String(body.status) as LicenseStatus) : existing.status;
    const nextBillingCycle = body.billing_cycle
      ? (String(body.billing_cycle) as BillingCycle)
      : existing.billing_cycle;
    const nextExpiresAt = body.expires_at
      ? String(body.expires_at)
      : body.extend_days !== undefined
        ? calculateLicenseExpiry(
            existing.expires_at ? Date.parse(existing.expires_at) : nowMs,
            Number(body.extend_days)
          ).expiresAt
        : existing.expires_at;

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

    const updated = await options.db.updateLicenseByJti(jti, {
      plan: nextPlan,
      seats: nextSeats,
      max_seats: nextSeats,
      status: nextStatus,
      billing_cycle: nextBillingCycle,
      expires_at: nextExpiresAt,
      signed_token_hash: signedTokenHash,
      updated_by: admin.email,
      updated_at: new Date(nowMs).toISOString()
    });

    await options.db.insertAuditLog({
      admin_user_id: admin.userId,
      admin_email: admin.email,
      action: 'license.update',
      target_type: 'license',
      target_id: jti,
      before_state: {
        plan: existing.plan,
        status: existing.status,
        max_seats: existing.max_seats ?? existing.seats,
        expires_at: existing.expires_at,
        billing_cycle: existing.billing_cycle
      },
      after_state: {
        plan: updated?.plan ?? nextPlan,
        status: updated?.status ?? nextStatus,
        max_seats: updated?.max_seats ?? nextSeats,
        expires_at: updated?.expires_at ?? nextExpiresAt,
        billing_cycle: updated?.billing_cycle ?? nextBillingCycle
      },
      ip_hash: admin.ipHash
    });

    return makeJsonResponse(
      { ok: true, license: updated, license_key: refreshedToken },
      200,
      cors.headers
    );
  }

  // ── POST /licenses/:jti/revoke ─────────────────────────────────────────
  const revokeMatch = path.match(/^\/licenses\/([^/]+)\/revoke$/);
  if (method === 'POST' && revokeMatch) {
    const jti = decodeURIComponent(revokeMatch[1]);
    const existing = await options.db.getLicenseByJti(jti);
    if (!existing) {
      return makeJsonResponse({ ok: false, error: 'License not found.' }, 404, cors.headers);
    }
    const body = parseJsonBody(await req.text());
    const reason = String(body?.reason ?? 'Revoked by administrator').trim() || 'Revoked by administrator';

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
    const jti = decodeURIComponent(reinstateMatch[1]);
    const existing = await options.db.getLicenseByJti(jti);
    if (!existing) {
      return makeJsonResponse({ ok: false, error: 'License not found.' }, 404, cors.headers);
    }

    await options.db.deleteRevocation(jti);
    const updated = await options.db.updateLicenseByJti(jti, {
      status: 'active',
      updated_by: admin.email,
      updated_at: new Date(nowMs).toISOString()
    });

    await options.db.insertAuditLog({
      admin_user_id: admin.userId,
      admin_email: admin.email,
      action: 'license.reinstate',
      target_type: 'license',
      target_id: jti,
      before_state: { status: existing.status },
      after_state: { status: 'active' },
      ip_hash: admin.ipHash
    });

    return makeJsonResponse({ ok: true, license: updated }, 200, cors.headers);
  }

  // ── DELETE /devices/:id ────────────────────────────────────────────────
  const deviceMatch = path.match(/^\/devices\/([^/]+)$/);
  if (method === 'DELETE' && deviceMatch) {
    const deviceId = decodeURIComponent(deviceMatch[1]);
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
    const eventId = decodeURIComponent(reconcileMatch[1]);
    const existing = await options.db.getWebhookById(eventId);
    if (!existing) {
      return makeJsonResponse({ ok: false, error: 'Webhook event not found.' }, 404, cors.headers);
    }
    const body = parseJsonBody(await req.text());
    const resolutionNote = String(body?.note ?? 'Manually reconciled by admin').trim();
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

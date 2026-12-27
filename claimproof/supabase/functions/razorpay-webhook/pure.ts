// ═══════════════════════════════════════════════════════════════════════
// SABOOT.in — Pure licensing & webhook utilities (hardened)
// Extracted pure functions for Razorpay webhook signature verification,
// canonical server-side integer-paise price validation (Rule 8), out-of-order
// state precedence, revocation + immutable audit logging, and ES256 JWTs.
//
// Compatible with both Deno (Supabase Edge Functions) and Node.js / Vitest.
// ═══════════════════════════════════════════════════════════════════════

import {
  buildInternalAdminAlertEmail,
  buildLicenseDeliveryEmail,
  buildLicenseRevokedEmail,
  buildPaymentFailedGraceEmail,
  buildRefundProcessedEmail,
  buildSubscriptionCancelledEmail,
  buildSubscriptionRenewalEmail,
  formatIstTimestamp,
  sendEmailViaResend,
  type EmailTemplateOutput
} from '../_shared/emailTemplates.ts';

export { formatIstTimestamp };

export const LICENSE_ISSUER = 'https://saboot.in';
export const VALID_PLANS = new Set(['starter', 'claimradar', 'warehouse']);
export const LICENSE_DAYS = 365;
export const MAX_WEBHOOK_BODY_BYTES = 256 * 1024; // 256 KB hard limit

/**
 * Canonical server-side plan price table in integer paise (Rule 8).
 * Never trust prices or currency values from client notes without checking here.
 */
export const CANONICAL_PLAN_PRICES_PAISE: Record<
  'starter' | 'claimradar' | 'warehouse',
  { monthly: number; annual: number }
> = {
  starter: { monthly: 34900, annual: 249900 },
  claimradar: { monthly: 59900, annual: 449900 },
  warehouse: { monthly: 119900, annual: 899900 }
};

/**
 * Deterministic license state precedence for out-of-order webhook retries.
 * Higher rank always wins when comparing competing status transitions.
 * A late payment.captured/subscription.charged retry can NEVER overwrite
 * a refunded or revoked license.
 */
export const LICENSE_STATE_PRECEDENCE: Record<string, number> = {
  revoked: 5,
  refunded: 4,
  active: 3,
  cancelled: 2,
  halted: 2,
  payment_failed: 1,
  authenticated: 0,
  expired: 0
};

export function isProtectedTerminalStatus(status?: string | null): boolean {
  return status === 'revoked' || status === 'refunded';
}

export function canTransitionStatus(
  currentStatus: string | undefined | null,
  nextStatus: string,
  currentLastEventAt?: number | null,
  incomingEventAt?: number | null
): boolean {
  if (!currentStatus) return true;
  if (isProtectedTerminalStatus(currentStatus) && !isProtectedTerminalStatus(nextStatus)) {
    return false;
  }
  const currentRank = LICENSE_STATE_PRECEDENCE[currentStatus] ?? 0;
  const nextRank = LICENSE_STATE_PRECEDENCE[nextStatus] ?? 0;
  if (isProtectedTerminalStatus(nextStatus)) {
    return nextRank >= currentRank;
  }
  if (
    incomingEventAt !== undefined &&
    incomingEventAt !== null &&
    currentLastEventAt !== undefined &&
    currentLastEventAt !== null
  ) {
    if (incomingEventAt < currentLastEventAt) return false;
    if (incomingEventAt === currentLastEventAt) return nextRank >= currentRank;
    return true;
  }
  return true;
}

/**
 * Infers canonical plan and billing interval strictly from an exact integer-paise
 * Razorpay payment amount + INR currency (for standard Payment Links that omit notes.plan).
 */
export function inferPlanFromAmount(
  amountPaise: unknown,
  currency: unknown
):
  | { ok: true; plan: 'starter' | 'claimradar' | 'warehouse'; interval: 'monthly' | 'annual'; amountPaise: number }
  | { ok: false; reason: string } {
  const normalizedCurrency = String(currency ?? '').trim().toUpperCase();
  if (normalizedCurrency !== 'INR') {
    return {
      ok: false,
      reason: `Unsupported payment currency: ${normalizedCurrency || 'MISSING'} (expected INR)`
    };
  }
  if (
    typeof amountPaise !== 'number' ||
    !Number.isInteger(amountPaise) ||
    !Number.isFinite(amountPaise) ||
    amountPaise <= 0
  ) {
    return { ok: false, reason: `Invalid integer paise amount: ${String(amountPaise)}` };
  }
  for (const [plan, pricing] of Object.entries(CANONICAL_PLAN_PRICES_PAISE) as Array<
    ['starter' | 'claimradar' | 'warehouse', { monthly: number; annual: number }]
  >) {
    if (amountPaise === pricing.monthly) {
      return { ok: true, plan, interval: 'monthly', amountPaise };
    }
    if (amountPaise === pricing.annual) {
      return { ok: true, plan, interval: 'annual', amountPaise };
    }
  }
  return {
    ok: false,
    reason: `Unrecognized payment amount: ${amountPaise} paise does not match any canonical SABOOT plan price`
  };
}

export function defaultSeatsForPlan(plan: string): number {
  return plan === 'warehouse' ? 3 : 1;
}

export interface LicenseEmailPayload {
  to: string;
  subject: string;
  html: string;
  text: string;
  plan: string;
  seats: number;
  expiresAtIso: string;
  jti: string;
  token: string;
  paymentId?: string;
  amountPaise?: number;
  interval?: 'monthly' | 'annual' | string;
  purchasedAt?: string | number;
}

export interface TransactionalEmailPayload extends EmailTemplateOutput {
  to: string;
  redactValues?: string[];
}

export type LicenseEmailSender = (
  payload: LicenseEmailPayload
) => Promise<{ ok: boolean; id?: string; error?: string }>;

export type TransactionalEmailSender = (
  payload: TransactionalEmailPayload
) => Promise<{ ok: boolean; id?: string; error?: string }>;

export function buildLicenseEmailContent(params: {
  to: string;
  plan: string;
  seats: number;
  expiresAtIso: string;
  jti: string;
  token: string;
  paymentId?: string;
  amountPaise?: number;
  interval?: 'monthly' | 'annual' | string;
  purchasedAt?: string | number;
}): LicenseEmailPayload {
  const rendered = buildLicenseDeliveryEmail({
    plan: params.plan,
    seats: params.seats,
    expiresAtIso: params.expiresAtIso,
    jti: params.jti,
    token: params.token,
    paymentId: params.paymentId,
    amountPaise: params.amountPaise,
    interval: params.interval,
    purchasedAt: params.purchasedAt
  });

  return {
    ...params,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text
  };
}

export async function sendLicenseEmailViaResend(params: {
  apiKey: string;
  fromEmail: string;
  payload: LicenseEmailPayload;
  fetchImpl?: typeof fetch;
}): Promise<{ ok: boolean; id?: string; error?: string }> {
  return sendEmailViaResend({
    apiKey: params.apiKey,
    fromEmail: params.fromEmail,
    to: params.payload.to,
    subject: params.payload.subject,
    html: params.payload.html,
    text: params.payload.text,
    redactValues: [params.payload.token],
    fetchImpl: params.fetchImpl
  });
}

/**
 * Validates Razorpay payment currency and integer-paise amount against the
 * canonical server-side price table.
 */
export function validatePlanPayment(
  plan: string,
  amountPaise: unknown,
  currency: unknown,
  billingInterval?: string
): { ok: true; interval: 'monthly' | 'annual'; amountPaise: number } | { ok: false; reason: string } {
  const normalizedCurrency = String(currency ?? '').trim().toUpperCase();
  if (normalizedCurrency !== 'INR') {
    return {
      ok: false,
      reason: `Unsupported payment currency: ${normalizedCurrency || 'MISSING'} (expected INR)`
    };
  }
  if (!(plan in CANONICAL_PLAN_PRICES_PAISE)) {
    return { ok: false, reason: `Unknown plan: ${plan}` };
  }
  if (
    typeof amountPaise !== 'number' ||
    !Number.isInteger(amountPaise) ||
    !Number.isFinite(amountPaise) ||
    amountPaise <= 0
  ) {
    return { ok: false, reason: `Invalid integer paise amount: ${String(amountPaise)}` };
  }
  const pricing = CANONICAL_PLAN_PRICES_PAISE[plan as keyof typeof CANONICAL_PLAN_PRICES_PAISE];
  const intervalHint = billingInterval?.trim().toLowerCase();

  if (intervalHint === 'monthly' || intervalHint === 'month') {
    if (amountPaise !== pricing.monthly) {
      return {
        ok: false,
        reason: `Amount mismatch for ${plan} monthly: received ${amountPaise} paise, expected ${pricing.monthly} paise`
      };
    }
    return { ok: true, interval: 'monthly', amountPaise };
  }
  if (intervalHint === 'annual' || intervalHint === 'yearly' || intervalHint === 'year') {
    if (amountPaise !== pricing.annual) {
      return {
        ok: false,
        reason: `Amount mismatch for ${plan} annual: received ${amountPaise} paise, expected ${pricing.annual} paise`
      };
    }
    return { ok: true, interval: 'annual', amountPaise };
  }

  if (amountPaise === pricing.annual) {
    return { ok: true, interval: 'annual', amountPaise };
  }
  if (amountPaise === pricing.monthly) {
    return { ok: true, interval: 'monthly', amountPaise };
  }
  return {
    ok: false,
    reason: `Amount mismatch for ${plan}: received ${amountPaise} paise, expected ${pricing.monthly} (monthly) or ${pricing.annual} (annual) paise`
  };
}

/**
 * Milestone Gate: Per SABOOT Roadmap, recurring automated Razorpay Subscriptions
 * are added only after achieving at least 20 manual sales in Phase 1.
 */
export const MIN_MANUAL_SALES_FOR_SUBSCRIPTIONS = 20;

export const SUBSCRIPTION_GRACE_PERIOD_DAYS = 3;
export const SUBSCRIPTION_GRACE_PERIOD_SECONDS = 3 * 24 * 3600;

export const RAZORPAY_DOC_CITATIONS = {
  subscriptions: 'https://razorpay.com/docs/api/payments/subscriptions/webhooks/',
  subscriptionPayloads: 'https://razorpay.com/docs/webhooks/payloads/subscriptions/',
  paymentsPayloads: 'https://razorpay.com/docs/webhooks/payloads/payments/',
  refundsPayloads: 'https://razorpay.com/docs/webhooks/payloads/refunds/',
  disputesPayloads: 'https://razorpay.com/docs/webhooks/disputes'
} as const;

export interface JwtParts {
  headerB64: string;
  payloadB64: string;
  signingInput: string;
  signatureB64: string;
  payload: Record<string, unknown>;
}

export interface LicenseJwtPayloadParams {
  licenseId: string;
  plan: string;
  seats: number;
  maxDevices?: number;
  fingerprint?: string;
  licenseeName?: string;
  iat: number;
  exp: number;
  jti: string;
  iss?: string;
  customerId?: string;
  subscriptionId?: string;
  subscriptionStatus?: string;
  renewsAt?: number;
  current_end?: number;
}

export interface LicenseJwtHeaderOptions {
  alg?: string;
  typ?: string;
  kid?: string;
}

export interface LicenseExpiryResult {
  expiresAt: string;
  exp: number;
}

export interface SubscriptionExpiryResult {
  paidPeriodEndSec: number;
  paidPeriodEndIso: string;
  expiresAtSec: number;
  expiresAtIso: string;
  renewsAtIso: string;
  graceDays: number;
}

export const b64url = (bytes: Uint8Array): string => {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

function randomJti(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '')}`;
  }
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return `${prefix}_${Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')}`;
}

export const timingSafeEqual = (a: string, b: string): boolean => {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
};

export function calculateLicenseExpiry(
  nowMs: number = Date.now(),
  days: number = LICENSE_DAYS
): LicenseExpiryResult {
  const expiresAtMs = nowMs + days * 24 * 3600 * 1000;
  return {
    expiresAt: new Date(expiresAtMs).toISOString(),
    exp: Math.floor(expiresAtMs / 1000)
  };
}

export function calculateSubscriptionExpiry(
  currentEndSec: number,
  graceDays: number = SUBSCRIPTION_GRACE_PERIOD_DAYS
): SubscriptionExpiryResult {
  const expiresAtSec = currentEndSec + graceDays * 24 * 3600;
  return {
    paidPeriodEndSec: currentEndSec,
    paidPeriodEndIso: new Date(currentEndSec * 1000).toISOString(),
    expiresAtSec,
    expiresAtIso: new Date(expiresAtSec * 1000).toISOString(),
    renewsAtIso: new Date(currentEndSec * 1000).toISOString(),
    graceDays
  };
}

export async function verifyRazorpaySignature(
  body: string,
  signature: string,
  secret: string
): Promise<boolean> {
  if (!signature || !secret) return false;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body));
  const expected = Array.from(new Uint8Array(mac))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return timingSafeEqual(expected, signature);
}

export function buildLicenseJwtParts(
  params: LicenseJwtPayloadParams,
  headerOptions: LicenseJwtHeaderOptions = {}
): JwtParts {
  const header = {
    alg: headerOptions.alg ?? 'ES256',
    typ: headerOptions.typ ?? 'JWT',
    kid: headerOptions.kid ?? 'cp-dev-1'
  };

  const customerId = params.customerId || params.licenseId;
  const payload: Record<string, unknown> = {
    iss: params.iss ?? LICENSE_ISSUER,
    sub: customerId,
    cid: customerId,
    plan: params.plan,
    seats: params.seats,
    iat: params.iat,
    exp: params.exp,
    jti: params.jti
  };

  if (typeof params.maxDevices === 'number' && params.maxDevices >= 1) {
    payload.maxDevices = Math.floor(params.maxDevices);
  }
  if (params.fingerprint && params.fingerprint.trim().length > 0) {
    payload.fp = params.fingerprint.trim();
  }
  if (params.subscriptionId) payload.subscriptionId = params.subscriptionId;
  if (params.subscriptionStatus) payload.subscriptionStatus = params.subscriptionStatus;
  if (params.renewsAt) payload.renewsAt = params.renewsAt;
  if (params.current_end) payload.current_end = params.current_end;
  if (params.licenseeName) payload.name = params.licenseeName;

  const headerB64 = b64url(new TextEncoder().encode(JSON.stringify(header)));
  const payloadB64 = b64url(new TextEncoder().encode(JSON.stringify(payload)));
  const signingInput = `${headerB64}.${payloadB64}`;

  return { headerB64, payloadB64, signingInput, signatureB64: '', payload };
}

export async function signEs256Jwt(parts: JwtParts, privateJwk: JsonWebKey): Promise<string> {
  const key = await crypto.subtle.importKey(
    'jwk',
    privateJwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    key,
    new TextEncoder().encode(parts.signingInput)
  );
  return `${parts.headerB64}.${parts.payloadB64}.${b64url(new Uint8Array(sig))}`;
}

export async function buildAndSignLicenseJwt(
  params: LicenseJwtPayloadParams,
  privateJwk: JsonWebKey,
  headerOptions: LicenseJwtHeaderOptions = {}
): Promise<string> {
  const parts = buildLicenseJwtParts(params, headerOptions);
  return signEs256Jwt(parts, privateJwk);
}

/* ── Webhook Database Adapter & Event Dispatcher ─────────────────────── */

export interface StoredLicenseRow {
  id: string;
  plan: string;
  seats: number;
  status: string;
  customer_id?: string | null;
  fingerprint_sha?: string;
  jti?: string;
  expires_at?: string | null;
  renews_at?: string | null;
  razorpay_payment_id?: string | null;
  last_event_at?: number | null;
  abuse_flagged?: boolean | null;
  abuse_reason?: string | null;
}

export interface WebhookDatabaseAdapter {
  isEventProcessed(eventId: string): Promise<boolean>;
  isUtrProcessed?(utrReference: string): Promise<boolean>;
  recordEvent(
    eventId: string,
    eventType: string,
    payload: unknown,
    meta?: { alertReason?: string; eventCreatedAt?: number }
  ): Promise<boolean | void>;
  /**
   * Releases an event idempotency claim when processing fails transiently
   * BEFORE any license state is mutated, or when blocked by a recoverable gate.
   */
  releaseEvent?(eventId: string): Promise<void>;
  flagEventAlert?(eventId: string, alertReason: string): Promise<void>;
  getManualSalesCount?(): Promise<number>;
  upsertDevice?(fingerprint: string, label?: string): Promise<{ id: string } | null>;
  upsertCustomer?(customer: {
    email: string;
    phone?: string | null;
    business_name?: string | null;
  }): Promise<{ id: string; auth_user_id?: string | null } | null>;
  upsertLicense(license: {
    id?: string;
    customer_id?: string | null;
    owner?: string | null;
    plan: string;
    billing_cycle?: 'monthly' | 'annual';
    seats: number;
    max_seats?: number;
    status: string;
    fingerprint_sha?: string | null;
    device_id?: string | null;
    subscription_id?: string;
    expires_at: string;
    renews_at?: string;
    razorpay_payment_id?: string;
    jti?: string;
    token?: string;
    last_event_at?: number;
  }): Promise<{ id: string; jti?: string; status?: string }>;
  getLicenseBySubscriptionId(subscriptionId: string): Promise<StoredLicenseRow | null>;
  getLicenseByPaymentId(paymentId: string): Promise<StoredLicenseRow | null>;
  updateLicense(id: string, updates: Record<string, unknown>): Promise<void>;
  revokeLicenseByPaymentId(paymentId: string, reason?: string): Promise<void>;
  recordRevocation?(entry: {
    jti: string;
    license_id?: string;
    razorpay_payment_id?: string;
    reason: string;
    source_event: string;
  }): Promise<void>;
  recordAudit?(entry: {
    license_id?: string;
    jti?: string;
    razorpay_payment_id?: string;
    event_id?: string;
    event_type: string;
    action: string;
    previous_status?: string;
    new_status?: string;
    details?: Record<string, unknown>;
  }): Promise<void>;
  recordPayment(payment: {
    razorpay_payment_id: string;
    razorpay_order_id?: string | null;
    amount: number;
    currency: string;
    status: string;
    plan?: string;
    error_code?: string | null;
    error_description?: string | null;
    license_id?: string;
    subscription_id?: string;
    utr_reference?: string | null;
    notes?: Record<string, unknown>;
  }): Promise<void>;
}

export interface ProcessWebhookResult {
  ok: boolean;
  status: number;
  error?: string;
  deduped?: boolean;
  ignoredOutOfOrder?: boolean;
  alert?: string;
  event?: string;
  token?: string;
  licenseId?: string;
  licenseStatus?: string;
  expiresAt?: string;
  renewsAt?: string;
  revoked?: boolean;
  disputeStatus?: 'created' | 'won' | 'lost' | 'closed';
  abuseFlagged?: boolean;
  milestoneBlocked?: boolean;
  emailSent?: boolean;
}

function normalizeBuyerEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const email = raw.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

function normalizeBuyerPhone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const phone = raw.trim();
  return phone.length >= 6 && phone.length <= 24 ? phone : null;
}

async function deliverLicenseEmailBestEffort(params: {
  sendLicenseEmail?: LicenseEmailSender;
  dbAdapter: WebhookDatabaseAdapter;
  to: string | null;
  plan: string;
  seats: number;
  expiresAtIso: string;
  jti: string;
  token?: string;
  licenseId: string;
  paymentId?: string;
  amountPaise?: number;
  interval?: 'monthly' | 'annual' | string;
  purchasedAt?: string | number;
  eventId: string;
  eventType: string;
}): Promise<boolean> {
  if (!params.sendLicenseEmail || !params.to || !params.token) return false;
  const emailPayload = buildLicenseEmailContent({
    to: params.to,
    plan: params.plan,
    seats: params.seats,
    expiresAtIso: params.expiresAtIso,
    jti: params.jti,
    token: params.token,
    paymentId: params.paymentId,
    amountPaise: params.amountPaise,
    interval: params.interval,
    purchasedAt: params.purchasedAt
  });

  let sendRes: { ok: boolean; id?: string; error?: string };
  try {
    sendRes = await params.sendLicenseEmail(emailPayload);
  } catch (err) {
    sendRes = {
      ok: false,
      error: err instanceof Error ? err.message : 'Unexpected email delivery error'
    };
  }

  await params.dbAdapter.recordAudit?.({
    license_id: params.licenseId,
    jti: params.jti,
    razorpay_payment_id: params.paymentId,
    event_id: params.eventId,
    event_type: params.eventType,
    action: sendRes.ok ? 'email_sent' : 'email_failed',
    details: {
      to: params.to,
      plan: params.plan,
      seats: params.seats,
      ...(sendRes.ok ? { resendId: sendRes.id } : { error: sendRes.error ?? 'delivery_failed' })
    }
  });

  return sendRes.ok;
}

async function resolveCustomerEmailBestEffort(
  directEmail: string | null,
  licenseId: string | undefined,
  lookupCustomerEmail?: (licenseId: string) => Promise<string | null>
): Promise<string | null> {
  if (directEmail) return directEmail;
  if (!licenseId || !lookupCustomerEmail) return null;
  try {
    return normalizeBuyerEmail(await lookupCustomerEmail(licenseId));
  } catch {
    return null;
  }
}

async function deliverTransactionalEmailBestEffort(params: {
  sendTransactionalEmail?: TransactionalEmailSender;
  dbAdapter: WebhookDatabaseAdapter;
  to: string | null;
  template: EmailTemplateOutput;
  templateName: string;
  redactValues?: string[];
  licenseId?: string;
  jti?: string;
  paymentId?: string;
  eventId: string;
  eventType: string;
}): Promise<boolean> {
  if (!params.sendTransactionalEmail || !params.to) return false;

  let sendRes: { ok: boolean; id?: string; error?: string };
  try {
    sendRes = await params.sendTransactionalEmail({
      to: params.to,
      ...params.template,
      redactValues: params.redactValues
    });
  } catch (err) {
    sendRes = {
      ok: false,
      error: err instanceof Error ? err.message : 'Unexpected email delivery error'
    };
  }

  try {
    await params.dbAdapter.recordAudit?.({
      license_id: params.licenseId,
      jti: params.jti,
      razorpay_payment_id: params.paymentId,
      event_id: params.eventId,
      event_type: params.eventType,
      action: sendRes.ok ? 'email_sent' : 'email_failed',
      details: {
        to: params.to,
        template: params.templateName,
        ...(sendRes.ok ? { resendId: sendRes.id } : { error: sendRes.error ?? 'delivery_failed' })
      }
    });
  } catch {
    // Best-effort audit logging must never break webhook acknowledgement
  }

  return sendRes.ok;
}

async function logAlert(
  dbAdapter: WebhookDatabaseAdapter,
  eventId: string,
  eventType: string,
  reason: string,
  details?: Record<string, unknown>
): Promise<void> {
  if (dbAdapter.flagEventAlert) {
    await dbAdapter.flagEventAlert(eventId, reason);
  }
  if (dbAdapter.recordAudit) {
    await dbAdapter.recordAudit({
      event_id: eventId,
      event_type: eventType,
      action: 'security_alert',
      details: { reason, ...(details ?? {}) }
    });
  }
}

export async function processRazorpayWebhook(
  rawBody: string,
  signature: string,
  secret: string,
  dbAdapter: WebhookDatabaseAdapter,
  options?: {
    signingKey?: JsonWebKey;
    kid?: string;
    eventIdHeader?: string;
    manualSalesCount?: number;
    sendLicenseEmail?: LicenseEmailSender;
    sendTransactionalEmail?: TransactionalEmailSender;
    adminAlertEmail?: string;
    lookupCustomerEmail?: (licenseId: string) => Promise<string | null>;
    /** Fail closed with HTTP 500 if signingKey is missing on license-issuing events. */
    requireSigningKey?: boolean;
  }
): Promise<ProcessWebhookResult> {
  // 0. Payload size guard (256 KB raw UTF-8 byte ceiling)
  if (new TextEncoder().encode(rawBody).byteLength > MAX_WEBHOOK_BODY_BYTES) {
    return { ok: false, status: 413, error: 'payload too large' };
  }

  // 1. Strict raw-body HMAC-SHA256 verification BEFORE parsing JSON
  const valid = await verifyRazorpaySignature(rawBody, signature, secret);
  if (!valid) {
    return { ok: false, status: 401, error: 'invalid signature' };
  }

  // 2. Parse payload safely
  let event: Record<string, unknown>;
  try {
    const parsed = JSON.parse(rawBody);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, status: 400, error: 'invalid json' };
    }
    event = parsed as Record<string, unknown>;
  } catch {
    return { ok: false, status: 400, error: 'invalid json' };
  }

  const eventType = String(event.event ?? '');
  const eventCreatedAt =
    typeof event.created_at === 'number' && Number.isFinite(event.created_at)
      ? Math.floor(event.created_at)
      : Math.floor(Date.now() / 1000);
  const payloadObj = (event.payload ?? {}) as Record<string, unknown>;
  const eventId =
    options?.eventIdHeader ||
    (typeof event.id === 'string' ? event.id : null) ||
    `${eventType}-${eventCreatedAt}`;

  // 3. Atomic idempotency check (fast 200 OK on duplicates)
  const alreadyProcessed = await dbAdapter.isEventProcessed(eventId);
  if (alreadyProcessed) {
    return { ok: true, status: 200, deduped: true, event: eventType };
  }
  const claimed = await dbAdapter.recordEvent(eventId, eventType, event, { eventCreatedAt });
  if (claimed === false) {
    return { ok: true, status: 200, deduped: true, event: eventType };
  }

  let licenseMutated = false;
  try {
  const isSubscriptionEvent = eventType.startsWith('subscription.');

  // 4. Milestone check: recurring subscriptions require >= 20 manual sales
  if (isSubscriptionEvent) {
    let salesCount = options?.manualSalesCount;
    if (salesCount === undefined && dbAdapter.getManualSalesCount) {
      salesCount = await dbAdapter.getManualSalesCount();
    }
    if (salesCount !== undefined && salesCount < MIN_MANUAL_SALES_FOR_SUBSCRIPTIONS) {
      // Release claim so retries succeed once the 20-sale milestone is reached
      await dbAdapter.releaseEvent?.(eventId);
      return {
        ok: false,
        status: 403,
        error: `Subscriptions milestone not reached (requires at least ${MIN_MANUAL_SALES_FOR_SUBSCRIPTIONS} manual sales; current: ${salesCount})`,
        milestoneBlocked: true,
        event: eventType
      };
    }
  }

  const kid = (options?.kid ?? '').trim() || 'cp-dev-1';
  const needsSigningKey =
    eventType === 'payment.captured' ||
    eventType === 'subscription.activated' ||
    eventType === 'subscription.charged';
  if (needsSigningKey && options?.requireSigningKey && !options?.signingKey) {
    await dbAdapter.releaseEvent?.(eventId);
    await dbAdapter.recordAudit?.({
      event_id: eventId,
      event_type: eventType,
      action: 'signing_key_missing',
      details: { reason: 'LICENSE_SIGNING_KEY_JWK_B64 is missing or invalid' }
    });
    return {
      ok: false,
      status: 500,
      error: 'license signing key unavailable',
      event: eventType
    };
  }

  // 5. Subscription Activated
  if (eventType === 'subscription.activated') {
    const subEntity = ((payloadObj.subscription as Record<string, unknown>)?.entity ?? {}) as Record<
      string,
      unknown
    >;
    const subId = String(subEntity.id ?? '');
    const paymentEntity = ((payloadObj.payment as Record<string, unknown>)?.entity ?? {}) as Record<
      string,
      unknown
    >;
    const currentEnd =
      Number(subEntity.current_end) || Math.floor(Date.now() / 1000) + 30 * 24 * 3600;
    const rawSubNotes = subEntity.notes;
    const notes =
      rawSubNotes && typeof rawSubNotes === 'object' && !Array.isArray(rawSubNotes)
        ? (rawSubNotes as Record<string, unknown>)
        : {};
    const plan = String(notes.plan ?? 'claimradar').trim().toLowerCase();
    if (!VALID_PLANS.has(plan)) {
      await logAlert(dbAdapter, eventId, eventType, `Unknown plan in subscription notes: ${plan}`, {
        subId,
        plan
      });
      return {
        ok: false,
        status: 422,
        error: 'unknown plan',
        alert: `Unknown plan in subscription notes: ${plan}`,
        event: eventType
      };
    }
    const rawFp = String(notes.fingerprint ?? '').trim();
    const fingerprint = rawFp || undefined;
    const parsedSubSeats = notes.seats !== undefined ? parseInt(String(notes.seats), 10) : NaN;
    const seats =
      Number.isFinite(parsedSubSeats) && parsedSubSeats >= 1
        ? Math.min(25, parsedSubSeats)
        : defaultSeatsForPlan(plan);
    const buyerEmail = normalizeBuyerEmail(paymentEntity.email ?? notes.email ?? subEntity.email);
    const buyerPhone = normalizeBuyerPhone(paymentEntity.contact ?? notes.phone ?? notes.contact);
    const licenseeName =
      typeof (notes.licensee_name ?? notes.name) === 'string'
        ? String(notes.licensee_name ?? notes.name)
        : undefined;

    let linkedCustomerId: string | null = null;
    let linkedOwnerId: string | null = null;
    if (buyerEmail && dbAdapter.upsertCustomer) {
      const cust = await dbAdapter.upsertCustomer({
        email: buyerEmail,
        phone: buyerPhone,
        business_name: licenseeName ?? null
      });
      linkedCustomerId = cust?.id ?? null;
      linkedOwnerId = cust?.auth_user_id ?? null;
    }
    const customerId = String(linkedCustomerId || subEntity.customer_id || notes.customerId || subId);

    const existingSub = subId ? await dbAdapter.getLicenseBySubscriptionId(subId) : null;
    if (
      existingSub &&
      !canTransitionStatus(existingSub.status, 'active', existingSub.last_event_at, eventCreatedAt)
    ) {
      return {
        ok: true,
        status: 200,
        event: eventType,
        licenseId: existingSub.id,
        licenseStatus: existingSub.status,
        ignoredOutOfOrder: true
      };
    }

    const { expiresAtSec, expiresAtIso, renewsAtIso } = calculateSubscriptionExpiry(
      currentEnd,
      SUBSCRIPTION_GRACE_PERIOD_DAYS
    );
    const jti = randomJti('jti');

    const rawSubInterval =
      typeof (notes.interval ?? notes.billing_interval) === 'string'
        ? String(notes.interval ?? notes.billing_interval).trim().toLowerCase()
        : '';
    const subBillingCycle: 'monthly' | 'annual' =
      rawSubInterval === 'annual' || rawSubInterval === 'yearly' || rawSubInterval === 'year'
        ? 'annual'
        : 'monthly';

    licenseMutated = true;
    const lic = await dbAdapter.upsertLicense({
      customer_id: linkedCustomerId,
      owner: linkedOwnerId,
      subscription_id: subId,
      plan,
      billing_cycle: subBillingCycle,
      seats,
      max_seats: seats,
      status: 'active',
      fingerprint_sha: fingerprint ?? null,
      expires_at: expiresAtIso,
      renews_at: renewsAtIso,
      jti,
      last_event_at: eventCreatedAt
    });

    let token: string | undefined;
    if (options?.signingKey) {
      token = await buildAndSignLicenseJwt(
        {
          licenseId: lic.id,
          customerId,
          subscriptionId: subId,
          subscriptionStatus: 'active',
          plan,
          seats,
          maxDevices: seats,
          fingerprint,
          licenseeName,
          current_end: currentEnd,
          renewsAt: currentEnd,
          iat: Math.floor(Date.now() / 1000),
          exp: expiresAtSec,
          jti
        },
        options.signingKey,
        { kid }
      );
      await dbAdapter.updateLicense(lic.id, { token });
    }

    await dbAdapter.recordAudit?.({
      license_id: lic.id,
      jti,
      event_id: eventId,
      event_type: eventType,
      action: 'license_activated',
      previous_status: existingSub?.status,
      new_status: 'active',
      details: { plan, seats, subscriptionId: subId, customerId: linkedCustomerId }
    });

    const subPaymentId =
      typeof paymentEntity.id === 'string' && paymentEntity.id.trim()
        ? paymentEntity.id.trim()
        : undefined;
    const subAmountPaise =
      typeof paymentEntity.amount === 'number' && Number.isInteger(paymentEntity.amount)
        ? paymentEntity.amount
        : undefined;
    const subInterval =
      typeof (notes.interval ?? notes.billing_interval) === 'string'
        ? String(notes.interval ?? notes.billing_interval)
        : undefined;

    const emailSent = await deliverLicenseEmailBestEffort({
      sendLicenseEmail: options?.sendLicenseEmail,
      dbAdapter,
      to: buyerEmail,
      plan,
      seats,
      expiresAtIso,
      jti,
      token,
      licenseId: lic.id,
      paymentId: subPaymentId,
      amountPaise: subAmountPaise,
      interval: subInterval,
      purchasedAt: eventCreatedAt,
      eventId,
      eventType
    });

    return {
      ok: true,
      status: 200,
      event: eventType,
      licenseId: lic.id,
      licenseStatus: 'active',
      expiresAt: expiresAtIso,
      renewsAt: renewsAtIso,
      token,
      emailSent
    };
  }

  // 6. Subscription Charged (Recurring renewal with price/currency check)
  if (eventType === 'subscription.charged') {
    const subEntity = ((payloadObj.subscription as Record<string, unknown>)?.entity ?? {}) as Record<
      string,
      unknown
    >;
    const paymentEntity = ((payloadObj.payment as Record<string, unknown>)?.entity ?? {}) as Record<
      string,
      unknown
    >;
    const subId = String(subEntity.id ?? '');
    const paymentId = String(paymentEntity.id ?? '');
    const notes = ((subEntity.notes ?? {}) as Record<string, string>) || {};
    const existingSub = subId ? await dbAdapter.getLicenseBySubscriptionId(subId) : null;
    const plan = String(existingSub?.plan || notes.plan || 'claimradar');

    if (
      existingSub &&
      !canTransitionStatus(existingSub.status, 'active', existingSub.last_event_at, eventCreatedAt)
    ) {
      return {
        ok: true,
        status: 200,
        event: eventType,
        licenseId: existingSub.id,
        licenseStatus: existingSub.status,
        ignoredOutOfOrder: true
      };
    }

    const priceCheck = validatePlanPayment(
      plan,
      paymentEntity.amount,
      paymentEntity.currency,
      notes.interval ?? notes.billing_interval
    );
    if (!priceCheck.ok) {
      await logAlert(dbAdapter, eventId, eventType, priceCheck.reason, {
        paymentId,
        subId,
        plan,
        amount: paymentEntity.amount,
        currency: paymentEntity.currency
      });
      return { ok: false, status: 422, error: 'payment validation failed', alert: priceCheck.reason, event: eventType };
    }

    const currentEnd =
      Number(subEntity.current_end) || Math.floor(Date.now() / 1000) + 30 * 24 * 3600;
    const { expiresAtSec, expiresAtIso, renewsAtIso } = calculateSubscriptionExpiry(
      currentEnd,
      SUBSCRIPTION_GRACE_PERIOD_DAYS
    );

    await dbAdapter.recordPayment({
      razorpay_payment_id: paymentId,
      razorpay_order_id: paymentEntity.order_id ? String(paymentEntity.order_id) : null,
      amount: priceCheck.amountPaise,
      currency: 'INR',
      status: 'captured',
      plan,
      subscription_id: subId
    });

    let lic = existingSub;
    const jti = randomJti('jti');
    const buyerEmail = normalizeBuyerEmail(paymentEntity.email ?? notes.email ?? subEntity.email);
    const buyerPhone = normalizeBuyerPhone(paymentEntity.contact ?? notes.phone ?? notes.contact);
    let linkedCustomerId: string | null = null;
    let linkedOwnerId: string | null = null;
    licenseMutated = true;
    if (!lic) {
      if (buyerEmail && dbAdapter.upsertCustomer) {
        const cust = await dbAdapter.upsertCustomer({
          email: buyerEmail,
          phone: buyerPhone,
          business_name: notes.licensee_name ?? notes.name ?? null
        });
        linkedCustomerId = cust?.id ?? null;
        linkedOwnerId = cust?.auth_user_id ?? null;
      }
      const parsedSeats = notes.seats !== undefined ? parseInt(String(notes.seats), 10) : NaN;
      const seats =
        Number.isFinite(parsedSeats) && parsedSeats >= 1
          ? Math.min(25, parsedSeats)
          : defaultSeatsForPlan(plan);
      const inserted = await dbAdapter.upsertLicense({
        customer_id: linkedCustomerId,
        owner: linkedOwnerId,
        subscription_id: subId,
        plan,
        billing_cycle: priceCheck.interval,
        seats,
        max_seats: seats,
        status: 'active',
        fingerprint_sha: String(notes.fingerprint ?? '').trim() || null,
        expires_at: expiresAtIso,
        renews_at: renewsAtIso,
        razorpay_payment_id: paymentId,
        jti,
        last_event_at: eventCreatedAt
      });
      lic = { id: inserted.id, plan, seats, status: 'active', jti };
    } else {
      await dbAdapter.updateLicense(lic.id, {
        status: 'active',
        billing_cycle: priceCheck.interval,
        expires_at: expiresAtIso,
        renews_at: renewsAtIso,
        razorpay_payment_id: paymentId,
        last_event_at: eventCreatedAt
      });
    }

    let token: string | undefined;
    if (options?.signingKey) {
      const customerId = String(linkedCustomerId || subEntity.customer_id || lic.id);
      token = await buildAndSignLicenseJwt(
        {
          licenseId: lic.id,
          customerId,
          subscriptionId: subId,
          subscriptionStatus: 'active',
          plan: lic.plan,
          seats: lic.seats,
          maxDevices: lic.seats,
          fingerprint: lic.fingerprint_sha ?? '',
          current_end: currentEnd,
          renewsAt: currentEnd,
          iat: Math.floor(Date.now() / 1000),
          exp: expiresAtSec,
          jti
        },
        options.signingKey,
        { kid }
      );
      await dbAdapter.updateLicense(lic.id, { token, jti });
    }

    await dbAdapter.recordAudit?.({
      license_id: lic.id,
      jti,
      razorpay_payment_id: paymentId,
      event_id: eventId,
      event_type: eventType,
      action: 'subscription_charged',
      previous_status: existingSub?.status,
      new_status: 'active',
      details: { amountPaise: priceCheck.amountPaise, currency: 'INR', plan }
    });

    const emailSent = !existingSub
      ? await deliverLicenseEmailBestEffort({
          sendLicenseEmail: options?.sendLicenseEmail,
          dbAdapter,
          to: buyerEmail,
          plan: lic.plan,
          seats: lic.seats,
          expiresAtIso,
          jti,
          token,
          licenseId: lic.id,
          paymentId,
          amountPaise: priceCheck.amountPaise,
          interval: priceCheck.interval,
          purchasedAt: eventCreatedAt,
          eventId,
          eventType
        })
      : await deliverTransactionalEmailBestEffort({
          sendTransactionalEmail: options?.sendTransactionalEmail,
          dbAdapter,
          to: await resolveCustomerEmailBestEffort(
            buyerEmail,
            lic.id,
            options?.lookupCustomerEmail
          ),
          template: buildSubscriptionRenewalEmail({
            plan: lic.plan,
            seats: lic.seats,
            validUntilIso: expiresAtIso,
            jti,
            token,
            paymentId,
            amountPaise: priceCheck.amountPaise,
            interval: priceCheck.interval,
            chargedAt: eventCreatedAt
          }),
          templateName: 'subscription_renewal',
          redactValues: token ? [token] : undefined,
          licenseId: lic.id,
          jti,
          paymentId,
          eventId,
          eventType
        });

    return {
      ok: true,
      status: 200,
      event: eventType,
      licenseId: lic.id,
      licenseStatus: 'active',
      expiresAt: expiresAtIso,
      renewsAt: renewsAtIso,
      token,
      emailSent
    };
  }

  // 7. Subscription Halted
  if (eventType === 'subscription.halted') {
    const subEntity = ((payloadObj.subscription as Record<string, unknown>)?.entity ?? {}) as Record<
      string,
      unknown
    >;
    const subId = String(subEntity.id ?? '');
    const lic = await dbAdapter.getLicenseBySubscriptionId(subId);
    if (lic) {
      if (!canTransitionStatus(lic.status, 'halted', lic.last_event_at, eventCreatedAt)) {
        return {
          ok: true,
          status: 200,
          event: eventType,
          licenseId: lic.id,
          licenseStatus: lic.status,
          ignoredOutOfOrder: true
        };
      }
      await dbAdapter.updateLicense(lic.id, { status: 'halted', last_event_at: eventCreatedAt });
      await dbAdapter.recordAudit?.({
        license_id: lic.id,
        jti: lic.jti,
        event_id: eventId,
        event_type: eventType,
        action: 'status_changed',
        previous_status: lic.status,
        new_status: 'halted'
      });
    }
    const haltedNotes =
      subEntity.notes && typeof subEntity.notes === 'object' && !Array.isArray(subEntity.notes)
        ? (subEntity.notes as Record<string, unknown>)
        : {};
    const haltedDirectEmail = normalizeBuyerEmail(subEntity.email ?? haltedNotes.email);
    const haltedRecipient = await resolveCustomerEmailBestEffort(
      haltedDirectEmail,
      lic?.id,
      options?.lookupCustomerEmail
    );
    const haltedEmailSent = await deliverTransactionalEmailBestEffort({
      sendTransactionalEmail: options?.sendTransactionalEmail,
      dbAdapter,
      to: haltedRecipient,
      template: buildPaymentFailedGraceEmail({
        plan: lic?.plan ?? String(haltedNotes.plan ?? 'claimradar'),
        graceDays: SUBSCRIPTION_GRACE_PERIOD_DAYS,
        graceEndsAtIso: lic?.expires_at ?? undefined
      }),
      templateName: 'payment_failed_grace',
      licenseId: lic?.id,
      jti: lic?.jti,
      eventId,
      eventType
    });
    return {
      ok: true,
      status: 200,
      event: eventType,
      licenseId: lic?.id,
      licenseStatus: 'halted',
      ...(options?.sendTransactionalEmail ? { emailSent: haltedEmailSent } : {})
    };
  }

  // 8. Subscription Cancelled
  if (eventType === 'subscription.cancelled') {
    const subEntity = ((payloadObj.subscription as Record<string, unknown>)?.entity ?? {}) as Record<
      string,
      unknown
    >;
    const subId = String(subEntity.id ?? '');
    const lic = await dbAdapter.getLicenseBySubscriptionId(subId);
    if (lic) {
      if (!canTransitionStatus(lic.status, 'cancelled', lic.last_event_at, eventCreatedAt)) {
        return {
          ok: true,
          status: 200,
          event: eventType,
          licenseId: lic.id,
          licenseStatus: lic.status,
          ignoredOutOfOrder: true
        };
      }
      await dbAdapter.updateLicense(lic.id, {
        status: 'cancelled',
        cancelled_at: new Date().toISOString(),
        last_event_at: eventCreatedAt
      });
      await dbAdapter.recordAudit?.({
        license_id: lic.id,
        jti: lic.jti,
        event_id: eventId,
        event_type: eventType,
        action: 'status_changed',
        previous_status: lic.status,
        new_status: 'cancelled'
      });
    }
    const cancelNotes =
      subEntity.notes && typeof subEntity.notes === 'object' && !Array.isArray(subEntity.notes)
        ? (subEntity.notes as Record<string, unknown>)
        : {};
    const cancelDirectEmail = normalizeBuyerEmail(subEntity.email ?? cancelNotes.email);
    const cancelRecipient = await resolveCustomerEmailBestEffort(
      cancelDirectEmail,
      lic?.id,
      options?.lookupCustomerEmail
    );
    const endedAtSec = Number(subEntity.ended_at);
    const accessUntilIso =
      lic?.expires_at ??
      (Number.isFinite(endedAtSec) && endedAtSec > 0
        ? new Date(endedAtSec * 1000).toISOString()
        : undefined);
    const cancelEmailSent = await deliverTransactionalEmailBestEffort({
      sendTransactionalEmail: options?.sendTransactionalEmail,
      dbAdapter,
      to: cancelRecipient,
      template: buildSubscriptionCancelledEmail({
        plan: lic?.plan ?? String(cancelNotes.plan ?? 'claimradar'),
        accessUntilIso,
        cancelledAt: eventCreatedAt
      }),
      templateName: 'subscription_cancelled',
      licenseId: lic?.id,
      jti: lic?.jti,
      eventId,
      eventType
    });
    return {
      ok: true,
      status: 200,
      event: eventType,
      licenseId: lic?.id,
      licenseStatus: 'cancelled',
      ...(options?.sendTransactionalEmail ? { emailSent: cancelEmailSent } : {})
    };
  }

  // 9. Payment Failed
  if (eventType === 'payment.failed') {
    const paymentEntity = ((payloadObj.payment as Record<string, unknown>)?.entity ?? {}) as Record<
      string,
      unknown
    >;
    const paymentId = String(paymentEntity.id ?? '');
    const notes = ((paymentEntity.notes ?? {}) as Record<string, string>) || {};
    const subId = notes.subscription_id;

    await dbAdapter.recordPayment({
      razorpay_payment_id: paymentId,
      amount: Number(paymentEntity.amount ?? 0),
      currency: String(paymentEntity.currency ?? 'INR'),
      status: 'failed',
      error_code: String(paymentEntity.error_code ?? 'PAYMENT_FAILED'),
      error_description: String(paymentEntity.error_description ?? 'Payment failed'),
      subscription_id: subId
    });

    let updatedLicenseId: string | undefined;
    let updatedLicenseRow: StoredLicenseRow | null = null;
    let finalStatus = 'payment_failed';
    if (subId) {
      const lic = await dbAdapter.getLicenseBySubscriptionId(subId);
      if (lic) {
        updatedLicenseId = lic.id;
        updatedLicenseRow = lic;
        if (!canTransitionStatus(lic.status, 'payment_failed', lic.last_event_at, eventCreatedAt)) {
          return {
            ok: true,
            status: 200,
            event: eventType,
            licenseId: lic.id,
            licenseStatus: lic.status,
            ignoredOutOfOrder: true
          };
        }
        await dbAdapter.updateLicense(lic.id, {
          status: 'payment_failed',
          last_event_at: eventCreatedAt
        });
        finalStatus = 'payment_failed';
        await dbAdapter.recordAudit?.({
          license_id: lic.id,
          jti: lic.jti,
          razorpay_payment_id: paymentId,
          event_id: eventId,
          event_type: eventType,
          action: 'payment_failed',
          previous_status: lic.status,
          new_status: 'payment_failed'
        });
      }
    }

    const failedDirectEmail = normalizeBuyerEmail(paymentEntity.email ?? notes.email);
    const failedRecipient = await resolveCustomerEmailBestEffort(
      failedDirectEmail,
      updatedLicenseId,
      options?.lookupCustomerEmail
    );
    const failedEmailSent = await deliverTransactionalEmailBestEffort({
      sendTransactionalEmail: options?.sendTransactionalEmail,
      dbAdapter,
      to: failedRecipient,
      template: buildPaymentFailedGraceEmail({
        plan: updatedLicenseRow?.plan ?? String(notes.plan ?? 'claimradar'),
        graceDays: SUBSCRIPTION_GRACE_PERIOD_DAYS,
        graceEndsAtIso: updatedLicenseRow?.expires_at ?? undefined,
        paymentId: paymentId || undefined,
        failureReason: paymentEntity.error_description
          ? String(paymentEntity.error_description)
          : undefined
      }),
      templateName: 'payment_failed_grace',
      licenseId: updatedLicenseId,
      jti: updatedLicenseRow?.jti,
      paymentId: paymentId || undefined,
      eventId,
      eventType
    });

    return {
      ok: true,
      status: 200,
      event: eventType,
      licenseId: updatedLicenseId,
      licenseStatus: finalStatus,
      ...(options?.sendTransactionalEmail ? { emailSent: failedEmailSent } : {})
    };
  }

  // 10. Refunds & Official Razorpay Dispute Lifecycle
  // Citation: https://razorpay.com/docs/webhooks/disputes
  if (eventType === 'refund.processed' || eventType === 'refund.created') {
    const refundEntity = ((payloadObj.refund as Record<string, unknown>)?.entity ?? {}) as Record<
      string,
      unknown
    >;
    const paymentEntity = ((payloadObj.payment as Record<string, unknown>)?.entity ?? {}) as Record<
      string,
      unknown
    >;
    const paymentId = String(refundEntity.payment_id || paymentEntity.id || '');
    const reason = 'Refund issued to customer';

    let lic: StoredLicenseRow | null = null;
    if (paymentId) {
      lic = await dbAdapter.getLicenseByPaymentId(paymentId);
      licenseMutated = true;
      await dbAdapter.revokeLicenseByPaymentId(paymentId, reason);
      if (lic) {
        await dbAdapter.updateLicense(lic.id, {
          status: 'revoked',
          revoked_at: new Date().toISOString(),
          revocation_reason: reason,
          last_event_at: Math.max(lic.last_event_at ?? 0, eventCreatedAt)
        });
      }
      if (lic?.jti && dbAdapter.recordRevocation) {
        await dbAdapter.recordRevocation({
          jti: lic.jti,
          license_id: lic.id,
          razorpay_payment_id: paymentId,
          reason,
          source_event: eventType
        });
      }
      await dbAdapter.recordAudit?.({
        license_id: lic?.id,
        jti: lic?.jti,
        razorpay_payment_id: paymentId,
        event_id: eventId,
        event_type: eventType,
        action: 'license_revoked',
        previous_status: lic?.status,
        new_status: 'revoked',
        details: { reason }
      });
    }

    const refundDirectEmail = normalizeBuyerEmail(
      paymentEntity.email ?? refundEntity.email
    );
    const refundRecipient = await resolveCustomerEmailBestEffort(
      refundDirectEmail,
      lic?.id,
      options?.lookupCustomerEmail
    );
    const refundAmountRaw = refundEntity.amount ?? paymentEntity.amount_refunded ?? paymentEntity.amount;
    const refundAmountPaise =
      typeof refundAmountRaw === 'number' && Number.isInteger(refundAmountRaw)
        ? refundAmountRaw
        : undefined;
    const refundId =
      typeof refundEntity.id === 'string' && refundEntity.id.trim()
        ? refundEntity.id.trim()
        : undefined;
    const refundEmailSent = await deliverTransactionalEmailBestEffort({
      sendTransactionalEmail: options?.sendTransactionalEmail,
      dbAdapter,
      to: refundRecipient,
      template: buildRefundProcessedEmail({
        plan: lic?.plan ?? 'claimradar',
        amountPaise: refundAmountPaise,
        paymentId: paymentId || undefined,
        refundId,
        processedAt: eventCreatedAt
      }),
      templateName: 'refund_processed',
      licenseId: lic?.id,
      jti: lic?.jti,
      paymentId: paymentId || undefined,
      eventId,
      eventType
    });

    return {
      ok: true,
      status: 200,
      event: eventType,
      licenseId: lic?.id,
      licenseStatus: 'revoked',
      revoked: true,
      ...(options?.sendTransactionalEmail ? { emailSent: refundEmailSent } : {})
    };
  }

  if (eventType === 'payment.dispute.created') {
    const disputeEntity = ((payloadObj.dispute as Record<string, unknown>)?.entity ?? {}) as Record<
      string,
      unknown
    >;
    const paymentEntity = ((payloadObj.payment as Record<string, unknown>)?.entity ?? {}) as Record<
      string,
      unknown
    >;
    const paymentId = String(disputeEntity.payment_id || paymentEntity.id || '');
    const reason = 'Payment dispute opened';
    const lic = paymentId ? await dbAdapter.getLicenseByPaymentId(paymentId) : null;

    await logAlert(dbAdapter, eventId, eventType, reason, {
      paymentId,
      disputeId: disputeEntity.id ? String(disputeEntity.id) : undefined,
      licenseId: lic?.id,
      jti: lic?.jti,
      severity: 'high'
    });

    if (lic) {
      licenseMutated = true;
      await dbAdapter.updateLicense(lic.id, {
        abuse_flagged: true,
        abuse_reason: reason,
        abuse_flagged_at: new Date().toISOString(),
        last_event_at: isProtectedTerminalStatus(lic.status)
          ? lic.last_event_at
          : Math.max(lic.last_event_at ?? 0, eventCreatedAt)
      });
      await dbAdapter.recordAudit?.({
        license_id: lic.id,
        jti: lic.jti,
        razorpay_payment_id: paymentId,
        event_id: eventId,
        event_type: eventType,
        action: 'dispute_opened_flagged',
        previous_status: lic.status,
        new_status: lic.status,
        details: { reason, severity: 'high' }
      });
    }

    const adminRecipient = normalizeBuyerEmail(options?.adminAlertEmail);
    const alertEmailSent = await deliverTransactionalEmailBestEffort({
      sendTransactionalEmail: options?.sendTransactionalEmail,
      dbAdapter,
      to: adminRecipient,
      template: buildInternalAdminAlertEmail({
        alertType: 'dispute_opened',
        severity: 'high',
        summary: `Payment dispute opened${paymentId ? ` for ${paymentId}` : ''}`,
        eventId,
        paymentId: paymentId || undefined,
        licenseId: lic?.id,
        details: {
          disputeId: disputeEntity.id ? String(disputeEntity.id) : undefined,
          jti: lic?.jti,
          licenseStatus: lic?.status
        },
        occurredAt: eventCreatedAt
      }),
      templateName: 'admin_alert_dispute_opened',
      licenseId: lic?.id,
      jti: lic?.jti,
      paymentId: paymentId || undefined,
      eventId,
      eventType
    });

    return {
      ok: true,
      status: 200,
      event: eventType,
      licenseId: lic?.id,
      licenseStatus: lic?.status,
      disputeStatus: 'created',
      abuseFlagged: true,
      revoked: false,
      ...(options?.sendTransactionalEmail && adminRecipient ? { emailSent: alertEmailSent } : {})
    };
  }

  if (eventType === 'payment.dispute.lost') {
    const disputeEntity = ((payloadObj.dispute as Record<string, unknown>)?.entity ?? {}) as Record<
      string,
      unknown
    >;
    const paymentEntity = ((payloadObj.payment as Record<string, unknown>)?.entity ?? {}) as Record<
      string,
      unknown
    >;
    const paymentId = String(disputeEntity.payment_id || paymentEntity.id || '');
    const reason = 'Payment dispute lost (chargeback)';

    let lic: StoredLicenseRow | null = null;
    if (paymentId) {
      lic = await dbAdapter.getLicenseByPaymentId(paymentId);
      licenseMutated = true;
      await dbAdapter.revokeLicenseByPaymentId(paymentId, reason);
      if (lic) {
        await dbAdapter.updateLicense(lic.id, {
          status: 'revoked',
          revoked_at: new Date().toISOString(),
          revocation_reason: reason,
          abuse_flagged: true,
          abuse_reason: reason,
          last_event_at: Math.max(lic.last_event_at ?? 0, eventCreatedAt)
        });
      }
      if (lic?.jti && dbAdapter.recordRevocation) {
        await dbAdapter.recordRevocation({
          jti: lic.jti,
          license_id: lic.id,
          razorpay_payment_id: paymentId,
          reason,
          source_event: eventType
        });
      }
      await dbAdapter.recordAudit?.({
        license_id: lic?.id,
        jti: lic?.jti,
        razorpay_payment_id: paymentId,
        event_id: eventId,
        event_type: eventType,
        action: 'license_revoked',
        previous_status: lic?.status,
        new_status: 'revoked',
        details: { reason }
      });
    }

    const lostDirectEmail = normalizeBuyerEmail(paymentEntity.email);
    const lostRecipient = await resolveCustomerEmailBestEffort(
      lostDirectEmail,
      lic?.id,
      options?.lookupCustomerEmail
    );
    const lostEmailSent = await deliverTransactionalEmailBestEffort({
      sendTransactionalEmail: options?.sendTransactionalEmail,
      dbAdapter,
      to: lostRecipient,
      template: buildLicenseRevokedEmail({
        plan: lic?.plan ?? 'claimradar',
        jti: lic?.jti,
        paymentId: paymentId || undefined,
        reason,
        revokedAt: eventCreatedAt
      }),
      templateName: 'license_revoked',
      licenseId: lic?.id,
      jti: lic?.jti,
      paymentId: paymentId || undefined,
      eventId,
      eventType
    });

    return {
      ok: true,
      status: 200,
      event: eventType,
      licenseId: lic?.id,
      licenseStatus: 'revoked',
      disputeStatus: 'lost',
      revoked: true,
      ...(options?.sendTransactionalEmail ? { emailSent: lostEmailSent } : {})
    };
  }

  if (eventType === 'payment.dispute.won') {
    const disputeEntity = ((payloadObj.dispute as Record<string, unknown>)?.entity ?? {}) as Record<
      string,
      unknown
    >;
    const paymentEntity = ((payloadObj.payment as Record<string, unknown>)?.entity ?? {}) as Record<
      string,
      unknown
    >;
    const paymentId = String(disputeEntity.payment_id || paymentEntity.id || '');
    const lic = paymentId ? await dbAdapter.getLicenseByPaymentId(paymentId) : null;

    let preservedAbuseFlag = false;
    if (lic) {
      const terminal = isProtectedTerminalStatus(lic.status);
      preservedAbuseFlag = terminal ? Boolean(lic.abuse_flagged) : false;
      // Clear dispute hold/flag while NEVER reviving a refunded or manually revoked license
      if (!terminal) {
        licenseMutated = true;
        await dbAdapter.updateLicense(lic.id, {
          abuse_flagged: false,
          abuse_reason: null,
          abuse_flagged_at: null,
          last_event_at: Math.max(lic.last_event_at ?? 0, eventCreatedAt)
        });
      }
      await dbAdapter.recordAudit?.({
        license_id: lic.id,
        jti: lic.jti,
        razorpay_payment_id: paymentId || undefined,
        event_id: eventId,
        event_type: eventType,
        action: 'dispute_won_cleared',
        previous_status: lic.status,
        new_status: lic.status,
        details: { preservedTerminalStatus: terminal }
      });
    } else {
      await dbAdapter.recordAudit?.({
        razorpay_payment_id: paymentId || undefined,
        event_id: eventId,
        event_type: eventType,
        action: 'dispute_won_cleared',
        details: { licenseFound: false }
      });
    }

    return {
      ok: true,
      status: 200,
      event: eventType,
      licenseId: lic?.id,
      licenseStatus: lic?.status,
      disputeStatus: 'won',
      abuseFlagged: preservedAbuseFlag,
      revoked: false
    };
  }

  if (eventType === 'payment.dispute.closed') {
    const disputeEntity = ((payloadObj.dispute as Record<string, unknown>)?.entity ?? {}) as Record<
      string,
      unknown
    >;
    const paymentEntity = ((payloadObj.payment as Record<string, unknown>)?.entity ?? {}) as Record<
      string,
      unknown
    >;
    const paymentId = String(disputeEntity.payment_id || paymentEntity.id || '');
    const lic = paymentId ? await dbAdapter.getLicenseByPaymentId(paymentId) : null;

    await dbAdapter.recordAudit?.({
      license_id: lic?.id,
      jti: lic?.jti,
      razorpay_payment_id: paymentId || undefined,
      event_id: eventId,
      event_type: eventType,
      action: 'dispute_closed',
      previous_status: lic?.status,
      new_status: lic?.status,
      details: {
        disputeId: disputeEntity.id ? String(disputeEntity.id) : undefined
      }
    });

    return {
      ok: true,
      status: 200,
      event: eventType,
      licenseId: lic?.id,
      licenseStatus: lic?.status,
      disputeStatus: 'closed'
    };
  }

  // 11. One-off payment captured (supports standard Razorpay Payment Links with no notes.plan/fingerprint)
  if (eventType === 'payment.captured') {
    const payment = ((payloadObj.payment as Record<string, unknown>)?.entity ?? {}) as Record<
      string,
      unknown
    >;
    const paymentId = String(payment.id ?? '').trim();
    const rawNotesObj = payment.notes;
    const notes =
      rawNotesObj && typeof rawNotesObj === 'object' && !Array.isArray(rawNotesObj)
        ? (rawNotesObj as Record<string, string>)
        : {};
    const rawNotePlan = String(notes.plan ?? '').trim().toLowerCase();
    const rawFingerprint = String(notes.fingerprint ?? '').trim();
    const fingerprint = rawFingerprint || undefined;
    const licenseeName = notes.licensee_name ?? notes.name ?? undefined;
    const deviceLabel = notes.device_label ?? undefined;
    const buyerEmail = normalizeBuyerEmail(payment.email ?? notes.email);
    const buyerPhone = normalizeBuyerPhone(payment.contact ?? notes.phone ?? notes.contact);

    if (!paymentId) {
      await logAlert(dbAdapter, eventId, eventType, 'missing payment id in payload', {
        paymentId,
        plan: rawNotePlan
      });
      return {
        ok: false,
        status: 422,
        error: 'missing payment id in payload',
        event: eventType
      };
    }

    // Resolve plan & validate exact canonical integer-paise amount / INR currency
    let plan: string;
    let interval: 'monthly' | 'annual';
    let amountPaise: number;
    if (rawNotePlan) {
      if (!VALID_PLANS.has(rawNotePlan)) {
        await logAlert(dbAdapter, eventId, eventType, `Unknown plan in notes: ${rawNotePlan}`, {
          paymentId,
          plan: rawNotePlan
        });
        return {
          ok: false,
          status: 422,
          error: 'unknown plan',
          alert: `Unknown plan in notes: ${rawNotePlan}`,
          event: eventType
        };
      }
      const priceCheck = validatePlanPayment(
        rawNotePlan,
        payment.amount,
        payment.currency,
        notes.interval ?? notes.billing_interval
      );
      if (!priceCheck.ok) {
        await logAlert(dbAdapter, eventId, eventType, priceCheck.reason, {
          paymentId,
          plan: rawNotePlan,
          amount: payment.amount,
          currency: payment.currency
        });
        return {
          ok: false,
          status: 422,
          error: 'payment validation failed',
          alert: priceCheck.reason,
          event: eventType
        };
      }
      plan = rawNotePlan;
      interval = priceCheck.interval;
      amountPaise = priceCheck.amountPaise;
    } else {
      const inferred = inferPlanFromAmount(payment.amount, payment.currency);
      if (!inferred.ok) {
        await logAlert(dbAdapter, eventId, eventType, inferred.reason, {
          paymentId,
          amount: payment.amount,
          currency: payment.currency
        });
        return {
          ok: false,
          status: 422,
          error: 'payment validation failed',
          alert: inferred.reason,
          event: eventType
        };
      }
      plan = inferred.plan;
      interval = inferred.interval;
      amountPaise = inferred.amountPaise;
    }

    const parsedSeats = notes.seats !== undefined ? parseInt(String(notes.seats), 10) : NaN;
    const seats = Number.isFinite(parsedSeats) && parsedSeats >= 1
      ? Math.min(25, parsedSeats)
      : defaultSeatsForPlan(plan);

    // Out-of-order protection: NEVER reactivate a refunded or revoked payment
    const existingByPayment = await dbAdapter.getLicenseByPaymentId(paymentId);
    if (existingByPayment) {
      if (
        !canTransitionStatus(
          existingByPayment.status,
          'active',
          existingByPayment.last_event_at,
          eventCreatedAt
        )
      ) {
        await dbAdapter.recordAudit?.({
          license_id: existingByPayment.id,
          jti: existingByPayment.jti,
          razorpay_payment_id: paymentId,
          event_id: eventId,
          event_type: eventType,
          action: 'out_of_order_ignored',
          previous_status: existingByPayment.status,
          new_status: existingByPayment.status,
          details: { attemptedStatus: 'active', eventCreatedAt }
        });
        return {
          ok: true,
          status: 200,
          event: eventType,
          licenseId: existingByPayment.id,
          licenseStatus: existingByPayment.status,
          ignoredOutOfOrder: true
        };
      }
      // Duplicate active payment ID replay guard — never issue a second license for one payment
      await logAlert(
        dbAdapter,
        eventId,
        eventType,
        `Duplicate razorpay_payment_id rejected: ${paymentId}`,
        { paymentId, existingLicenseId: existingByPayment.id }
      );
      return {
        ok: false,
        status: 409,
        error: 'duplicate payment',
        alert: `Duplicate razorpay_payment_id rejected: ${paymentId}`,
        event: eventType
      };
    }

    // Fake payment / duplicate UPI UTR guard
    const acquirerData =
      payment.acquirer_data && typeof payment.acquirer_data === 'object' && !Array.isArray(payment.acquirer_data)
        ? (payment.acquirer_data as Record<string, unknown>)
        : {};
    const rawUtr =
      acquirerData.rrn ?? acquirerData.upi_transaction_id ?? notes.utr_reference ?? notes.utr;
    const utrStr =
      typeof rawUtr === 'string'
        ? rawUtr.trim()
        : typeof rawUtr === 'number' && Number.isFinite(rawUtr)
          ? String(rawUtr)
          : '';
    const utrReference = utrStr.length > 0 ? utrStr.toUpperCase() : null;
    if (utrReference && dbAdapter.isUtrProcessed) {
      const utrExists = await dbAdapter.isUtrProcessed(utrReference);
      if (utrExists) {
        await logAlert(
          dbAdapter,
          eventId,
          eventType,
          `Duplicate UTR reference rejected: ${utrReference}`,
          { paymentId, utrReference }
        );
        return {
          ok: false,
          status: 409,
          error: 'duplicate utr',
          alert: `Duplicate UTR reference rejected: ${utrReference}`,
          event: eventType
        };
      }
    }

    let linkedCustomerId: string | null = null;
    let linkedOwnerId: string | null = null;
    if (buyerEmail && dbAdapter.upsertCustomer) {
      const customer = await dbAdapter.upsertCustomer({
        email: buyerEmail,
        phone: buyerPhone,
        business_name: licenseeName ?? null
      });
      linkedCustomerId = customer?.id ?? null;
      linkedOwnerId = customer?.auth_user_id ?? null;
    }

    let deviceId: string | null = null;
    if (fingerprint && dbAdapter.upsertDevice) {
      const dev = await dbAdapter.upsertDevice(fingerprint, deviceLabel);
      deviceId = dev?.id ?? null;
    }

    const nowMs = Date.now();
    const durationDays = interval === 'monthly' ? 30 : LICENSE_DAYS;
    const { expiresAt, exp } = calculateLicenseExpiry(nowMs, durationDays);
    const jti = randomJti('cp');

    licenseMutated = true;
    let lic: { id: string; jti?: string; status?: string };
    try {
      lic = await dbAdapter.upsertLicense({
        customer_id: linkedCustomerId,
        owner: linkedOwnerId,
        plan,
        billing_cycle: interval,
        seats,
        max_seats: seats,
        status: 'active',
        fingerprint_sha: fingerprint ?? null,
        device_id: deviceId,
        expires_at: expiresAt,
        razorpay_payment_id: paymentId,
        jti,
        last_event_at: eventCreatedAt
      });
    } catch (upsertErr) {
      const msg = upsertErr instanceof Error ? upsertErr.message : String(upsertErr);
      const code = (upsertErr as { code?: string })?.code;
      if (code === '23505' || msg.includes('duplicate key')) {
        await logAlert(
          dbAdapter,
          eventId,
          eventType,
          `Duplicate razorpay_payment_id rejected: ${paymentId}`,
          { paymentId }
        );
        return {
          ok: false,
          status: 409,
          error: 'duplicate payment',
          alert: `Duplicate razorpay_payment_id rejected: ${paymentId}`,
          event: eventType
        };
      }
      throw upsertErr;
    }

    await dbAdapter.recordPayment({
      razorpay_payment_id: paymentId,
      razorpay_order_id: payment.order_id ? String(payment.order_id) : null,
      amount: amountPaise,
      currency: 'INR',
      status: String(payment.status ?? 'captured'),
      plan,
      license_id: lic.id,
      utr_reference: utrReference,
      notes
    });

    let token: string | undefined;
    if (options?.signingKey) {
      token = await buildAndSignLicenseJwt(
        {
          licenseId: lic.id,
          customerId: linkedCustomerId ?? lic.id,
          plan,
          seats,
          maxDevices: seats,
          fingerprint,
          licenseeName,
          iat: Math.floor(nowMs / 1000),
          exp,
          jti,
          iss: LICENSE_ISSUER
        },
        options.signingKey,
        { kid }
      );
      await dbAdapter.updateLicense(lic.id, { token });
    }

    await dbAdapter.recordAudit?.({
      license_id: lic.id,
      jti,
      razorpay_payment_id: paymentId,
      event_id: eventId,
      event_type: eventType,
      action: 'license_issued',
      new_status: 'active',
      details: {
        plan,
        seats,
        interval,
        amountPaise,
        inferredFromAmount: !rawNotePlan,
        unbound: !fingerprint,
        customerId: linkedCustomerId
      }
    });

    const emailSent = await deliverLicenseEmailBestEffort({
      sendLicenseEmail: options?.sendLicenseEmail,
      dbAdapter,
      to: buyerEmail,
      plan,
      seats,
      expiresAtIso: expiresAt,
      jti,
      token,
      licenseId: lic.id,
      paymentId,
      amountPaise,
      interval,
      purchasedAt: nowMs,
      eventId,
      eventType
    });

    return {
      ok: true,
      status: 200,
      event: eventType,
      token,
      licenseId: lic.id,
      licenseStatus: 'active',
      expiresAt,
      emailSent
    };
  }

  return { ok: true, status: 200, event: eventType };
  } catch (err) {
    if (!licenseMutated && dbAdapter.releaseEvent) {
      await dbAdapter.releaseEvent(eventId).catch(() => undefined);
    }
    throw err;
  }
}

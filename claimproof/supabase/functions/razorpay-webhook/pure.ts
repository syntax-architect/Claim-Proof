// ═══════════════════════════════════════════════════════════════════════
// SABOOT.in — Pure licensing & webhook utilities (hardened)
// Extracted pure functions for Razorpay webhook signature verification,
// canonical server-side integer-paise price validation (Rule 8), out-of-order
// state precedence, revocation + immutable audit logging, and ES256 JWTs.
//
// Compatible with both Deno (Supabase Edge Functions) and Node.js / Vitest.
// ═══════════════════════════════════════════════════════════════════════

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
  if (nextRank > currentRank) return true;
  if (
    incomingEventAt !== undefined &&
    incomingEventAt !== null &&
    currentLastEventAt !== undefined &&
    currentLastEventAt !== null &&
    incomingEventAt < currentLastEventAt
  ) {
    return false;
  }
  return nextRank >= currentRank;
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
  fingerprint: string;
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
    fp: params.fingerprint,
    iat: params.iat,
    exp: params.exp,
    jti: params.jti
  };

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
  fingerprint_sha?: string;
  jti?: string;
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
  ): Promise<void>;
  flagEventAlert?(eventId: string, alertReason: string): Promise<void>;
  getManualSalesCount?(): Promise<number>;
  upsertDevice?(fingerprint: string, label?: string): Promise<{ id: string } | null>;
  upsertLicense(license: {
    id?: string;
    plan: string;
    seats: number;
    status: string;
    fingerprint_sha?: string;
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

  // 3. Idempotency check (fast 200 OK on duplicates)
  const alreadyProcessed = await dbAdapter.isEventProcessed(eventId);
  if (alreadyProcessed) {
    return { ok: true, status: 200, deduped: true, event: eventType };
  }
  await dbAdapter.recordEvent(eventId, eventType, event, { eventCreatedAt });

  const isSubscriptionEvent = eventType.startsWith('subscription.');

  // 4. Milestone check: recurring subscriptions require >= 20 manual sales
  if (isSubscriptionEvent) {
    let salesCount = options?.manualSalesCount;
    if (salesCount === undefined && dbAdapter.getManualSalesCount) {
      salesCount = await dbAdapter.getManualSalesCount();
    }
    if (salesCount !== undefined && salesCount < MIN_MANUAL_SALES_FOR_SUBSCRIPTIONS) {
      return {
        ok: false,
        status: 403,
        error: `Subscriptions milestone not reached (requires at least ${MIN_MANUAL_SALES_FOR_SUBSCRIPTIONS} manual sales; current: ${salesCount})`,
        milestoneBlocked: true,
        event: eventType
      };
    }
  }

  const kid = options?.kid ?? 'cp-dev-1';

  // 5. Subscription Activated
  if (eventType === 'subscription.activated') {
    const subEntity = ((payloadObj.subscription as Record<string, unknown>)?.entity ?? {}) as Record<
      string,
      unknown
    >;
    const subId = String(subEntity.id ?? '');
    const currentEnd =
      Number(subEntity.current_end) || Math.floor(Date.now() / 1000) + 30 * 24 * 3600;
    const notes = ((subEntity.notes ?? {}) as Record<string, string>) || {};
    const plan = String(notes.plan || 'claimradar');
    const fingerprint = String(notes.fingerprint || 'fp_subscription_default');
    const seats = Number(notes.seats) || (plan === 'warehouse' ? 3 : 1);
    const customerId = String(subEntity.customer_id || notes.customerId || subId);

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

    const lic = await dbAdapter.upsertLicense({
      subscription_id: subId,
      plan,
      seats,
      status: 'active',
      fingerprint_sha: fingerprint,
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
          fingerprint,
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
      details: { plan, subscriptionId: subId }
    });

    return {
      ok: true,
      status: 200,
      event: eventType,
      licenseId: lic.id,
      licenseStatus: 'active',
      expiresAt: expiresAtIso,
      renewsAt: renewsAtIso,
      token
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
    if (!lic) {
      const seats = Number(notes.seats) || (plan === 'warehouse' ? 3 : 1);
      const inserted = await dbAdapter.upsertLicense({
        subscription_id: subId,
        plan,
        seats,
        status: 'active',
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
        expires_at: expiresAtIso,
        renews_at: renewsAtIso,
        razorpay_payment_id: paymentId,
        last_event_at: eventCreatedAt
      });
    }

    let token: string | undefined;
    if (options?.signingKey) {
      const customerId = String(subEntity.customer_id || lic.id);
      token = await buildAndSignLicenseJwt(
        {
          licenseId: lic.id,
          customerId,
          subscriptionId: subId,
          subscriptionStatus: 'active',
          plan: lic.plan,
          seats: lic.seats,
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

    return {
      ok: true,
      status: 200,
      event: eventType,
      licenseId: lic.id,
      licenseStatus: 'active',
      expiresAt: expiresAtIso,
      renewsAt: renewsAtIso,
      token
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
    return {
      ok: true,
      status: 200,
      event: eventType,
      licenseId: lic?.id,
      licenseStatus: 'halted'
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
    return {
      ok: true,
      status: 200,
      event: eventType,
      licenseId: lic?.id,
      licenseStatus: 'cancelled'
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
    let finalStatus = 'payment_failed';
    if (subId) {
      const lic = await dbAdapter.getLicenseBySubscriptionId(subId);
      if (lic) {
        updatedLicenseId = lic.id;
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

    return {
      ok: true,
      status: 200,
      event: eventType,
      licenseId: updatedLicenseId,
      licenseStatus: finalStatus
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
      await dbAdapter.revokeLicenseByPaymentId(paymentId, reason);
      if (lic) {
        await dbAdapter.updateLicense(lic.id, {
          status: 'revoked',
          revoked_at: new Date().toISOString(),
          revocation_reason: reason,
          last_event_at: eventCreatedAt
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

    return {
      ok: true,
      status: 200,
      event: eventType,
      licenseId: lic?.id,
      licenseStatus: 'revoked',
      revoked: true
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
      await dbAdapter.updateLicense(lic.id, {
        abuse_flagged: true,
        abuse_reason: reason,
        abuse_flagged_at: new Date().toISOString(),
        last_event_at: isProtectedTerminalStatus(lic.status) ? lic.last_event_at : eventCreatedAt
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

    return {
      ok: true,
      status: 200,
      event: eventType,
      licenseId: lic?.id,
      licenseStatus: lic?.status,
      disputeStatus: 'created',
      abuseFlagged: true,
      revoked: false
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
      await dbAdapter.revokeLicenseByPaymentId(paymentId, reason);
      if (lic) {
        await dbAdapter.updateLicense(lic.id, {
          status: 'revoked',
          revoked_at: new Date().toISOString(),
          revocation_reason: reason,
          abuse_flagged: true,
          abuse_reason: reason,
          last_event_at: eventCreatedAt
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

    return {
      ok: true,
      status: 200,
      event: eventType,
      licenseId: lic?.id,
      licenseStatus: 'revoked',
      disputeStatus: 'lost',
      revoked: true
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

    if (lic) {
      const terminal = isProtectedTerminalStatus(lic.status);
      // Clear dispute hold/flag while NEVER reviving a refunded or manually revoked license
      if (!terminal) {
        await dbAdapter.updateLicense(lic.id, {
          abuse_flagged: false,
          abuse_reason: null,
          abuse_flagged_at: null,
          last_event_at: eventCreatedAt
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
      abuseFlagged: false,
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

  // 11. One-off payment captured (strict price/currency + out-of-order checks)
  if (eventType === 'payment.captured') {
    const payment = ((payloadObj.payment as Record<string, unknown>)?.entity ?? {}) as Record<
      string,
      unknown
    >;
    const paymentId = String(payment.id ?? '');
    const notes = ((payment.notes ?? {}) as Record<string, string>) || {};
    const plan = String(notes.plan ?? '');
    const fingerprint = String(notes.fingerprint ?? '');
    const seats = Math.max(1, Math.min(25, parseInt(String(notes.seats ?? '1'), 10) || 1));
    const licenseeName = notes.licensee_name ?? notes.name ?? undefined;
    const deviceLabel = notes.device_label ?? undefined;

    if (!VALID_PLANS.has(plan) || !fingerprint || !paymentId) {
      await logAlert(dbAdapter, eventId, eventType, 'missing plan/fingerprint/payment id in notes', {
        paymentId,
        plan
      });
      return {
        ok: false,
        status: 422,
        error: 'missing plan/fingerprint/payment id in notes',
        event: eventType
      };
    }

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
    const acquirerData = ((payment.acquirer_data ?? {}) as Record<string, unknown>) || {};
    const rawUtr =
      acquirerData.rrn ?? acquirerData.upi_transaction_id ?? notes.utr_reference ?? notes.utr;
    const utrReference =
      typeof rawUtr === 'string' && rawUtr.trim().length > 0 ? rawUtr.trim().toUpperCase() : null;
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

    // Server-side INR + canonical integer-paise amount check
    const priceCheck = validatePlanPayment(
      plan,
      payment.amount,
      payment.currency,
      notes.interval ?? notes.billing_interval
    );
    if (!priceCheck.ok) {
      await logAlert(dbAdapter, eventId, eventType, priceCheck.reason, {
        paymentId,
        plan,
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

    if (dbAdapter.upsertDevice) {
      await dbAdapter.upsertDevice(fingerprint, deviceLabel);
    }

    const nowMs = Date.now();
    const durationDays = priceCheck.interval === 'monthly' ? 30 : LICENSE_DAYS;
    const { expiresAt, exp } = calculateLicenseExpiry(nowMs, durationDays);
    const jti = randomJti('cp');

    const lic = await dbAdapter.upsertLicense({
      plan,
      seats,
      status: 'active',
      fingerprint_sha: fingerprint,
      expires_at: expiresAt,
      razorpay_payment_id: paymentId,
      jti,
      last_event_at: eventCreatedAt
    });

    await dbAdapter.recordPayment({
      razorpay_payment_id: paymentId,
      razorpay_order_id: payment.order_id ? String(payment.order_id) : null,
      amount: priceCheck.amountPaise,
      currency: 'INR',
      status: String(payment.status ?? 'captured'),
      plan,
      license_id: lic.id,
      utr_reference: utrReference,
      notes: (payment.notes as Record<string, unknown>) ?? {}
    });

    let token: string | undefined;
    if (options?.signingKey) {
      token = await buildAndSignLicenseJwt(
        {
          licenseId: lic.id,
          customerId: lic.id,
          plan,
          seats,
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
      details: { plan, interval: priceCheck.interval, amountPaise: priceCheck.amountPaise }
    });

    return {
      ok: true,
      status: 200,
      event: eventType,
      token,
      licenseId: lic.id,
      licenseStatus: 'active'
    };
  }

  return { ok: true, status: 200, event: eventType };
}

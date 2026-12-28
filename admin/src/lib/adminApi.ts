import { ADMIN_ENV } from '../config/env';
import { formatIST } from './format';
import type {
  AdminAccount,
  AdminOverviewResponse,
  AuditLogEntry,
  CreateCustomerRequest,
  DeviceSeat,
  IssueLicenseRequest,
  IssueLicenseResponse,
  LicenseRecord,
  LicenseStatus,
  PlanTier,
  SystemControlsState,
  SystemFlagKey,
  SystemFlagsResponse,
  WebhookEventRow
} from '../types';

export const TIER_MONTHLY_PAISE: Record<PlanTier, number> = {
  starter: 20_800,
  claimradar: 37_500,
  warehouse: 75_000
};

/** Exact full monthly pass prices in integer paise (matches plans.ts & admin-api/pure.ts). */
export const TIER_FULL_MONTHLY_PAISE: Record<PlanTier, number> = {
  starter: 34_900,
  claimradar: 59_900,
  warehouse: 119_900
};

/** Exact annual-divided-by-12 rounded MRR equivalent in integer paise (matches admin-api/pure.ts). */
export const TIER_ANNUAL_MRR_PAISE: Record<PlanTier, number> = {
  starter: Math.round(249_900 / 12),
  claimradar: Math.round(449_900 / 12),
  warehouse: Math.round(899_900 / 12)
};

export function getPlanMonthlyMrrPaise(
  plan: PlanTier,
  billingCycle: 'monthly' | 'annual' | 'custom' = 'annual'
): number {
  return billingCycle === 'monthly'
    ? TIER_FULL_MONTHLY_PAISE[plan]
    : TIER_ANNUAL_MRR_PAISE[plan];
}

export const TIER_LABELS: Record<PlanTier, string> = {
  starter: 'Starter Station',
  claimradar: 'ClaimRadar Pro',
  warehouse: 'Warehouse 3-Table'
};

export function buildWhatsAppTemplate(
  account: AdminAccount,
  plan: PlanTier,
  seats: number,
  expiresAt: number,
  token: string
): string {
  return [
    `Namaste ${account.ownerName},`,
    `Your SABOOT ${TIER_LABELS[plan]} license (${seats} seat${seats > 1 ? 's' : ''}) is ready.`,
    `Valid until: ${formatIST(expiresAt)}`,
    '',
    'How to activate:',
    '1. Open SABOOT app -> Pricing & License',
    '2. Paste the key below and click Activate License:',
    token
  ].join('\n');
}

const now = Date.now();
const day = 86_400_000;

export const INITIAL_PREVIEW_ACCOUNTS: AdminAccount[] = [
  {
    id: 'acc_01',
    businessName: 'Surat Looms Pvt Ltd',
    ownerName: 'Harshil Patel',
    email: 'dispatch@suratlooms.example',
    phone: '+91 98250 00001',
    plan: 'warehouse',
    status: 'active',
    mrrPaise: TIER_MONTHLY_PAISE.warehouse,
    seatsUsed: 2,
    seatsTotal: 3,
    activeJti: 'jti_sl_9001',
    expiresAt: now + 5 * day,
    devices: [
      {
        id: 'dev_1',
        fingerprintSha: '8fa3c1d2e4b5...90ab',
        label: 'Packing Table 1 (Win11)',
        platform: 'Chrome / Win32',
        lastSeenAt: now - 3_600_000,
        createdAt: now - 90 * day
      },
      {
        id: 'dev_2',
        fingerprintSha: '44bc22ae10f1...31cc',
        label: 'Returns Desk (Win10)',
        platform: 'Edge / Win32',
        lastSeenAt: now - 7_200_000,
        createdAt: now - 60 * day
      }
    ],
    licenseHistory: [
      {
        id: 'lic_1',
        jti: 'jti_sl_9001',
        plan: 'warehouse',
        seats: 3,
        status: 'active',
        issuedAt: now - 360 * day,
        expiresAt: now + 5 * day,
        razorpayPaymentId: 'pay_MOCK_9001',
        tokenPreview: 'eyJhbGciOiJFUzI1NiIs...DEMO'
      }
    ]
  },
  {
    id: 'acc_02',
    businessName: 'Jaipur Block Prints',
    ownerName: 'Ananya Sharma',
    email: 'ops@jaipurprints.example',
    phone: '+91 98290 00002',
    plan: 'claimradar',
    status: 'active',
    mrrPaise: TIER_MONTHLY_PAISE.claimradar,
    seatsUsed: 1,
    seatsTotal: 1,
    activeJti: 'jti_jb_4022',
    expiresAt: now + 4 * day,
    devices: [
      {
        id: 'dev_3',
        fingerprintSha: '99da10bc4412...71ef',
        label: 'Main Dispatch PC',
        platform: 'Chrome / Win32',
        lastSeenAt: now - 1_800_000,
        createdAt: now - 120 * day
      }
    ],
    licenseHistory: [
      {
        id: 'lic_2',
        jti: 'jti_jb_4022',
        plan: 'claimradar',
        seats: 1,
        status: 'active',
        issuedAt: now - 26 * day,
        expiresAt: now + 4 * day,
        razorpayPaymentId: 'pay_MOCK_4022',
        tokenPreview: 'eyJhbGciOiJFUzI1NiIs...DEMO'
      }
    ]
  },
  {
    id: 'acc_03',
    businessName: 'Tiruppur Knit Co.',
    ownerName: 'Karthik Rajan',
    email: 'billing@tiruppurknit.example',
    phone: '+91 98422 00003',
    plan: 'starter',
    status: 'active',
    mrrPaise: TIER_MONTHLY_PAISE.starter,
    seatsUsed: 1,
    seatsTotal: 1,
    activeJti: 'jti_tk_1108',
    expiresAt: now + 180 * day,
    devices: [
      {
        id: 'dev_4',
        fingerprintSha: '12ef77cc98a1...44bd',
        label: 'Unit B Station',
        platform: 'Chrome / Win32',
        lastSeenAt: now - 14_400_000,
        createdAt: now - 185 * day
      }
    ],
    licenseHistory: [
      {
        id: 'lic_3',
        jti: 'jti_tk_1108',
        plan: 'starter',
        seats: 1,
        status: 'active',
        issuedAt: now - 185 * day,
        expiresAt: now + 180 * day,
        razorpayPaymentId: 'pay_MOCK_1108',
        tokenPreview: 'eyJhbGciOiJFUzI1NiIs...DEMO'
      }
    ]
  }
];

export const INITIAL_PREVIEW_WEBHOOKS: WebhookEventRow[] = [
  {
    eventId: 'evt_MOCK_101',
    eventType: 'payment.captured',
    razorpayPaymentId: 'pay_MOCK_9001',
    accountEmail: 'dispatch@suratlooms.example',
    plan: 'warehouse',
    amountPaise: 899_900,
    hmacVerified: true,
    duplicateHit: false,
    refundRevoked: false,
    status: 'processed',
    processedAt: now - 2 * 3_600_000
  },
  {
    eventId: 'evt_MOCK_102',
    eventType: 'payment.captured',
    razorpayPaymentId: 'pay_MOCK_9001',
    accountEmail: 'dispatch@suratlooms.example',
    plan: 'warehouse',
    amountPaise: 899_900,
    hmacVerified: true,
    duplicateHit: true,
    refundRevoked: false,
    status: 'duplicate',
    processedAt: now - 2 * 3_600_000 + 30_000
  },
  {
    eventId: 'evt_MOCK_103',
    eventType: 'subscription.halted',
    razorpayPaymentId: 'pay_MOCK_4099',
    accountEmail: 'ops@jaipurprints.example',
    plan: 'claimradar',
    amountPaise: 449_900,
    hmacVerified: true,
    duplicateHit: false,
    refundRevoked: false,
    status: 'needs_reconcile',
    processedAt: now - 8 * 3_600_000
  },
  {
    eventId: 'evt_MOCK_104',
    eventType: 'refund.processed',
    razorpayPaymentId: 'pay_MOCK_3301',
    accountEmail: 'returns@legacyshop.example',
    plan: 'starter',
    amountPaise: 249_900,
    hmacVerified: true,
    duplicateHit: false,
    refundRevoked: true,
    status: 'processed',
    processedAt: now - 24 * 3_600_000
  }
];

export const INITIAL_PREVIEW_AUDIT: AuditLogEntry[] = [
  {
    id: 'aud_01',
    actorEmail: 'founder@saboot.in',
    action: 'license.issued',
    target: 'dispatch@suratlooms.example (jti_sl_9001)',
    before: null,
    after: { plan: 'warehouse', seats: 3, status: 'active' },
    reason: 'Annual bank/UPI settlement verified',
    createdAt: now - 24 * 3_600_000
  },
  {
    id: 'aud_02',
    actorEmail: 'founder@saboot.in',
    action: 'device.unbound',
    target: 'ops@jaipurprints.example (dev_old_09)',
    before: { deviceLabel: 'Old Laptop', bound: true },
    after: { bound: false },
    reason: 'Customer upgraded packing PC',
    createdAt: now - 6 * 3_600_000
  }
];

export const EMPTY_SYSTEM_STATE: SystemControlsState = {
  activeJwtKid: '—',
  manualSalesCount: 0,
  manualSalesMilestone: 20,
  razorpaySubscriptionsUnlocked: false,
  webhookSuccessRatePct: 100,
  revenueTrend30d: [],
  notices: {
    maintenanceBanner: false,
    pauseSelfServeCheckout: false,
    enforceStrictSeatBinding: true
  }
};

export const INITIAL_PREVIEW_SYSTEM: SystemControlsState = {
  activeJwtKid: 'cp-dev-1',
  manualSalesCount: 12,
  manualSalesMilestone: 20,
  razorpaySubscriptionsUnlocked: false,
  webhookSuccessRatePct: 98.4,
  revenueTrend30d: [],
  notices: {
    maintenanceBanner: false,
    pauseSelfServeCheckout: false,
    enforceStrictSeatBinding: true
  }
};

export class AdminApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'AdminApiError';
    this.status = status;
    this.code = code;
  }
}

export const DEFAULT_REQUEST_TIMEOUT_MS = 15_000;

export async function adminFetch<T>(
  path: string,
  options: RequestInit & {
    accessToken?: string;
    baseUrl?: string;
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
  } = {}
): Promise<T> {
  const baseUrl = (options.baseUrl ?? ADMIN_ENV.adminApiUrl).replace(/\/+$/, '');
  if (!baseUrl) {
    throw new AdminApiError('VITE_ADMIN_API_URL is not configured.', 500, 'NOT_CONFIGURED');
  }
  const fetchFn = options.fetchImpl ?? globalThis.fetch;
  const headers = new Headers(options.headers);
  if (options.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }
  if (options.accessToken) {
    headers.set('Authorization', `Bearer ${options.accessToken}`);
  }
  const timeoutMs = options.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  const controller = new AbortController();
  const callerSignal = options.signal;
  let timedOut = false;
  const onCallerAbort = () => controller.abort();
  if (callerSignal) {
    if (callerSignal.aborted) {
      controller.abort();
    } else {
      callerSignal.addEventListener('abort', onCallerAbort, { once: true });
    }
  }
  const timer = globalThis.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  let res: Response;
  try {
    res = await fetchFn(`${baseUrl}${path}`, {
      method: options.method ?? 'GET',
      body: options.body,
      headers,
      signal: controller.signal
    });
  } catch (err: unknown) {
    if (timedOut) {
      throw new AdminApiError(
        `Request timed out after ${Math.round(timeoutMs / 1000)}s. Check your connection and try again.`,
        408,
        'TIMEOUT'
      );
    }
    throw err;
  } finally {
    globalThis.clearTimeout(timer);
    if (callerSignal) {
      callerSignal.removeEventListener('abort', onCallerAbort);
    }
  }
  if (!res.ok) {
    let serverMessage = '';
    let serverCode: string | undefined;
    try {
      const errBody = (await res.json()) as { error?: unknown; code?: unknown };
      if (typeof errBody?.error === 'string' && errBody.error.trim()) {
        serverMessage = errBody.error.trim();
      }
      if (typeof errBody?.code === 'string' && errBody.code.trim()) {
        serverCode = errBody.code.trim();
      }
    } catch {
      // Non-JSON error body; fall back to HTTP status message
    }
    const label = serverMessage
      ? `HTTP ${res.status}: ${serverMessage}`
      : `Admin API request failed (${res.status}).`;
    throw new AdminApiError(label, res.status, serverCode);
  }
  return (await res.json()) as T;
}

export interface AdminApiCallOpts {
  accessToken?: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}

interface RawServerIssueResponse {
  token?: string;
  jti?: string;
  expiresAt?: number;
  whatsappTemplate?: string;
  license_key?: string;
  license?: {
    jti?: string;
    plan?: PlanTier;
    seats?: number;
    max_seats?: number;
    expires_at?: string | null;
  };
}

export interface UpdateLicensePayload {
  plan?: PlanTier;
  addDays?: number;
  clearAbuseFlag?: boolean;
  reason?: string;
}

const VALID_PLAN_TIERS: readonly PlanTier[] = ['starter', 'claimradar', 'warehouse'];
const VALID_WEBHOOK_EVENT_TYPES: readonly WebhookEventRow['eventType'][] = [
  'payment.captured',
  'payment.failed',
  'subscription.halted',
  'refund.processed',
  'order.paid'
];

function asPlanTier(raw: unknown, fallback: PlanTier = 'starter'): PlanTier {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return (VALID_PLAN_TIERS as readonly string[]).includes(s) ? (s as PlanTier) : fallback;
}

function asLicenseStatus(raw: unknown, fallback: LicenseStatus = 'expired'): LicenseStatus {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (s === 'active' || s === 'revoked' || s === 'expired') return s;
  if (s === 'refunded' || s === 'cancelled') return 'revoked';
  return fallback;
}

function toEpochMs(raw: unknown, fallback = 0): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string' && raw.trim()) {
    const parsed = Date.parse(raw);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function mapRawDevice(raw: Record<string, unknown>, idx: number): DeviceSeat {
  const fp = String(raw.fingerprintSha ?? raw.fingerprint_hash ?? raw.fingerprint_sha ?? '');
  const platformRaw = raw.platform;
  let platform = 'Unknown';
  if (typeof platformRaw === 'string' && platformRaw.trim()) {
    platform = platformRaw.trim();
  } else if (platformRaw && typeof platformRaw === 'object') {
    const p = platformRaw as Record<string, unknown>;
    const parts = [p.browser, p.os ?? p.platform].filter(
      (v): v is string => typeof v === 'string' && Boolean(v.trim())
    );
    if (parts.length > 0) platform = parts.join(' / ');
  }
  const createdAt = toEpochMs(raw.createdAt ?? raw.first_seen_at ?? raw.created_at, 0);
  const lastSeenAt = toEpochMs(raw.lastSeenAt ?? raw.last_seen_at, createdAt);
  return {
    id: String(raw.id ?? `dev_${idx}`),
    fingerprintSha: fp || '—',
    label: String(raw.label ?? (fp ? `Workstation (${fp.slice(0, 8)})` : 'Workstation')),
    platform,
    lastSeenAt,
    createdAt
  };
}

function mapRawLicense(raw: Record<string, unknown>, idx: number): LicenseRecord {
  const token = typeof raw.token === 'string' ? raw.token : '';
  const tokenPreview =
    typeof raw.tokenPreview === 'string' && raw.tokenPreview
      ? raw.tokenPreview
      : token
        ? `${token.slice(0, 22)}...`
        : typeof raw.signed_token_hash === 'string' && raw.signed_token_hash
          ? `sha256:${raw.signed_token_hash.slice(0, 12)}...`
          : '—';
  const razorpayPaymentId = raw.razorpayPaymentId ?? raw.razorpay_payment_id;
  const revokedReason = raw.revokedReason ?? raw.revocation_reason;
  const record: LicenseRecord = {
    id: String(raw.id ?? raw.jti ?? `lic_${idx}`),
    jti: String(raw.jti ?? ''),
    plan: asPlanTier(raw.plan, 'starter'),
    seats: Math.max(1, Number(raw.seats ?? raw.max_seats ?? 1) || 1),
    status: asLicenseStatus(raw.status, 'expired'),
    issuedAt: toEpochMs(raw.issuedAt ?? raw.issued_at, 0),
    expiresAt: toEpochMs(raw.expiresAt ?? raw.expires_at, 0),
    tokenPreview
  };
  if (typeof razorpayPaymentId === 'string' && razorpayPaymentId.trim()) {
    record.razorpayPaymentId = razorpayPaymentId.trim();
  }
  if (typeof revokedReason === 'string' && revokedReason.trim()) {
    record.revokedReason = revokedReason.trim();
  }
  return record;
}

export function mapRawCustomerToAdminAccount(raw: Record<string, unknown>): AdminAccount {
  // Already in camelCase AdminAccount shape
  if (typeof raw.businessName === 'string' && Array.isArray(raw.licenseHistory)) {
    return {
      id: String(raw.id ?? ''),
      businessName: raw.businessName,
      ownerName: String(raw.ownerName ?? ''),
      email: String(raw.email ?? ''),
      phone: String(raw.phone ?? ''),
      plan: asPlanTier(raw.plan, 'starter'),
      status: asLicenseStatus(raw.status, 'expired'),
      mrrPaise: Number.isFinite(Number(raw.mrrPaise)) ? Math.round(Number(raw.mrrPaise)) : 0,
      seatsUsed: Number.isFinite(Number(raw.seatsUsed)) ? Math.max(0, Math.round(Number(raw.seatsUsed))) : 0,
      seatsTotal: Number.isFinite(Number(raw.seatsTotal)) ? Math.max(1, Math.round(Number(raw.seatsTotal))) : 1,
      activeJti: String(raw.activeJti ?? ''),
      ...(typeof raw.paymentRef === 'string' ? { paymentRef: raw.paymentRef } : {}),
      ...(typeof raw.abuseFlagged === 'boolean' ? { abuseFlagged: raw.abuseFlagged } : {}),
      ...(typeof raw.abuseReason === 'string' ? { abuseReason: raw.abuseReason } : {}),
      expiresAt: toEpochMs(raw.expiresAt, 0),
      devices: Array.isArray(raw.devices)
        ? raw.devices.map((d, i) => mapRawDevice((d ?? {}) as Record<string, unknown>, i))
        : [],
      licenseHistory: raw.licenseHistory.map((l, i) =>
        mapRawLicense((l ?? {}) as Record<string, unknown>, i)
      )
    };
  }

  const rawLicenses = Array.isArray(raw.licenses)
    ? (raw.licenses as Record<string, unknown>[])
    : [];
  const sortedLicenses = rawLicenses.slice().sort((a, b) => {
    const aTs = toEpochMs(a.issued_at ?? a.issuedAt, 0);
    const bTs = toEpochMs(b.issued_at ?? b.issuedAt, 0);
    return bTs - aTs;
  });
  const latestRaw = sortedLicenses[0];
  const licenseHistory = sortedLicenses.map((l, i) => mapRawLicense(l, i));
  const rawDevices = Array.isArray(raw.devices) ? (raw.devices as Record<string, unknown>[]) : [];
  const devices = rawDevices.map((d, i) => mapRawDevice(d, i));

  const email = String(raw.email ?? '');
  const businessName =
    (typeof raw.business_name === 'string' && raw.business_name.trim()) ||
    email ||
    'Unnamed Account';
  const ownerName =
    (typeof raw.owner_name === 'string' && raw.owner_name.trim()) ||
    (typeof raw.ownerName === 'string' && raw.ownerName.trim()) ||
    (email.includes('@') ? email.split('@')[0] : businessName);
  const phone = typeof raw.phone === 'string' && raw.phone.trim() ? raw.phone.trim() : '—';

  const plan = asPlanTier(latestRaw?.plan ?? raw.plan, 'starter');
  const status = asLicenseStatus(
    latestRaw?.status ?? raw.status,
    latestRaw ? 'expired' : 'expired'
  );
  const seatsTotal = Math.max(
    1,
    Number(latestRaw?.max_seats ?? latestRaw?.seats ?? raw.seatsTotal ?? 1) || 1
  );
  const activeJti = String(latestRaw?.jti ?? raw.activeJti ?? '');
  const expiresAt = toEpochMs(latestRaw?.expires_at ?? latestRaw?.expiresAt ?? raw.expiresAt, 0);

  let mrrPaise = 0;
  if (status === 'active' && latestRaw) {
    const rawCycle = String(latestRaw.billing_cycle ?? 'annual').toLowerCase();
    const billingCycle: 'monthly' | 'annual' | 'custom' =
      rawCycle === 'monthly' ? 'monthly' : rawCycle === 'custom' ? 'custom' : 'annual';
    mrrPaise = getPlanMonthlyMrrPaise(plan, billingCycle);
  }

  const paymentRef =
    typeof latestRaw?.payment_ref === 'string' && latestRaw.payment_ref.trim()
      ? latestRaw.payment_ref.trim()
      : '';
  const abuseFlagged = Boolean(latestRaw?.abuse_flagged);
  const abuseReason =
    typeof latestRaw?.abuse_reason === 'string' && latestRaw.abuse_reason.trim()
      ? latestRaw.abuse_reason.trim()
      : '';

  return {
    id: String(raw.id ?? ''),
    businessName,
    ownerName,
    email,
    phone,
    plan,
    status,
    mrrPaise,
    seatsUsed: devices.length,
    seatsTotal,
    activeJti,
    paymentRef,
    abuseFlagged,
    abuseReason,
    expiresAt,
    devices,
    licenseHistory
  };
}

export function mapRawWebhookToRow(raw: Record<string, unknown>): WebhookEventRow {
  if (typeof raw.eventId === 'string' && typeof raw.eventType === 'string') {
    return {
      eventId: raw.eventId,
      eventType: (VALID_WEBHOOK_EVENT_TYPES as readonly string[]).includes(raw.eventType)
        ? (raw.eventType as WebhookEventRow['eventType'])
        : 'payment.captured',
      razorpayPaymentId: String(raw.razorpayPaymentId ?? '—'),
      accountEmail: String(raw.accountEmail ?? '—'),
      plan: asPlanTier(raw.plan, 'starter'),
      amountPaise: Number.isFinite(Number(raw.amountPaise))
        ? Math.round(Number(raw.amountPaise))
        : 0,
      hmacVerified: Boolean(raw.hmacVerified),
      duplicateHit: Boolean(raw.duplicateHit),
      refundRevoked: Boolean(raw.refundRevoked),
      status:
        raw.status === 'processed' ||
        raw.status === 'failed' ||
        raw.status === 'duplicate' ||
        raw.status === 'needs_reconcile'
          ? raw.status
          : 'processed',
      processedAt: toEpochMs(raw.processedAt, 0)
    };
  }

  const payload =
    raw.payload && typeof raw.payload === 'object' ? (raw.payload as Record<string, unknown>) : {};
  const nestedPayload =
    payload.payload && typeof payload.payload === 'object'
      ? (payload.payload as Record<string, unknown>)
      : {};
  const paymentWrapper =
    nestedPayload.payment && typeof nestedPayload.payment === 'object'
      ? (nestedPayload.payment as Record<string, unknown>)
      : {};
  const entity =
    paymentWrapper.entity && typeof paymentWrapper.entity === 'object'
      ? (paymentWrapper.entity as Record<string, unknown>)
      : {};
  const notes =
    entity.notes && typeof entity.notes === 'object'
      ? (entity.notes as Record<string, unknown>)
      : payload.notes && typeof payload.notes === 'object'
        ? (payload.notes as Record<string, unknown>)
        : {};

  const eventTypeRaw = String(raw.event_type ?? 'payment.captured');
  const eventType: WebhookEventRow['eventType'] = (
    VALID_WEBHOOK_EVENT_TYPES as readonly string[]
  ).includes(eventTypeRaw)
    ? (eventTypeRaw as WebhookEventRow['eventType'])
    : eventTypeRaw.includes('refund')
      ? 'refund.processed'
      : eventTypeRaw.includes('halted')
        ? 'subscription.halted'
        : eventTypeRaw.includes('failed')
          ? 'payment.failed'
          : eventTypeRaw.includes('order')
            ? 'order.paid'
            : 'payment.captured';

  const razorpayPaymentId = String(
    entity.id ?? payload.razorpay_payment_id ?? raw.razorpay_payment_id ?? raw.event_id ?? '—'
  );
  const accountEmail = String(entity.email ?? payload.email ?? notes.email ?? '—');
  const plan = asPlanTier(notes.plan ?? payload.plan, 'starter');
  const rawAmount = Number(entity.amount ?? payload.amount ?? 0);
  const amountPaise = Number.isFinite(rawAmount) && rawAmount > 0 ? Math.round(rawAmount) : 0;

  const isFailed = eventType === 'payment.failed' || payload.status === 'failed';
  const isReconciled = payload.reconciled === true;
  const isDuplicate = payload.duplicate === true;
  const isAlert = typeof raw.alert_reason === 'string' && raw.alert_reason.trim().length > 0;
  const status: WebhookEventRow['status'] = isReconciled
    ? 'processed'
    : isDuplicate
      ? 'duplicate'
      : isAlert
        ? 'needs_reconcile'
        : isFailed
          ? 'failed'
          : 'processed';

  return {
    eventId: String(raw.event_id ?? ''),
    eventType,
    razorpayPaymentId,
    accountEmail,
    plan,
    amountPaise,
    hmacVerified: payload.hmac_verified !== false,
    duplicateHit: isDuplicate,
    refundRevoked: eventType === 'refund.processed' || payload.refund_revoked === true,
    status,
    processedAt: toEpochMs(raw.processed_at, 0)
  };
}

export function mapRawAuditLogToEntry(raw: Record<string, unknown>): AuditLogEntry {
  if (typeof raw.actorEmail === 'string' && typeof raw.target === 'string') {
    return {
      id: String(raw.id ?? ''),
      actorEmail: raw.actorEmail,
      action: String(raw.action ?? ''),
      target: raw.target,
      before:
        raw.before && typeof raw.before === 'object'
          ? (raw.before as Record<string, unknown>)
          : null,
      after:
        raw.after && typeof raw.after === 'object' ? (raw.after as Record<string, unknown>) : null,
      reason: typeof raw.reason === 'string' ? raw.reason : '',
      createdAt: toEpochMs(raw.createdAt, 0)
    };
  }

  const beforeState =
    raw.before_state && typeof raw.before_state === 'object'
      ? (raw.before_state as Record<string, unknown>)
      : null;
  const afterState =
    raw.after_state && typeof raw.after_state === 'object'
      ? (raw.after_state as Record<string, unknown>)
      : null;
  const targetType = typeof raw.target_type === 'string' ? raw.target_type.trim() : '';
  const targetId = typeof raw.target_id === 'string' ? raw.target_id.trim() : '';
  const target =
    targetType && targetId ? `${targetType}: ${targetId}` : targetId || targetType || '—';
  const reasonRaw = afterState?.reason ?? afterState?.reconcile_note ?? raw.reason ?? '';

  return {
    id: String(raw.id ?? ''),
    actorEmail: String(raw.admin_email ?? 'unknown'),
    action: String(raw.action ?? ''),
    target,
    before: beforeState,
    after: afterState,
    reason: typeof reasonRaw === 'string' ? reasonRaw : '',
    createdAt: toEpochMs(raw.created_at, 0)
  };
}

export const adminApi = {
  getOverview: (opts: AdminApiCallOpts) =>
    adminFetch<AdminOverviewResponse>('/overview', opts),
  getSystemFlags: (opts: AdminApiCallOpts) =>
    adminFetch<SystemFlagsResponse>('/system-flags', opts),
  updateSystemFlag: (
    opts: AdminApiCallOpts,
    key: SystemFlagKey,
    value: boolean,
    reason?: string
  ) =>
    adminFetch<SystemFlagsResponse>('/system-flags', {
      ...opts,
      method: 'PATCH',
      body: JSON.stringify(reason ? { key, value, reason } : { key, value })
    }),
  listCustomers: async (opts: AdminApiCallOpts, search = '', limit = 100) => {
    const params = new URLSearchParams({ limit: String(Math.min(100, Math.max(1, limit))) });
    if (search) params.set('search', search);
    const raw = await adminFetch<{ customers?: Record<string, unknown>[]; total?: number }>(
      `/customers?${params.toString()}`,
      opts
    );
    const list = Array.isArray(raw?.customers) ? raw.customers : [];
    return {
      customers: list.map(mapRawCustomerToAdminAccount),
      total: typeof raw?.total === 'number' ? raw.total : list.length
    };
  },
  getCustomer: (opts: AdminApiCallOpts, id: string) =>
    adminFetch<Record<string, unknown>>(`/customers/${encodeURIComponent(id)}`, opts),
  issueLicense: async (
    opts: AdminApiCallOpts,
    req: IssueLicenseRequest,
    account?: AdminAccount
  ): Promise<IssueLicenseResponse> => {
    const days =
      req.billingCycle === 'monthly'
        ? 30
        : req.billingCycle === 'annual'
          ? 365
          : Math.max(1, Math.min(730, Math.round(req.customDays ?? 30)));
    const raw = await adminFetch<RawServerIssueResponse>('/licenses/issue', {
      ...opts,
      method: 'POST',
      body: JSON.stringify({
        customer_id: req.accountId,
        plan: req.plan,
        billing_cycle: req.billingCycle,
        days,
        seats: req.seats,
        ...(req.paymentRef ? { payment_ref: req.paymentRef } : {})
      })
    });

    const token = raw.token ?? raw.license_key ?? '';
    const jti = raw.jti ?? raw.license?.jti ?? '';
    const expiresAt =
      typeof raw.expiresAt === 'number'
        ? raw.expiresAt
        : raw.license?.expires_at
          ? Date.parse(raw.license.expires_at)
          : Date.now() + days * 86_400_000;

    if (!token || !jti) {
      throw new AdminApiError(
        'Server did not return a signed license token.',
        502,
        'INVALID_LICENSE_RESPONSE'
      );
    }

    const whatsappTemplate =
      raw.whatsappTemplate ??
      (account
        ? buildWhatsAppTemplate(account, req.plan, req.seats, expiresAt, token)
        : token);

    return {
      token,
      jti,
      expiresAt,
      whatsappTemplate
    };
  },
  createCustomer: async (opts: AdminApiCallOpts, body: CreateCustomerRequest) => {
    const payload: Record<string, unknown> = { email: body.email.trim().toLowerCase() };
    if (body.businessName?.trim()) payload.business_name = body.businessName.trim();
    if (body.phone?.trim()) payload.phone = body.phone.trim();
    if (body.notes?.trim()) payload.notes = body.notes.trim();
    const raw = await adminFetch<{ ok?: boolean; customer?: Record<string, unknown> }>('/customers', {
      ...opts,
      method: 'POST',
      body: JSON.stringify(payload)
    });
    if (!raw?.customer) {
      throw new AdminApiError('Server did not return the created customer.', 502, 'INVALID_CUSTOMER_RESPONSE');
    }
    return mapRawCustomerToAdminAccount(raw.customer);
  },
  updateLicense: (opts: AdminApiCallOpts, jti: string, body: UpdateLicensePayload) => {
    const payload: Record<string, unknown> = {};
    if (body.plan !== undefined) payload.plan = body.plan;
    if (body.addDays !== undefined) payload.extend_days = body.addDays;
    if (body.clearAbuseFlag !== undefined) payload.clearAbuseFlag = body.clearAbuseFlag;
    if (body.reason !== undefined) payload.reason = body.reason;
    return adminFetch<Record<string, unknown>>(`/licenses/${encodeURIComponent(jti)}`, {
      ...opts,
      method: 'PATCH',
      body: JSON.stringify(payload)
    });
  },
  revokeLicense: (opts: AdminApiCallOpts, jti: string, reason: string) =>
    adminFetch<Record<string, unknown>>(`/licenses/${encodeURIComponent(jti)}/revoke`, {
      ...opts,
      method: 'POST',
      body: JSON.stringify({ reason })
    }),
  reinstateLicense: (opts: AdminApiCallOpts, jti: string, reason: string) =>
    adminFetch<Record<string, unknown>>(`/licenses/${encodeURIComponent(jti)}/reinstate`, {
      ...opts,
      method: 'POST',
      body: JSON.stringify({ reason })
    }),
  unbindDevice: (opts: AdminApiCallOpts, deviceId: string) =>
    adminFetch<Record<string, unknown>>(`/devices/${encodeURIComponent(deviceId)}`, {
      ...opts,
      method: 'DELETE'
    }),
  listWebhooks: async (opts: AdminApiCallOpts, limit = 100) => {
    const params = new URLSearchParams({ limit: String(Math.min(100, Math.max(1, limit))) });
    const raw = await adminFetch<{
      webhooks?: Record<string, unknown>[];
      events?: Record<string, unknown>[];
      total?: number;
    }>(`/webhooks?${params.toString()}`, opts);
    const list = Array.isArray(raw?.webhooks)
      ? raw.webhooks
      : Array.isArray(raw?.events)
        ? raw.events
        : [];
    const events = list.map(mapRawWebhookToRow);
    return {
      events,
      webhooks: events,
      total: typeof raw?.total === 'number' ? raw.total : events.length
    };
  },
  reconcileWebhook: (opts: AdminApiCallOpts, eventId: string) =>
    adminFetch<Record<string, unknown>>(`/webhooks/${encodeURIComponent(eventId)}/reconcile`, {
      ...opts,
      method: 'POST'
    }),
  listAuditLogs: async (opts: AdminApiCallOpts, limit = 100) => {
    const params = new URLSearchParams({ limit: String(Math.min(100, Math.max(1, limit))) });
    const raw = await adminFetch<{ logs?: Record<string, unknown>[]; total?: number }>(
      `/audit-logs?${params.toString()}`,
      opts
    );
    const list = Array.isArray(raw?.logs) ? raw.logs : [];
    return {
      logs: list.map(mapRawAuditLogToEntry),
      total: typeof raw?.total === 'number' ? raw.total : list.length
    };
  }
};

export function buildSimulatedIssuedLicense(
  account: AdminAccount,
  req: IssueLicenseRequest
): IssueLicenseResponse {
  const days =
    req.billingCycle === 'monthly'
      ? 30
      : req.billingCycle === 'annual'
        ? 365
        : Math.max(1, req.customDays ?? 30);
  const expiresAt = Date.now() + days * 86_400_000;
  const jti = `jti_sim_${Date.now().toString(36)}`;
  const token = `SIMULATED_NOT_SIGNED.${btoa(JSON.stringify({ plan: req.plan, seats: req.seats, jti })).replace(/=+$/, '')}.CONFIGURE_ADMIN_API`;
  return {
    token,
    jti,
    expiresAt,
    whatsappTemplate: buildWhatsAppTemplate(account, req.plan, req.seats, expiresAt, token)
  };
}

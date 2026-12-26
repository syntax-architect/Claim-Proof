import { ADMIN_ENV } from '../config/env';
import { formatIST } from './format';
import type {
  AdminAccount,
  AuditLogEntry,
  IssueLicenseRequest,
  IssueLicenseResponse,
  PlanTier,
  SystemControlsState,
  WebhookEventRow
} from '../types';

export const TIER_MONTHLY_PAISE: Record<PlanTier, number> = {
  starter: 20_800,
  claimradar: 37_500,
  warehouse: 75_000
};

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

export const INITIAL_PREVIEW_SYSTEM: SystemControlsState = {
  activeJwtKid: 'cp-dev-1',
  manualSalesCount: 12,
  manualSalesMilestone: 20,
  razorpaySubscriptionsUnlocked: false,
  webhookSuccessRatePct: 98.4,
  notices: {
    maintenanceBanner: false,
    pauseSelfServeCheckout: false,
    enforceStrictSeatBinding: true
  }
};

export async function adminFetch<T>(
  path: string,
  options: RequestInit & { accessToken?: string; baseUrl?: string; fetchImpl?: typeof fetch } = {}
): Promise<T> {
  const baseUrl = (options.baseUrl ?? ADMIN_ENV.adminApiUrl).replace(/\/+$/, '');
  if (!baseUrl) {
    throw new Error('VITE_ADMIN_API_URL is not configured.');
  }
  const fetchFn = options.fetchImpl ?? globalThis.fetch;
  const headers = new Headers(options.headers);
  headers.set('Content-Type', 'application/json');
  if (options.accessToken) {
    headers.set('Authorization', `Bearer ${options.accessToken}`);
  }
  const res = await fetchFn(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    body: options.body,
    headers
  });
  if (!res.ok) {
    throw new Error(`Admin API request failed (${res.status}).`);
  }
  return (await res.json()) as T;
}

export interface AdminApiCallOpts {
  accessToken?: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}

export const adminApi = {
  getOverview: (opts: AdminApiCallOpts) =>
    adminFetch<Record<string, unknown>>('/overview', opts),
  listCustomers: (opts: AdminApiCallOpts, search = '') =>
    adminFetch<{ customers: AdminAccount[] }>(
      `/customers${search ? `?search=${encodeURIComponent(search)}` : ''}`,
      opts
    ),
  getCustomer: (opts: AdminApiCallOpts, id: string) =>
    adminFetch<Record<string, unknown>>(`/customers/${encodeURIComponent(id)}`, opts),
  issueLicense: (opts: AdminApiCallOpts, req: IssueLicenseRequest) =>
    adminFetch<IssueLicenseResponse>('/licenses/issue', {
      ...opts,
      method: 'POST',
      body: JSON.stringify(req)
    }),
  updateLicense: (
    opts: AdminApiCallOpts,
    jti: string,
    body: { plan: PlanTier; addDays: number }
  ) =>
    adminFetch<Record<string, unknown>>(`/licenses/${encodeURIComponent(jti)}`, {
      ...opts,
      method: 'PATCH',
      body: JSON.stringify(body)
    }),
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
  listWebhooks: (opts: AdminApiCallOpts) =>
    adminFetch<{ events: WebhookEventRow[] }>('/webhooks', opts),
  reconcileWebhook: (opts: AdminApiCallOpts, eventId: string) =>
    adminFetch<Record<string, unknown>>(`/webhooks/${encodeURIComponent(eventId)}/reconcile`, {
      ...opts,
      method: 'POST'
    }),
  listAuditLogs: (opts: AdminApiCallOpts) =>
    adminFetch<{ logs: AuditLogEntry[] }>('/audit-logs', opts)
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

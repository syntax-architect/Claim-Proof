export type PlanTier = 'starter' | 'claimradar' | 'warehouse';
export type LicenseStatus = 'active' | 'revoked' | 'expired';
export type AdminNavTab = 'overview' | 'accounts' | 'payments' | 'audit' | 'system';

export interface DeviceSeat {
  id: string;
  fingerprintSha: string;
  label: string;
  platform: string;
  lastSeenAt: number;
  createdAt: number;
}

export interface LicenseRecord {
  id: string;
  jti: string;
  plan: PlanTier;
  seats: number;
  status: LicenseStatus;
  issuedAt: number;
  expiresAt: number;
  razorpayPaymentId?: string;
  revokedReason?: string;
  tokenPreview: string;
}

export interface AdminAccount {
  id: string;
  businessName: string;
  ownerName: string;
  email: string;
  phone: string;
  plan: PlanTier;
  status: LicenseStatus;
  mrrPaise: number;
  seatsUsed: number;
  seatsTotal: number;
  activeJti: string;
  paymentRef?: string;
  abuseFlagged?: boolean;
  abuseReason?: string;
  expiresAt: number;
  devices: DeviceSeat[];
  licenseHistory: LicenseRecord[];
}

export interface WebhookEventRow {
  eventId: string;
  eventType:
    | 'payment.captured'
    | 'payment.failed'
    | 'subscription.halted'
    | 'refund.processed'
    | 'order.paid';
  razorpayPaymentId: string;
  accountEmail: string;
  plan: PlanTier;
  amountPaise: number;
  hmacVerified: boolean;
  duplicateHit: boolean;
  refundRevoked: boolean;
  status: 'processed' | 'failed' | 'duplicate' | 'needs_reconcile';
  processedAt: number;
}

export interface AuditLogEntry {
  id: string;
  actorEmail: string;
  action: string;
  target: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  reason?: string;
  createdAt: number;
}

export interface RevenueTrendPoint {
  date: string;
  amountPaise: number;
  count: number;
}

export type SystemFlagKey = 'maintenanceBanner' | 'pauseSelfServeCheckout' | 'enforceStrictSeatBinding';

export interface SystemControlsState {
  activeJwtKid: string;
  manualSalesCount: number;
  manualSalesMilestone: number;
  razorpaySubscriptionsUnlocked: boolean;
  webhookSuccessRatePct: number;
  revenueTrend30d?: RevenueTrendPoint[];
  notices: Record<SystemFlagKey, boolean>;
}

export interface AdminOverviewResponse {
  ok?: boolean;
  activeJwtKid?: string;
  manualSalesCount?: number;
  manualSalesMilestone?: number;
  razorpaySubscriptionsUnlocked?: boolean;
  webhookSuccessRatePct?: number;
  revenueTrend30d?: RevenueTrendPoint[];
  data?: {
    activeJwtKid?: string;
    manualSalesCount?: number;
    manualSalesMilestone?: number;
    razorpaySubscriptionsUnlocked?: boolean;
    webhookSuccessRatePct?: number;
    revenueTrend30d?: RevenueTrendPoint[];
  };
}

export interface SystemFlagsResponse {
  ok?: boolean;
  flags: Record<SystemFlagKey, boolean>;
  key?: SystemFlagKey;
  value?: boolean;
  auditLog?: AuditLogEntry;
}

export interface CreateCustomerRequest {
  email: string;
  businessName?: string;
  phone?: string;
  notes?: string;
}

export interface IssueLicenseRequest {
  accountId: string;
  plan: PlanTier;
  billingCycle: 'monthly' | 'annual' | 'custom';
  customDays?: number;
  seats: number;
  paymentRef?: string;
}

export interface IssueLicenseResponse {
  token: string;
  jti: string;
  expiresAt: number;
  whatsappTemplate: string;
}

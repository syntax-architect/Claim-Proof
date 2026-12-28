/* SABOOT Suite — Single source of truth for pricing and plans.
 * All prices are in INR (₹). Consumed by PricingPage, PaywallModal, marketing site, and tests.
 *
 * Official Razorpay Documentation Citations:
 * - Razorpay Payment Links API: https://razorpay.com/docs/api/payments/payment-links/
 * - Razorpay Standard Payment Links: https://razorpay.com/docs/payments/payment-links/
 * - Razorpay UPI Intent & Dynamic QR: https://razorpay.com/docs/payments/payment-methods/upi/
 * - Razorpay Subscriptions & Webhooks: https://razorpay.com/docs/api/payments/subscriptions/webhooks/
 */

import type { BillingInterval, LicensePlan, PlanFeature, PlanId } from '../types';
import { MARKETPLACE_CLAIM_WINDOWS } from './claimWindows';

function formatVerifiedDeadlineSummary(): string {
  const amazon = MARKETPLACE_CLAIM_WINDOWS.Amazon;
  const amazonDays = Math.round(amazon.hours / 24);
  if (amazon.verified) {
    return `Configurable claim deadline radar (Amazon SAFE-T ${amazonDays}d verified ${amazon.lastVerified}; confirm others in seller panel)`;
  }
  return 'Configurable claim deadline radar (confirm active deadlines in your seller panel)';
}

export const FREE_TIER_LIMITS = {
  labelsPerDay: null as number | null,
  videosPerDay: 5,
  sampleClaimPreviews: 1,
  trialClaimKits: 1,
  trialReturns: 1
} as const;

export const PLAN_RANK: Record<LicensePlan, number> = {
  free: 0,
  starter: 1,
  claimradar: 2,
  warehouse: 3
};

export const PLAN_DISPLAY_NAMES: Record<LicensePlan, string> = {
  free: 'Free Forever',
  starter: 'Starter Station',
  claimradar: 'ClaimRadar Pro',
  warehouse: 'Warehouse 3-Table Pack'
};

/** Single source of truth mapping every Phase 1–5 capability to its minimum required tier. */
export const FEATURE_REQUIRED_PLAN: Record<PlanFeature, PlanId> = {
  // Starter tier
  unlimitedLabels: 'starter',
  unlimitedRecording: 'starter',
  smartLabelProPack: 'starter',
  whiteLabelManifests: 'starter',
  commandBarcodes: 'starter',
  voiceCallouts: 'starter',
  cancellationWatchlist: 'starter',
  // ClaimRadar Pro tier
  returnChecklist: 'claimradar',
  collage: 'claimradar',
  claimRadar: 'claimradar',
  matcher: 'claimradar',
  claimKitUnlimited: 'claimradar',
  sideBySideComparison: 'claimradar',
  sha256HashChain: 'claimradar',
  bsaSection63Cert: 'claimradar',
  sixAngleCapture: 'claimradar',
  moneyLedger: 'claimradar',
  settlementReconciliation: 'claimradar',
  riskAnalytics: 'claimradar',
  skuCogsPnl: 'claimradar',
  volumetricWeight: 'claimradar',
  grievanceEscalation: 'claimradar',
  orderPackedCard: 'claimradar',
  // Warehouse tier
  dualCameraPip: 'warehouse',
  weighingScale: 'warehouse',
  itemSerialSealVerify: 'warehouse',
  operatorProfiles: 'warehouse',
  handoverCustodyPdf: 'warehouse',
  skuBinLocations: 'warehouse',
  rtoPincodeWatchlist: 'warehouse',
  returnRestockQueue: 'warehouse',
  sessionAuditLog: 'warehouse',
  phoneCompanion: 'warehouse'
};

export const FEATURE_LABELS: Record<PlanFeature, string> = {
  unlimitedLabels: 'SmartLabel Pro tools (batch sorting, custom thermal size & invoice retention)',
  unlimitedRecording: 'Unlimited HD proof videos',
  smartLabelProPack: 'SmartLabel Pro Pack (custom thermal size, invoice retention, duplicate guard)',
  whiteLabelManifests: 'Clean white-label manifests',
  commandBarcodes: 'Printable Command Barcodes Sheet',
  voiceCallouts: 'Hands-free Voice Callouts',
  cancellationWatchlist: 'Post-print Cancellation Watchlist',
  returnChecklist: 'Guided Return Unboxing Checklist',
  collage: 'Auto 4-Photo Evidence Collage',
  claimRadar: 'Unlimited ClaimRadar',
  matcher: 'Side-by-Side Evidence Matcher',
  claimKitUnlimited: 'Unlimited 1-Click Claim Kits',
  sideBySideComparison: 'Side-by-Side Comparison Exporter',
  sha256HashChain: 'SHA-256 Hash Chain',
  bsaSection63Cert: 'BSA Section 63 Draft PDF',
  sixAngleCapture: '6-Angle Photo Capture',
  moneyLedger: 'Money & Claims Ledger',
  settlementReconciliation: 'Settlement CSV Reconciliation',
  riskAnalytics: 'SKU & Courier Risk Analytics',
  skuCogsPnl: 'SKU COGS & Net Profit P&L',
  volumetricWeight: 'Volumetric Weight Overcharge Guard',
  grievanceEscalation: 'Grievance Escalation Templates',
  orderPackedCard: 'Order Packed Deterrent Card',
  dualCameraPip: 'Dual-Camera PiP Recording',
  weighingScale: 'Web Serial Weighing Scale',
  itemSerialSealVerify: 'Item/IMEI & Security Seal Pairing',
  operatorProfiles: 'Operator Profiles & Shift KPIs',
  handoverCustodyPdf: 'Courier Handover Custody PDF',
  skuBinLocations: 'SKU Rack/Bin Map',
  rtoPincodeWatchlist: 'High-RTO Pincode Watchlist',
  returnRestockQueue: 'Return Restock Queue',
  sessionAuditLog: 'Daily Session Audit CSV',
  phoneCompanion: 'WebRTC Phone Companion'
};

export function planMeetsFeatureTier(plan: LicensePlan, feature: PlanFeature): boolean {
  const required = FEATURE_REQUIRED_PLAN[feature];
  if (!required) return false;
  return (PLAN_RANK[plan] ?? 0) >= PLAN_RANK[required];
}

export const RAZORPAY_DOCS = {
  paymentLinks: 'https://razorpay.com/docs/payments/payment-links/',
  paymentLinksApi: 'https://razorpay.com/docs/api/payments/payment-links/',
  upiFlows: 'https://razorpay.com/docs/payments/payment-methods/upi/',
  subscriptions: 'https://razorpay.com/docs/api/payments/subscriptions/webhooks/'
} as const;

export interface PlanConfig {
  id: PlanId;
  name: string;
  tagline: string;
  monthlyPrice: number;
  annualPrice: number;
  annualStrike: number;
  dailyAnnualCost: number;
  annualSavingsPercent: number;
  seats: number;
  tag?: string;
  best?: boolean;
  features: string[];
}

/**
 * Safely parses numeric environment variables with a positive fallback.
 */
export function parsePriceEnv(val: unknown, fallback: number): number {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
    return Math.round(val);
  }
  if (typeof val === 'string') {
    const parsed = parseInt(val.trim(), 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return fallback;
}

/**
 * Builds the canonical list of plans.
 * Prices are loaded from environment variables with sensible defaults:
 * - Starter: ₹349 / mo, ₹2,499 / yr
 * - ClaimRadar Pro: ₹599 / mo, ₹4,499 / yr
 * - Warehouse 3-Table Pack: ₹1,199 / mo, ₹8,999 / yr
 *
 * This allows changing prices in staging or production via environment variables
 * without modifying any application code.
 */
export function buildPlans(
  env: Record<string, string | undefined> = (typeof import.meta !== 'undefined' &&
    (import.meta.env as unknown as Record<string, string | undefined>)) ||
    {}
): PlanConfig[] {
  // 1. Starter Station
  const starterMonthly = parsePriceEnv(env.VITE_PRICE_STARTER_MONTHLY, 349);
  const starterAnnual = parsePriceEnv(
    env.VITE_PRICE_STARTER_ANNUAL || env.VITE_PRICE_STARTER_YEARLY,
    2499
  );
  const starterStrike = starterMonthly * 12;

  // 2. ClaimRadar Pro
  const claimradarMonthly = parsePriceEnv(env.VITE_PRICE_CLAIMRADAR_MONTHLY, 599);
  const claimradarAnnual = parsePriceEnv(
    env.VITE_PRICE_CLAIMRADAR_ANNUAL || env.VITE_PRICE_CLAIMRADAR_YEARLY,
    4499
  );
  const claimradarStrike = claimradarMonthly * 12;

  // 3. Warehouse 3-Table Pack
  const warehouseMonthly = parsePriceEnv(env.VITE_PRICE_WAREHOUSE_MONTHLY, 1199);
  const warehouseAnnual = parsePriceEnv(
    env.VITE_PRICE_WAREHOUSE_ANNUAL || env.VITE_PRICE_WAREHOUSE_YEARLY,
    8999
  );
  const warehouseStrike = warehouseMonthly * 12;

  return [
    {
      id: 'starter',
      name: 'Starter Station',
      tagline: 'SmartLabel Pro tools & unlimited barcode packing videos for 1 workstation',
      monthlyPrice: starterMonthly,
      annualPrice: starterAnnual,
      annualStrike: starterStrike,
      dailyAnnualCost: Math.max(1, Math.round(starterAnnual / 365)),
      annualSavingsPercent:
        starterStrike > starterAnnual
          ? Math.round(((starterStrike - starterAnnual) / starterStrike) * 100)
          : 0,
      seats: 1,
      features: [
        'SmartLabel Pro: custom thermal sizes, invoice retention & duplicate guard',
        'Unlimited uncut AWB packing & unboxing videos',
        'Burnt-in IST live timestamp watermark',
        'Warehouse picklists & handover manifests',
        '1 PC workstation offline license'
      ]
    },
    {
      id: 'claimradar',
      name: 'ClaimRadar Pro',
      tagline: 'Dispute evidence studio for return parcel claims',
      monthlyPrice: claimradarMonthly,
      annualPrice: claimradarAnnual,
      annualStrike: claimradarStrike,
      dailyAnnualCost: Math.max(1, Math.round(claimradarAnnual / 365)),
      annualSavingsPercent:
        claimradarStrike > claimradarAnnual
          ? Math.round(((claimradarStrike - claimradarAnnual) / claimradarStrike) * 100)
          : 0,
      seats: 1,
      tag: 'MOST POPULAR',
      best: true,
      features: [
        'Everything in Starter Station',
        'Auto 4-photo evidence collage (T+0.5, 3, 6, 9s)',
        formatVerifiedDeadlineSummary(),
        'Dispatch-to-return side-by-side evidence matcher',
        '1-click auto-generated dispute text for Meesho, Flipkart & Amazon'
      ]
    },
    {
      id: 'warehouse',
      name: 'Warehouse 3-Table Pack',
      tagline: 'Multi-table packing team license for factories & wholesale hubs',
      monthlyPrice: warehouseMonthly,
      annualPrice: warehouseAnnual,
      annualStrike: warehouseStrike,
      dailyAnnualCost: Math.max(1, Math.round(warehouseAnnual / 365)),
      annualSavingsPercent:
        warehouseStrike > warehouseAnnual
          ? Math.round(((warehouseStrike - warehouseAnnual) / warehouseStrike) * 100)
          : 0,
      seats: 3,
      features: [
        'Everything in ClaimRadar Pro',
        '3 simultaneous PC licenses for packing tables',
        'Phone-as-scanner companion seats (online Wi-Fi pairing)',
        'Save videos to a shared LAN/NAS folder (independent local PC indexes)',
        'Priority 1-on-1 WhatsApp dispute support'
      ]
    }
  ];
}

export const PLANS: PlanConfig[] = buildPlans();
export const PLAN_MAP = new Map<PlanId, PlanConfig>(PLANS.map((p) => [p.id, p]));

export function getPlan(id: PlanId): PlanConfig | undefined {
  return PLAN_MAP.get(id);
}

/**
 * Resolves the Razorpay payment link or page URL from environment variables.
 *
 * Supported variables:
 * - VITE_PAYMENT_LINK (generic payment URL)
 * - VITE_PAYMENT_LINK_STARTER, VITE_PAYMENT_LINK_CLAIMRADAR, VITE_PAYMENT_LINK_WAREHOUSE
 * - Legacy fallbacks: VITE_RAZORPAY_PAYMENT_URL*
 *
 * If no payment link variable is set, returns null. This instructs the UI to
 * hide the checkout button and present "Contact support to buy" via WhatsApp.
 *
 * Official Razorpay Documentation:
 * - https://razorpay.com/docs/payments/payment-links/
 * - https://razorpay.com/docs/api/payments/payment-links/
 */
const PLACEHOLDER_PAYMENT_PATTERNS = [
  'your_payment_link_placeholder',
  'starter_plan_placeholder',
  'claimradar_plan_placeholder',
  'warehouse_plan_placeholder',
  'placeholder',
  'example.com'
] as const;

export function isPlaceholderPaymentUrl(url?: string | null): boolean {
  if (!url || !url.trim()) return true;
  const lower = url.trim().toLowerCase();
  return PLACEHOLDER_PAYMENT_PATTERNS.some((p) => lower.includes(p));
}

export function getPaymentUrl(
  planId?: PlanId,
  interval?: BillingInterval,
  env: Record<string, string | undefined> = (typeof import.meta !== 'undefined' &&
    (import.meta.env as unknown as Record<string, string | undefined>)) ||
    {}
): string | null {
  const clean = (val?: string) => {
    const trimmed = val?.trim();
    if (!trimmed || isPlaceholderPaymentUrl(trimmed)) return null;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:') return null;
    } catch {
      return null;
    }
    return trimmed;
  };

  if (planId === 'starter' || planId === 'claimradar' || planId === 'warehouse') {
    const upper = planId.toUpperCase();
    if (interval === 'monthly') {
      const monthly = clean(
        env[`VITE_PAYMENT_LINK_${upper}_MONTHLY`] ||
          env[`VITE_RAZORPAY_PAYMENT_URL_${upper}_MONTHLY`]
      );
      if (monthly) return monthly;
    } else if (interval === 'annual') {
      const annual = clean(
        env[`VITE_PAYMENT_LINK_${upper}_ANNUAL`] ||
          env[`VITE_RAZORPAY_PAYMENT_URL_${upper}_ANNUAL`]
      );
      if (annual) return annual;
    }

    const specific = clean(
      env[`VITE_PAYMENT_LINK_${upper}`] || env[`VITE_RAZORPAY_PAYMENT_URL_${upper}`]
    );
    if (specific) return specific;
  }

  return clean(env.VITE_PAYMENT_LINK || env.VITE_RAZORPAY_PAYMENT_URL);
}

/**
 * Convenience boolean check whether a live payment link is configured.
 */
export function hasPaymentLink(
  planId?: PlanId,
  interval?: BillingInterval,
  env?: Record<string, string | undefined>
): boolean {
  return Boolean(getPaymentUrl(planId, interval, env));
}

/**
 * Returns true only when GST invoicing / input tax credit claims are explicitly
 * enabled via `VITE_GST_INVOICING_ENABLED=true` (after a live GSTIN is configured).
 * Defaults strictly to `false`.
 */
export function isGstInvoicingEnabled(
  env: Record<string, string | undefined> = (typeof import.meta !== 'undefined' &&
    (import.meta.env as unknown as Record<string, string | undefined>)) ||
    {}
): boolean {
  return String(env.VITE_GST_INVOICING_ENABLED ?? '').trim().toLowerCase() === 'true';
}

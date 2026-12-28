import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Check,
  ExternalLink,
  Fingerprint,
  IndianRupee,
  KeyRound,
  MonitorSmartphone,
  Radar,
  Receipt,
  ScanBarcode,
  ShieldCheck,
  Sparkles,
  X
} from 'lucide-react';
import {
  activateDemoPlan,
  deactivateLicense,
  getDeviceFingerprint,
  getLicenseState,
  useLicense,
  verifyAndActivateToken
} from '../services/licenseService';
import { BRAND } from '../config/brand';
import { FREE_TIER_LIMITS, getPaymentUrl, PLAN_RANK, PLANS } from '../config/plans';
import { isFeatureEnabled } from '../config/featureFlags';
import { useOfflineAction } from '../providers/OfflineActionProvider';
import { PaymentStatusModal, type PaymentStatusState } from '../components/paywall/PaymentStatusModal';
import { MARKETPLACE_CLAIM_WINDOWS } from '../config/claimWindows';

const AMAZON_WINDOW_DAYS = Math.round(MARKETPLACE_CLAIM_WINDOWS.Amazon.hours / 24);
const CLAIM_RADAR_CELL = MARKETPLACE_CLAIM_WINDOWS.Amazon.verified
  ? `✓ (Amazon ${AMAZON_WINDOW_DAYS}d verified; editable)`
  : '✓ (editable per panel)';
import { isSubscriptionsUnlocked } from '../config/subscriptionConfig';
import { getWhatsAppBuyUrl } from '../config/support';
import { trackEvent } from '../services/telemetry';
import { formatISTShort } from '../lib/dateUtils';
import { cn, formatRupees, truncate } from '../lib/utils';
import { Badge, Button, Card, PageHeader, useToast } from '../components/ui';
import { useI18n } from '../lib/i18n';
import { AccountPanel } from '../components/account/AccountPanel';
import { isAccountAuthConfigured } from '../services/accountAuthService';
import type { Session } from '@supabase/supabase-js';
import type { BillingInterval, PlanId } from '../types';

const COMPARISON: {
  feature: string;
  free: string;
  starter: string;
  pro: string;
  warehouse: string;
}[] = [
  {
    feature: 'Label cropping & sorting',
    free:
      FREE_TIER_LIMITS.labelsPerDay === null
        ? 'Unlimited (free footer)'
        : `${FREE_TIER_LIMITS.labelsPerDay} / day`,
    starter: 'Unlimited',
    pro: 'Unlimited',
    warehouse: 'Unlimited'
  },
  {
    feature: 'AWB proof videos',
    free: `${FREE_TIER_LIMITS.videosPerDay} / day (watermarked)`,
    starter: 'Unlimited HD',
    pro: 'Unlimited HD',
    warehouse: 'Unlimited HD'
  },
  {
    feature: 'Live IST timestamp overlay',
    free: '✓ Standard',
    starter: '✓ Burnt-in HD',
    pro: '✓ Burnt-in HD',
    warehouse: '✓ Burnt-in HD'
  },
  {
    feature: 'Picklist & Courier handover manifests',
    free: `✓ (${BRAND.name} seal)`,
    starter: '✓ White-label (Clean)',
    pro: '✓ White-label (Clean)',
    warehouse: '✓ White-label (Clean)'
  },
  {
    feature: 'Auto 4-photo evidence collage',
    free: '—',
    starter: '—',
    pro: '✓ (T+0.5, 3, 6, 9s)',
    warehouse: '✓ (T+0.5, 3, 6, 9s)'
  },
  {
    feature: 'Marketplace claim deadline radar',
    free: '—',
    starter: '—',
    pro: CLAIM_RADAR_CELL,
    warehouse: CLAIM_RADAR_CELL
  },
  {
    feature: 'Return matcher + dispute dossier generator',
    free: '—',
    starter: '—',
    pro: '✓',
    warehouse: '✓'
  },
  {
    feature: 'Workstation licenses',
    free: '1 PC',
    starter: '1 PC',
    pro: '1 PC',
    warehouse: '3 PCs simultaneous'
  },
  {
    feature: 'Phone companion wireless scanner',
    free: '—',
    starter: '—',
    pro: '—',
    warehouse: '✓'
  },
  {
    feature: 'Dispute support channel',
    free: 'Community',
    starter: 'Email',
    pro: 'Priority Email',
    warehouse: 'Dedicated WhatsApp'
  }
];

export default function PricingPage() {
  const license = useLicense();
  const { guardOnlineAction } = useOfflineAction();
  const toast = useToast();
  const { t } = useI18n();
  const [interval, setInterval] = useState<BillingInterval>('annual');
  const [token, setToken] = useState('');
  const [activating, setActivating] = useState(false);
  const [movePrompt, setMovePrompt] = useState<string | null>(null);
  const [fingerprint, setFingerprint] = useState<string | null>(null);
  const [accountSession, setAccountSession] = useState<Session | null>(null);
  const [promptSignInPlan, setPromptSignInPlan] = useState<PlanId | null>(null);
  const [checkoutBusyPlan, setCheckoutBusyPlan] = useState<PlanId | null>(null);
  const checkoutTimerRef = useRef<number | null>(null);
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatusState | null>(null);

  const clearCheckoutTimer = () => {
    if (checkoutTimerRef.current !== null) {
      window.clearTimeout(checkoutTimerRef.current);
      checkoutTimerRef.current = null;
    }
  };

  useEffect(() => clearCheckoutTimer, []);
  const authConfigured = isAccountAuthConfigured();
  const tierGuardEnabled = isFeatureEnabled('tierUpgradeGuard');
  const statusModalsEnabled = isFeatureEnabled('paymentStatusModals');

  useEffect(() => {
    void trackEvent('paywall_viewed', { plan: 'pricing_page', interval });
  }, [interval]);

  const currentPlan = PLANS.find((p) => p.id === license.plan);
  const hasAnyPaymentLink = PLANS.some((p) => Boolean(getPaymentUrl(p.id, interval)));
  const subscriptionsUnlocked = isSubscriptionsUnlocked(0);

  const isExpired =
    Boolean(license.expiresAt && Date.now() > license.expiresAt) ||
    license.subscriptionStatus === 'expired' ||
    license.subscriptionStatus === 'revoked';

  const isPaymentFailed =
    license.subscriptionStatus === 'payment_failed' || license.subscriptionStatus === 'halted';

  const isRenewing =
    !isExpired &&
    !isPaymentFailed &&
    (license.subscriptionStatus === 'active' || Boolean(license.renewsAt));

  const isPaidActive = tierGuardEnabled && license.plan !== 'free' && !license.demo && !isExpired;
  const activeRank = isPaidActive ? (PLAN_RANK[license.plan] ?? 0) : 0;

  const focusLicenseInput = () => {
    const el = document.querySelector<HTMLInputElement>('input[placeholder^="eyJ"]');
    el?.focus();
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  async function activate(opts?: { moveDevice?: boolean }) {
    if (activating) return;
    const tKey = token.trim();
    if (!tKey) return;
    const previousRank = activeRank;
    setActivating(true);
    try {
      const result = await verifyAndActivateToken(tKey, opts);
      if (result.ok) {
        const updated = await getLicenseState().catch(() => null);
        const nextPlan = updated?.plan;
        const nextRank = nextPlan ? (PLAN_RANK[nextPlan] ?? 0) : 0;
        const kind = opts?.moveDevice
          ? 'moved'
          : previousRank > 0 && nextRank > previousRank
            ? 'upgraded'
            : 'activated';
        toast.success(
          opts?.moveDevice ? 'License moved' : 'License activated',
          'All plan features unlocked on this workstation.'
        );
        setToken('');
        setMovePrompt(null);
        setPromptSignInPlan(null);
        if (statusModalsEnabled) {
          setPaymentStatus({
            kind,
            plan: nextPlan && nextPlan !== 'free' ? nextPlan : undefined,
            seats: updated?.seats,
            expiresAt: updated?.expiresAt ?? undefined
          });
        }
      } else {
        if (result.canMove) {
          setMovePrompt(result.error ?? 'Device mismatch');
        } else {
          setMovePrompt(null);
        }
        toast.error('Activation failed', result.error ?? 'Invalid token.');
      }
    } finally {
      setActivating(false);
    }
  }

  const handleBuy = (planId: PlanId) => {
    const planRank = PLAN_RANK[planId] ?? 0;
    if (isPaidActive && planRank <= activeRank) return;
    if (checkoutBusyPlan) return;
    const plan = PLANS.find((p) => p.id === planId);
    const planName = plan?.name ?? planId;
    const amountInr = plan
      ? interval === 'annual'
        ? plan.annualPrice
        : plan.monthlyPrice
      : undefined;
    const url = getPaymentUrl(planId, interval);
    if (url) {
      guardOnlineAction(
        {
          actionLabel: `${isPaidActive ? 'Upgrade' : 'Purchase'} ${planName} via Razorpay`,
          customNote:
            'Online payment requires an active internet connection. Already received a signed license key? Paste it below to activate completely offline.',
          showOfflineKeyHint: true,
          onOpenOfflineKey: focusLicenseInput
        },
        () => {
          if (authConfigured && !accountSession && promptSignInPlan !== planId) {
            setPromptSignInPlan(planId);
            document.getElementById('account-checkout-card')?.scrollIntoView({ behavior: 'smooth' });
            return;
          }
          void trackEvent('purchase_started', { plan: planId, interval });
          setCheckoutBusyPlan(planId);
          window.open(url, '_blank', 'noopener,noreferrer');
          if (statusModalsEnabled) {
            setPaymentStatus({
              kind: 'checkout_opened',
              plan: planId,
              amountInr,
              onPasteKey: focusLicenseInput
            });
          }
          toast.info(
            'Opening Razorpay checkout',
            'Complete payment in the new tab. Return here to auto-activate or paste your offline license key.'
          );
          clearCheckoutTimer();
          checkoutTimerRef.current = window.setTimeout(() => {
            checkoutTimerRef.current = null;
            setCheckoutBusyPlan(null);
          }, 2500);
        }
      );
    } else {
      const supportUrl = getWhatsAppBuyUrl(plan?.name, interval);
      const openSupport = () => {
        void trackEvent('purchase_started', { plan: planId, interval, channel: 'whatsapp' });
        window.open(supportUrl, '_blank', 'noopener,noreferrer');
      };
      if (supportUrl.startsWith('https://')) {
        guardOnlineAction(
          {
            actionLabel: `Open checkout support for ${planName}`,
            showOfflineKeyHint: true,
            onOpenOfflineKey: focusLicenseInput
          },
          openSupport
        );
      } else {
        openSupport();
      }
    }
  };

  return (
    <div className="space-y-6 pb-28">
      <PageHeader
        icon={IndianRupee}
        kicker="MODULE D"
        title="Seller Protection Plans"
        subtitle={
          hasAnyPaymentLink
            ? 'Plans for Indian marketplace sellers · Direct Razorpay checkout · Verified offline with zero server downtime.'
            : 'Plans for Indian marketplace sellers · Verified WhatsApp checkout · Instant offline license key.'
        }
      />

      {/* Current license status — compact on Free tier so plans stay above the fold */}
      {license.plan === 'free' ? (
        <div
          className={cn(
            'flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between',
            isExpired
              ? 'border-danger-500/40 bg-danger-500/10'
              : 'border-warn-500/35 bg-warn-500/10'
          )}
        >
          <div className="flex min-w-0 items-start gap-3">
            <span
              className={cn(
                'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border',
                isExpired
                  ? 'border-danger-500/40 bg-danger-500/15 text-danger-300'
                  : 'border-warn-500/35 bg-warn-500/15 text-warn-300'
              )}
            >
              {isExpired ? (
                <AlertTriangle className="h-4.5 w-4.5" />
              ) : (
                <ShieldCheck className="h-4.5 w-4.5" />
              )}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-white">
                  {license.subscriptionStatus === 'revoked'
                    ? 'License revoked'
                    : isExpired
                      ? 'License expired'
                      : 'No paid license active'}
                </span>
                <Badge tone={isExpired ? 'danger' : 'warn'}>
                  {isExpired ? 'Free Tier Limits Active' : 'Free Tier'}
                </Badge>
              </div>
              <p className="mt-0.5 text-xs leading-snug text-slate-300">
                {license.subscriptionStatus === 'revoked'
                  ? 'This workstation license was revoked and reverted to Free Tier limits. Contact support or activate a new key below. Your Vault videos stay safe.'
                  : isExpired
                    ? 'Your paid license has expired and reverted to Free Tier limits. Renew below or paste a new key to restore Pro tools. Your Vault videos stay safe.'
                    : `Unlimited standard labels & ${FREE_TIER_LIMITS.videosPerDay} videos/day free. Upgrade below to stop losing money on rejected returns.`}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 pl-12 sm:pl-0">
            <Button
              variant="secondary"
              size="sm"
              icon={KeyRound}
              onClick={focusLicenseInput}
              className="min-h-[40px]"
            >
              Enter license key
            </Button>
          </div>
        </div>
      ) : (
        <Card className="p-5">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-proof-500/30 bg-proof-500/12 text-proof-300">
              <BadgeCheck className="h-6 w-6" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-lg font-bold text-white">
                  {currentPlan ? currentPlan.name : 'Paid License'}
                </span>
                {import.meta.env.DEV && license.demo && <Badge tone="warn">DEMO LICENSE</Badge>}

                {isPaymentFailed && (
                  <Badge tone="danger">payment failed, update your payment method</Badge>
                )}

                {isExpired && <Badge tone="danger">expired, features limited</Badge>}

                {!isExpired &&
                  !isPaymentFailed &&
                  isRenewing &&
                  (license.renewsAt || license.expiresAt) && (
                    <Badge tone="proof">
                      renews on {formatISTShort(license.renewsAt ?? license.expiresAt!)}
                    </Badge>
                  )}

                {!isExpired && !isPaymentFailed && !isRenewing && license.expiresAt && (
                  <Badge tone="outline">expires {formatISTShort(license.expiresAt)}</Badge>
                )}
              </div>

              {isPaymentFailed && (
                <div className="mt-2 flex items-center gap-2 rounded-lg border border-danger-500/40 bg-danger-500/10 px-3 py-2 text-xs text-danger-300">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-danger-400" />
                  <span>
                    <strong>payment failed, update your payment method:</strong> Your recurring
                    subscription charge could not be processed. Please update your UPI Autopay /
                    Card details to avoid cancellation.
                  </span>
                </div>
              )}

              {isExpired && (
                <div className="mt-2 flex items-center gap-2 rounded-lg border border-warn-500/40 bg-warn-500/10 px-3 py-2 text-xs text-warn-300">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-warn-400" />
                  <span>
                    <strong>expired, features limited:</strong> Your paid license and 3-day grace
                    period have expired. Daily quotas have reverted to the Free tier (unlimited
                    standard labels &amp; {FREE_TIER_LIMITS.videosPerDay} videos/day). Pro tools
                    remain locked until renewed.
                  </span>
                </div>
              )}

              <div className="mt-0.5 text-xs text-slate-400">
                {license.seats} workstation seat{license.seats > 1 ? 's' : ''} · activated{' '}
                {license.activatedAt ? formatISTShort(license.activatedAt) : '—'}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                icon={Fingerprint}
                onClick={() =>
                  void getDeviceFingerprint().then((fp) => {
                    setFingerprint(fp);
                    void navigator.clipboard?.writeText(fp).catch(() => undefined);
                    toast.info('Device fingerprint copied', truncate(fp, 24));
                  })
                }
              >
                Fingerprint
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  void deactivateLicense().then(() => toast.info('License deactivated on this PC'))
                }
              >
                Deactivate
              </Button>
            </div>
          </div>
          {fingerprint && (
            <div className="mt-3 break-all rounded-lg border border-line bg-ink-950/70 p-3 font-mono text-[11px] text-slate-500">
              {fingerprint}
            </div>
          )}
        </Card>
      )}

      {/* ROI & Trust Callout Banner */}
      <Card className="border-proof-500/30 bg-proof-500/10 p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-proof-500/20 text-proof-300">
            <Receipt className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-display text-sm font-bold text-white">
              The Math: How {BRAND.name} Pays for Itself on Day 1
            </div>
            <div className="mt-1 text-xs text-slate-300 leading-relaxed">
              In Indian e-commerce, a single rejected return on Meesho SAFE, Flipkart SPF, or Amazon
              SAFE-T costs you ₹400 to ₹1,500. ClaimRadar Pro costs just{' '}
              <strong className="text-proof-300">₹12/day</strong>. Saves each packing video named by
              AWB in your own folder so your team has clear evidence ready for marketplace claims.
            </div>
          </div>
          {import.meta.env.VITE_GST_INVOICING_ENABLED === 'true' && (
            <div className="flex shrink-0 items-center gap-2">
              <Badge tone="proof" className="px-3 py-1 text-xs">
                18% GST Input Credit Available
              </Badge>
            </div>
          )}
        </div>
      </Card>

      {/* Billing Interval Switcher */}
      <div className="flex flex-col items-center justify-center gap-2 pt-2">
        <div className="inline-flex w-full max-w-md flex-col rounded-xl border border-line bg-ink-900/90 p-1 sm:w-auto sm:max-w-none sm:flex-row">
          <button
            type="button"
            onClick={() => setInterval('monthly')}
            className={cn(
              'whitespace-nowrap rounded-lg px-5 py-2 text-xs font-semibold transition-colors',
              interval === 'monthly'
                ? 'bg-ink-800 text-white shadow-sm ring-1 ring-line-bright'
                : 'text-slate-400 hover:text-slate-200'
            )}
          >
            Monthly Billing
          </button>
          <button
            type="button"
            onClick={() => setInterval('annual')}
            className={cn(
              'relative flex flex-wrap items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors sm:flex-nowrap sm:px-5',
              interval === 'annual'
                ? 'bg-proof-500/25 text-proof-700 dark:text-white shadow-sm ring-1 ring-proof-400/60'
                : 'text-slate-400 hover:text-slate-200'
            )}
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-proof-400" />
            <span className="whitespace-nowrap">Annual Pass</span>
            <span className="whitespace-nowrap rounded bg-proof-600 px-1.5 py-0.5 text-[11px] font-bold text-on-accent shadow-xs">
              SAVE UP TO 40%
            </span>
          </button>
        </div>
        <div className="text-xs text-slate-400">
          {interval === 'annual' ? (
            <span className="text-proof-300">
              Annual payment collects full 1-year access with no monthly card deductions
            </span>
          ) : (
            <span>
              {subscriptionsUnlocked
                ? 'Recurring monthly payment via UPI Autopay · Cancel anytime with 1 click'
                : '30-day pass · renew anytime'}
            </span>
          )}
        </div>
      </div>

      {isPaidActive && (
        <div
          className="flex items-start gap-2.5 rounded-xl border border-proof-500/35 bg-proof-500/10 px-4 py-3 text-xs text-proof-200"
          data-testid="pricing-no-double-pay-notice"
        >
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-proof-400" aria-hidden="true" />
          <span>
            {activeRank >= PLAN_RANK.warehouse
              ? t('tier.highestPlanDesc')
              : t('tier.noDoublePayNotice', {
                  current: currentPlan?.name ?? license.plan
                })}
          </span>
        </div>
      )}

      {/* Plans Grid */}
      <div id="plans-grid" className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {PLANS.map((plan) => {
          const planRank = PLAN_RANK[plan.id] ?? 0;
          const owned = isPaidActive && license.plan === plan.id;
          const alreadyIncluded = isPaidActive && activeRank > planRank;
          const isLockedOut = owned || alreadyIncluded;
          const displayPrice = interval === 'annual' ? plan.annualPrice : plan.monthlyPrice;
          const monthlyEquiv =
            interval === 'annual' ? Math.round(plan.annualPrice / 12) : plan.monthlyPrice;

          return (
            <Card
              key={plan.id}
              hover={!isLockedOut}
              glow={!isLockedOut && plan.best}
              data-testid={`pricing-plan-card-${plan.id}`}
              className={cn(
                'relative flex flex-col p-6 transition-opacity',
                isLockedOut
                  ? 'opacity-65 saturate-50 border-line/60 bg-ink-900/50'
                  : plan.best
                    ? 'card-specular border-proof-500/60 bg-ink-850/85 ring-1 ring-proof-400/20'
                    : 'border-line'
              )}
            >
              {(owned || alreadyIncluded || plan.tag) && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <Badge
                    tone={owned ? 'proof' : alreadyIncluded ? 'outline' : 'proof'}
                    className={cn(
                      'px-3 py-1 text-[11px] font-bold',
                      !alreadyIncluded && 'border-proof-400/60 bg-proof-500/30'
                    )}
                  >
                    {owned
                      ? t('tier.currentBadge')
                      : alreadyIncluded
                        ? t('tier.alreadyPurchasedBadge')
                        : plan.tag}
                  </Badge>
                </div>
              )}
              <div className="flex items-center gap-2">
                {plan.id === 'warehouse' ? (
                  <MonitorSmartphone className="h-4.5 w-4.5 text-info-300" />
                ) : plan.id === 'claimradar' ? (
                  <Radar className="h-4.5 w-4.5 text-proof-300" />
                ) : (
                  <ScanBarcode className="h-4.5 w-4.5 text-proof-300" />
                )}
                <div className="font-display text-lg font-bold text-white">{plan.name}</div>
              </div>

              <div className="mt-4">
                <div className="flex items-baseline gap-2">
                  <div className="font-display text-4xl font-bold text-white">
                    {formatRupees(displayPrice)}
                  </div>
                  <span className="text-xs text-slate-400">
                    / {interval === 'annual' ? 'year' : 'month'}
                  </span>
                  {interval === 'annual' && plan.annualStrike && (
                    <div className="ml-auto font-mono text-sm text-slate-500 line-through">
                      {formatRupees(plan.annualStrike)}
                    </div>
                  )}
                </div>

                {interval === 'annual' ? (
                  <div className="mt-1 flex items-center justify-between text-xs font-medium text-success-300">
                    <span>
                      Just ₹{monthlyEquiv}/mo · ₹{plan.dailyAnnualCost}/day
                    </span>
                    <span className="rounded border border-warn-500/35 bg-warn-500/15 px-1.5 py-0.5 text-[11px] font-bold text-warn-300">
                      Save {plan.annualSavingsPercent}%
                    </span>
                  </div>
                ) : (
                  <div className="mt-1 text-xs text-slate-400">
                    {subscriptionsUnlocked
                      ? 'Billed monthly via UPI Autopay'
                      : '30-day pass · renew anytime'}
                  </div>
                )}
              </div>

              <div className="mt-3 text-[11px] tracking-normal text-slate-500 border-t border-line/60 pt-3">
                {plan.id === 'warehouse'
                  ? '3 workstation seats included'
                  : '1 workstation seat · offline verified'}
              </div>

              <ul className="mt-4 flex-1 space-y-2.5">
                {plan.features.map((f) => (
                  <li
                    key={f}
                    className="flex items-start gap-2 text-xs leading-relaxed text-slate-300"
                  >
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success-400" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>

              {owned ? (
                <Button
                  variant="secondary"
                  size="lg"
                  className="mt-6 w-full"
                  disabled
                  icon={BadgeCheck}
                >
                  {t('tier.currentActive')}
                </Button>
              ) : alreadyIncluded ? (
                <Button
                  variant="secondary"
                  size="lg"
                  className="mt-6 w-full"
                  disabled
                  icon={Check}
                >
                  {t('tier.alreadyIncluded')}
                </Button>
              ) : getPaymentUrl(plan.id, interval) ? (
                <Button
                  variant={plan.best ? 'primary' : 'secondary'}
                  size="lg"
                  className="mt-6 w-full"
                  icon={ExternalLink}
                  loading={checkoutBusyPlan === plan.id}
                  disabled={Boolean(checkoutBusyPlan)}
                  onClick={() => handleBuy(plan.id)}
                >
                  {isPaidActive
                    ? t('tier.upgradeTo', { plan: plan.name })
                    : t('tier.buyPlan', { plan: plan.name })}
                </Button>
              ) : (() => {
                const supportUrl = getWhatsAppBuyUrl(plan.name, interval);
                const isExternal = supportUrl.startsWith('https://');
                return (
                <a
                  href={supportUrl}
                  target={isExternal ? '_blank' : undefined}
                  rel={isExternal ? 'noopener noreferrer' : undefined}
                  onClick={(e) => {
                    if (isExternal) {
                      e.preventDefault();
                      guardOnlineAction(
                        {
                          actionLabel: `Open checkout support for ${plan.name}`,
                          showOfflineKeyHint: true,
                          onOpenOfflineKey: focusLicenseInput
                        },
                        () => {
                          void trackEvent('purchase_started', {
                            plan: plan.id,
                            interval,
                            channel: 'whatsapp'
                          });
                          window.open(supportUrl, '_blank', 'noopener,noreferrer');
                        }
                      );
                      return;
                    }
                    void trackEvent('purchase_started', { plan: plan.id, interval, channel: 'whatsapp' });
                  }}
                  className={cn(
                    'mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors',
                    plan.best
                      ? 'bg-proof-500 text-on-accent shadow-sm hover:bg-proof-600'
                      : 'border border-line-bright bg-ink-800 text-slate-200 hover:bg-ink-750 hover:text-white'
                  )}
                >
                  <ExternalLink className="h-4 w-4" />
                  <span>Contact support to buy</span>
                </a>
                );
              })()}
            </Card>
          );
        })}
      </div>

      {/* Detailed Feature Comparison */}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4">
          <span className="font-display text-base font-bold text-white">
            Complete Feature Comparison
          </span>
          <span className="text-[11px] font-medium text-info-300 md:hidden">
            Swipe to compare all 4 plans →
          </span>
        </div>
        <div
          className="relative overflow-x-auto focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-proof-500"
          role="region"
          tabIndex={0}
          aria-label="Complete Feature Comparison"
        >
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs tracking-normal text-slate-500">
                <th className="sticky left-0 z-10 bg-ink-900 px-4 py-3">Feature</th>
                <th className="px-4 py-3">Free Tier</th>
                <th className="px-4 py-3 text-info-300">Starter</th>
                <th className="px-4 py-3 text-proof-300">ClaimRadar Pro ★</th>
                <th className="px-4 py-3 text-success-300">Warehouse 3-Pack</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/60">
              {COMPARISON.map((row) => (
                <tr key={row.feature} className="transition-colors hover:bg-ink-850/60">
                  <td className="sticky left-0 z-10 bg-ink-900 px-4 py-3 text-xs font-medium text-slate-200">
                    {row.feature}
                  </td>
                  {[row.free, row.starter, row.pro, row.warehouse].map((cell, i) => (
                    <td
                      key={i}
                      className={cn(
                        'px-4 py-3 text-xs',
                        cell.includes('✓')
                          ? 'text-success-300'
                          : cell === '—'
                            ? 'text-slate-600'
                            : 'text-slate-300'
                      )}
                    >
                      {cell === '✓' ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : cell === '—' ? (
                        <X className="h-3.5 w-3.5" />
                      ) : (
                        cell
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Optional Paid Account Sign-In & Auto-Activation (hidden when Supabase env unset) */}
      {authConfigured && (
        <div id="account-checkout-card">
          <Card className="p-5">
            <AccountPanel
              variant="checkout"
              onSessionChange={(s) => {
                setAccountSession(s);
                if (s) setPromptSignInPlan(null);
              }}
            />
            {promptSignInPlan &&
              !accountSession &&
              !(isPaidActive && (PLAN_RANK[promptSignInPlan] ?? 0) <= activeRank) && (
              <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={ExternalLink}
                  loading={checkoutBusyPlan === promptSignInPlan}
                  disabled={Boolean(checkoutBusyPlan)}
                  onClick={() => {
                    if (checkoutBusyPlan) return;
                    const planObj = PLANS.find((p) => p.id === promptSignInPlan);
                    const amountInr = planObj
                      ? interval === 'annual'
                        ? planObj.annualPrice
                        : planObj.monthlyPrice
                      : undefined;
                    const url = getPaymentUrl(promptSignInPlan, interval);
                    if (!url) return;
                    guardOnlineAction(
                      {
                        actionLabel: 'Continue to Razorpay checkout',
                        showOfflineKeyHint: true,
                        onOpenOfflineKey: focusLicenseInput
                      },
                      () => {
                        void trackEvent('purchase_started', {
                          plan: promptSignInPlan,
                          interval
                        });
                        setCheckoutBusyPlan(promptSignInPlan);
                        window.open(url, '_blank', 'noopener,noreferrer');
                        if (statusModalsEnabled) {
                          setPaymentStatus({
                            kind: 'checkout_opened',
                            plan: promptSignInPlan,
                            amountInr,
                            onPasteKey: focusLicenseInput
                          });
                        }
                        clearCheckoutTimer();
                        checkoutTimerRef.current = window.setTimeout(() => {
                          checkoutTimerRef.current = null;
                          setCheckoutBusyPlan(null);
                        }, 2500);
                      }
                    );
                  }}
                >
                  {t('account.continueWithoutSignIn')}
                </Button>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Token activation card */}
      <Card className="p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-proof-500/25 bg-proof-500/12 text-proof-300">
            <KeyRound className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-display text-base font-bold text-white">Enter License Key</div>
            <div className="mt-0.5 text-xs text-slate-400">
              Completed payment via Razorpay? Paste your signed license key below. It is verified
              cryptographically on your device without needing internet access.
            </div>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <input
                value={token}
                onChange={(e) => {
                  setToken(e.target.value);
                  if (movePrompt) setMovePrompt(null);
                }}
                placeholder="eyJhbGciOiJFUzI1NiIs…"
                className="glass-soft min-w-0 flex-1 px-3 py-2.5 font-mono text-xs text-slate-200 placeholder:text-slate-600 focus:border-proof-500/50 focus:outline-none"
              />
              <Button
                variant="primary"
                loading={activating}
                onClick={() => void activate()}
                disabled={!token.trim()}
              >
                Activate License
              </Button>
            </div>

            {movePrompt && (
              <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-warn-500/40 bg-warn-500/10 p-3.5 text-xs text-warn-200">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-warn-400" />
                  <span>{movePrompt}</span>
                </div>
                <Button
                  variant="primary"
                  size="sm"
                  loading={activating}
                  onClick={() => void activate({ moveDevice: true })}
                >
                  Move license to this device
                </Button>
              </div>
            )}
            {import.meta.env.DEV && (
              <button
                type="button"
                onClick={() => {
                  if (activateDemoPlan) {
                    void activateDemoPlan('claimradar').then(() =>
                      toast.info('Demo license activated', 'All Pro features unlocked for testing.')
                    );
                  }
                }}
                className="mt-3 text-xs text-slate-500 underline-offset-2 transition-colors hover:text-slate-300 hover:underline"
              >
                Or activate a demo license for testing
              </button>
            )}
          </div>
        </div>
      </Card>
      <PaymentStatusModal
        state={paymentStatus}
        onClose={() => setPaymentStatus(null)}
      />
    </div>
  );
}

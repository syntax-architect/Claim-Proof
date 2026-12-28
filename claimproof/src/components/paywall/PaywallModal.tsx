/* PaywallModal — Simplified launch checkout surface for the SABOOT Suite.
 * Flow:
 * 1. Pick interval & plan (single source of truth: src/config/plans.ts).
 * 2. "Buy" button opens Razorpay Payment Link in a new tab.
 * 3. Customer receives license key and enters it in the "Enter license key" box.
 * 4. Verified on-device by licenseService (ES256, offline) with soft device binding.
 */

import { m } from 'framer-motion';
import { BRAND } from '../../config/brand';
import {
  AlertTriangle,
  Check,
  Crop,
  ExternalLink,
  KeyRound,
  Radar,
  Receipt,
  ShieldCheck,
  Sparkles,
  Star,
  Warehouse,
  type LucideIcon
} from 'lucide-react';
import { useEffect, useRef, useState, type JSX } from 'react';
import { usePaywall } from '../../providers/PaywallProvider';
import { useOfflineAction } from '../../providers/OfflineActionProvider';
import {
  activateDemoPlan,
  getLicenseState,
  useLicense,
  verifyAndActivateToken
} from '../../services/licenseService';
import { cn, formatRupees } from '../../lib/utils';
import { getPaymentUrl, PLAN_RANK, PLANS } from '../../config/plans';
import { isSubscriptionsUnlocked } from '../../config/subscriptionConfig';
import { isFeatureEnabled } from '../../config/featureFlags';
import { getWhatsAppBuyUrl } from '../../config/support';
import { trackEvent } from '../../services/telemetry';
import { useI18n } from '../../lib/i18n';
import { Badge, Button, Field, Modal, useToast } from '../ui';
import { AccountPanel } from '../account/AccountPanel';
import { isAccountAuthConfigured } from '../../services/accountAuthService';
import { PaymentStatusModal, type PaymentStatusState } from './PaymentStatusModal';
import type { Session } from '@supabase/supabase-js';
import type { BillingInterval, PlanId } from '../../types';

const PLAN_ICONS: Record<PlanId, LucideIcon> = {
  starter: Crop,
  claimradar: Radar,
  warehouse: Warehouse
};

export function PaywallModal(): JSX.Element {
  const ctx = usePaywall();
  const license = useLicense();
  const { guardOnlineAction } = useOfflineAction();
  const { t } = useI18n();
  const toast = useToast();

  const tierGuardEnabled = isFeatureEnabled('tierUpgradeGuard');
  const statusModalsEnabled = isFeatureEnabled('paymentStatusModals');
  const isPaidActive =
    tierGuardEnabled &&
    license.plan !== 'free' &&
    !license.demo &&
    !(license.expiresAt && Date.now() > license.expiresAt) &&
    license.subscriptionStatus !== 'expired' &&
    license.subscriptionStatus !== 'revoked';
  const activeRank = isPaidActive ? (PLAN_RANK[license.plan] ?? 0) : 0;

  const firstUpgradePlan = PLANS.find((p) => PLAN_RANK[p.id] > activeRank)?.id ?? 'warehouse';
  const isHighestPlan = isPaidActive && activeRank >= PLAN_RANK.warehouse;

  const resolveSelectablePlan = (requested?: PlanId): PlanId => {
    if (!isPaidActive) return requested ?? 'claimradar';
    if (requested && PLAN_RANK[requested] > activeRank) return requested;
    return firstUpgradePlan;
  };

  const [interval, setInterval] = useState<BillingInterval>('annual');
  const [selected, setSelected] = useState<PlanId>(() => resolveSelectablePlan(ctx.request?.plan));
  const [token, setToken] = useState('');
  const [activating, setActivating] = useState(false);
  const [movePrompt, setMovePrompt] = useState<string | null>(null);
  const [accountSession, setAccountSession] = useState<Session | null>(null);
  const [showSignInPrompt, setShowSignInPrompt] = useState(false);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const checkoutTimerRef = useRef<number | null>(null);
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatusState | null>(null);
  const authConfigured = isAccountAuthConfigured();

  const clearCheckoutTimer = () => {
    if (checkoutTimerRef.current !== null) {
      window.clearTimeout(checkoutTimerRef.current);
      checkoutTimerRef.current = null;
    }
  };

  useEffect(() => clearCheckoutTimer, []);

  // A module can request a specific plan when raising the paywall,
  // but never pre-select a plan already owned or outranked by the active license.
  useEffect(() => {
    if (ctx.open) {
      setSelected(resolveSelectablePlan(ctx.request?.plan));
      setCheckoutBusy(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.open, ctx.request, activeRank, isPaidActive]);

  // Track paywall view
  useEffect(() => {
    if (ctx.open && !isHighestPlan) {
      void trackEvent('paywall_viewed', { plan: selected, interval });
    }
  }, [ctx.open, selected, interval, isHighestPlan]);

  // Clear sensitive transient state between openings.
  useEffect(() => {
    if (!ctx.open) {
      setToken('');
      setActivating(false);
      setMovePrompt(null);
      setShowSignInPrompt(false);
      setCheckoutBusy(false);
      clearCheckoutTimer();
    }
  }, [ctx.open]);

  const selectedPlan = PLANS.find((p) => p.id === selected) ?? PLANS[1];
  const selectedRank = PLAN_RANK[selectedPlan.id] ?? 0;
  const selectedIsLockedByActive = isPaidActive && selectedRank <= activeRank;
  const payableAmount =
    interval === 'annual' ? selectedPlan.annualPrice : selectedPlan.monthlyPrice;

  const paymentUrl = getPaymentUrl(selected, interval);
  const whatsappUrl = getWhatsAppBuyUrl(selectedPlan.name, interval);
  const subscriptionsUnlocked = isSubscriptionsUnlocked(0);
  const monthlyPassLabel = subscriptionsUnlocked
    ? 'Recurring monthly billing · cancel anytime'
    : '30-day pass · renew anytime';

  const focusLicenseInput = () => {
    const el = document.querySelector<HTMLInputElement>('input[aria-label="License key"]');
    el?.focus();
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleBuy = () => {
    if (selectedIsLockedByActive || isHighestPlan || checkoutBusy) return;
    if (!paymentUrl) {
      const openSupport = () => {
        void trackEvent('purchase_started', { plan: selected, interval, channel: 'whatsapp' });
        window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
      };
      if (whatsappUrl.startsWith('https://')) {
        guardOnlineAction(
          {
            actionLabel: `Open checkout support for ${selectedPlan.name}`,
            showOfflineKeyHint: true,
            onOpenOfflineKey: focusLicenseInput
          },
          openSupport
        );
      } else {
        openSupport();
      }
      return;
    }

    const startCheckout = () => {
      if (authConfigured && !accountSession && !showSignInPrompt) {
        setShowSignInPrompt(true);
        return;
      }
      setCheckoutBusy(true);
      void trackEvent('purchase_started', { plan: selected, interval });
      window.open(paymentUrl, '_blank', 'noopener,noreferrer');
      if (statusModalsEnabled) {
        setPaymentStatus({
          kind: 'checkout_opened',
          plan: selectedPlan.id,
          amountInr: payableAmount,
          onPasteKey: focusLicenseInput
        });
      }
      toast.info(
        'Razorpay checkout opened',
        'Complete payment in the new tab. Return here to auto-activate or paste your offline license key.'
      );
      clearCheckoutTimer();
      checkoutTimerRef.current = window.setTimeout(() => {
        checkoutTimerRef.current = null;
        setCheckoutBusy(false);
      }, 2500);
    };

    guardOnlineAction(
      {
        actionLabel: `${isPaidActive ? 'Upgrade' : 'Purchase'} ${selectedPlan.name} via Razorpay`,
        customNote:
          'Online payment requires an active internet connection. Already received a signed license key? Paste it below to activate completely offline.',
        showOfflineKeyHint: true,
        onOpenOfflineKey: focusLicenseInput
      },
      startCheckout
    );
  };

  const activate = async (opts?: { moveDevice?: boolean }) => {
    if (activating) return;
    const tKey = token.trim();
    if (!tKey) {
      toast.warn('Enter license key', 'Paste the key you received after completing payment.');
      return;
    }
    const previousRank = activeRank;
    setActivating(true);
    try {
      const res = await verifyAndActivateToken(tKey, opts);
      if (res.ok) {
        const updated = await getLicenseState().catch(() => null);
        const nextPlan = updated?.plan;
        const nextRank = nextPlan ? (PLAN_RANK[nextPlan] ?? 0) : 0;
        const kind = opts?.moveDevice
          ? 'moved'
          : previousRank > 0 && nextRank > previousRank
            ? 'upgraded'
            : 'activated';
        toast.success(
          opts?.moveDevice ? 'License moved to this device' : 'License activated successfully!'
        );
        ctx.closePaywall();
        if (statusModalsEnabled) {
          setPaymentStatus({
            kind,
            plan: nextPlan && nextPlan !== 'free' ? nextPlan : selected,
            seats: updated?.seats,
            expiresAt: updated?.expiresAt ?? undefined
          });
        }
      } else {
        if (res.canMove) {
          setMovePrompt(res.error ?? 'Device mismatch');
        } else {
          setMovePrompt(null);
        }
        toast.error('Activation failed', res.error ?? 'Invalid license token');
      }
    } catch {
      toast.error('Activation failed', 'The token could not be verified on this device.');
    } finally {
      setActivating(false);
    }
  };

  // Testing path — clearly labeled, activates a local demo license without payment (DEV ONLY).
  const startDemo = async () => {
    if (!import.meta.env.DEV || !activateDemoPlan) return;
    try {
      await activateDemoPlan(selected);
      toast.info('Demo license activated');
      ctx.closePaywall();
    } catch {
      toast.error('Demo activation failed');
    }
  };

  let devDemoSection: React.ReactNode = null;
  if (import.meta.env.DEV) {
    devDemoSection = (
      <div className="flex items-center gap-2.5">
        <Badge tone="outline">TEST ONLY</Badge>
        <button
          type="button"
          onClick={startDemo}
          className="text-xs text-slate-500 underline decoration-line-bright underline-offset-4 transition-colors hover:text-proof-300"
        >
          Try without paying (demo license)
        </button>
      </div>
    );
  }

  return (
    <>
    <Modal
      open={ctx.open}
      onClose={ctx.closePaywall}
      icon={ShieldCheck}
      title={`Unlock ${BRAND.name} Suite`}
      subtitle={
        paymentUrl
          ? 'Designed for Indian marketplace sellers · Direct Razorpay checkout · Verified offline with zero server downtime'
          : 'Designed for Indian marketplace sellers · Verified WhatsApp checkout · Instant offline license key'
      }
      width="xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-proof-400" />
            Offline-first: your license is verified on-device via an ES256 signature. No account
            required.
          </div>
          {devDemoSection}
        </div>
      }
    >
      {ctx.request?.reason && (
        <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-warn-500/30 bg-warn-500/10 px-4 py-3 text-sm text-warn-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{ctx.request.reason}</span>
        </div>
      )}

      {/* ── Billing interval toggle ── */}
      <div className="mb-4 flex flex-col items-center justify-center gap-2 sm:flex-row">
        <div className="inline-flex rounded-xl border border-line bg-ink-900/80 p-1">
          <button
            type="button"
            onClick={() => setInterval('monthly')}
            className={cn(
              'rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors',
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
              'relative flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors',
              interval === 'annual'
                ? 'bg-proof-500/20 text-proof-200 shadow-sm ring-1 ring-proof-400/50'
                : 'text-slate-400 hover:text-slate-200'
            )}
          >
            <Sparkles className="h-3.5 w-3.5 text-proof-400" />
            <span>Annual Pass</span>
            <span className="rounded bg-proof-500/30 px-1.5 py-0.5 text-[11px] font-bold text-proof-300">
              SAVE UP TO 40%
            </span>
          </button>
        </div>
        <div className="text-center text-xs text-slate-400">
          {interval === 'annual' ? (
            <span className="inline-flex items-center gap-1.5 text-proof-300 font-medium">
              <Star className="h-3.5 w-3.5" aria-hidden="true" />
              Best value for Indian sellers: 4 months free + instant offline license key
            </span>
          ) : (
            <span>{monthlyPassLabel}</span>
          )}
        </div>
      </div>

      {/* ── Value anchor banner ── */}
      <div className="mb-4 flex items-center gap-3 rounded-xl border border-proof-500/20 bg-proof-500/5 px-4 py-2.5 text-xs text-slate-300">
        <Receipt className="h-4 w-4 shrink-0 text-proof-400" />
        <div className="flex-1">
          <strong className="text-white">One recovered return covers your entire cost:</strong>{' '}
          Recovering just one ₹500–₹1,200 wrongful return on Meesho, Flipkart, or Amazon pays for
          months of {BRAND.name}!
        </div>
        {import.meta.env.VITE_GST_INVOICING_ENABLED === 'true' && (
          <Badge tone="proof" className="shrink-0 text-[11px]">
            18% GST ITC Available
          </Badge>
        )}
      </div>

      {isPaidActive && (
        <div
          className="mb-4 flex items-start gap-2.5 rounded-xl border border-proof-500/35 bg-proof-500/10 px-4 py-3 text-xs text-proof-200"
          data-testid="paywall-no-double-pay-notice"
        >
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-proof-400" aria-hidden="true" />
          <span>
            {isHighestPlan
              ? t('tier.highestPlanDesc')
              : t('tier.noDoublePayNotice', {
                  current: PLANS.find((p) => p.id === license.plan)?.name ?? license.plan
                })}
          </span>
        </div>
      )}

      {/* ── Plan cards ── */}
      <div className="grid gap-4 pt-1 md:grid-cols-3">
        {PLANS.map((plan) => {
          const planRank = PLAN_RANK[plan.id] ?? 0;
          const isCurrent = isPaidActive && license.plan === plan.id;
          const isIncluded = isPaidActive && activeRank > planRank;
          const isDisabled = isCurrent || isIncluded;
          const isSelected = !isDisabled && plan.id === selected;
          const displayPrice = interval === 'annual' ? plan.annualPrice : plan.monthlyPrice;
          const strikePrice = interval === 'annual' ? plan.annualStrike : undefined;
          const monthlyEquivalent =
            interval === 'annual' ? Math.round(plan.annualPrice / 12) : plan.monthlyPrice;
          const Icon = PLAN_ICONS[plan.id] ?? Crop;

          return (
            <button
              key={plan.id}
              type="button"
              disabled={isDisabled}
              aria-pressed={isDisabled ? undefined : isSelected}
              aria-disabled={isDisabled || undefined}
              data-testid={`paywall-plan-card-${plan.id}`}
              onClick={() => {
                if (!isDisabled) setSelected(plan.id);
              }}
              className={cn(
                'glass group relative flex flex-col p-5 text-left transition-colors duration-200',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-proof-500/60',
                isDisabled
                  ? 'cursor-not-allowed opacity-55 saturate-50 border-line/60 bg-ink-900/60'
                  : 'hover:-translate-y-0.5',
                !isDisabled &&
                  plan.best &&
                  'md:-translate-y-1.5 md:shadow-[0_18px_44px_-22px_color-mix(in_srgb,var(--cp-accentsolid)_55%,transparent)]',
                isSelected
                  ? 'ring-2 ring-proof-400/80 bg-ink-850/90'
                  : !isDisabled && plan.best
                    ? 'ring-1 ring-proof-500/50'
                    : ''
              )}
            >
              {(isCurrent || isIncluded || plan.tag) && (
                <div className="absolute -top-2.5 left-1/2 -translate-x-1/2">
                  <Badge
                    tone={isCurrent ? 'proof' : isIncluded ? 'outline' : 'proof'}
                    className="uppercase tracking-[0.14em]"
                  >
                    {isCurrent
                      ? t('tier.currentBadge')
                      : isIncluded
                        ? t('tier.alreadyPurchasedBadge')
                        : plan.tag}
                  </Badge>
                </div>
              )}
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-ink-800 text-proof-300">
                  <Icon className="h-4.5 w-4.5" />
                </div>
                <div className="font-display text-[15px] font-bold leading-tight text-white">
                  {plan.name}
                </div>
              </div>
              <div className="mt-2 min-h-[2.5rem] text-xs leading-relaxed text-slate-400">
                {plan.tagline}
              </div>

              <div className="mt-3">
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="font-mono text-2xl font-bold text-white mono-tabular">
                    {formatRupees(displayPrice)}
                  </span>
                  <span className="text-xs text-slate-400 font-sans">
                    / {interval === 'annual' ? 'year' : 'month'}
                  </span>
                  {strikePrice && (
                    <span className="font-mono text-xs text-slate-500 line-through mono-tabular ml-auto">
                      {formatRupees(strikePrice)}
                    </span>
                  )}
                </div>

                {interval === 'annual' ? (
                  <div className="mt-1 flex items-center justify-between text-[11px] text-proof-300 font-medium">
                    <span>
                      ₹{monthlyEquivalent}/mo (₹{plan.dailyAnnualCost}/day)
                    </span>
                    <span className="rounded bg-proof-500/20 px-1 text-[11px] text-proof-300">
                      Save {plan.annualSavingsPercent}%
                    </span>
                  </div>
                ) : (
                  <div className="mt-1 text-[11px] text-slate-500">
                    {subscriptionsUnlocked
                      ? 'Billed monthly · cancel anytime'
                      : '30-day pass · renew anytime'}
                  </div>
                )}
              </div>

              <ul className="mt-4 flex-1 space-y-2 border-t border-line/60 pt-3">
                {plan.features.map((f) => (
                  <li
                    key={f}
                    className="flex items-start gap-2 text-[12px] leading-snug text-slate-300"
                  >
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-proof-400" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>

              <div
                className={cn(
                  'mt-5 inline-flex h-9 items-center justify-center rounded-xl border text-[13px] font-semibold transition-colors',
                  isDisabled
                    ? 'border-line bg-ink-900 text-slate-400'
                    : isSelected
                      ? 'border-proof-400/70 bg-proof-500/20 text-proof-200'
                      : 'border-line-bright text-slate-300 group-hover:border-proof-500/40 group-hover:text-proof-300'
                )}
              >
                {isCurrent
                  ? t('tier.currentActive')
                  : isIncluded
                    ? t('tier.alreadyIncluded')
                    : isSelected
                      ? '✓ Selected'
                      : isPaidActive
                        ? t('tier.upgradeTo', { plan: plan.name })
                        : 'Select plan'}
              </div>
            </button>
          );
        })}
      </div>

      {/* ── Buy via Razorpay + Activation panel ── */}
      <m.div
        key={`${selected}-${interval}`}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="glass mt-5 p-5"
      >
        {isHighestPlan ? (
          <div className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="font-display text-lg font-bold text-white">
                {t('tier.highestPlanTitle', {
                  plan: PLANS.find((p) => p.id === license.plan)?.name ?? license.plan
                })}
              </div>
              <p className="mt-1 text-xs text-slate-400">{t('tier.highestPlanDesc')}</p>
            </div>
            <Button variant="secondary" size="md" onClick={ctx.closePaywall}>
              {t('common.close')}
            </Button>
          </div>
        ) : (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-line pb-4">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              {isPaidActive ? 'Step 1 · Upgrade Payment' : 'Step 1 · Complete Payment'}
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-display text-2xl font-bold tracking-tight text-white">
                {selectedPlan.name} · {formatRupees(payableAmount)}
              </span>
              <span className="text-xs text-slate-400">
                (
                {interval === 'annual'
                  ? 'Annual Pass — 12 Months'
                  : subscriptionsUnlocked
                    ? 'Monthly Subscription'
                    : '30-Day Pass'}
                )
              </span>
            </div>
          </div>
          {paymentUrl ? (
            <Button
              size="lg"
              variant="primary"
              icon={ExternalLink}
              loading={checkoutBusy}
              disabled={selectedIsLockedByActive || checkoutBusy}
              onClick={handleBuy}
              className="w-full sm:w-auto"
            >
              {isPaidActive
                ? t('tier.upgradeViaRazorpay', { plan: selectedPlan.name })
                : t('tier.buyViaRazorpay', { plan: selectedPlan.name })}
            </Button>
          ) : (
            <a
              href={whatsappUrl}
              target={whatsappUrl.startsWith('https://') ? '_blank' : undefined}
              rel={whatsappUrl.startsWith('https://') ? 'noopener noreferrer' : undefined}
              onClick={(e) => {
                if (whatsappUrl.startsWith('https://')) {
                  e.preventDefault();
                  guardOnlineAction(
                    {
                      actionLabel: `Open checkout support for ${selectedPlan.name}`,
                      showOfflineKeyHint: true,
                      onOpenOfflineKey: focusLicenseInput
                    },
                    () => {
                      void trackEvent('purchase_started', {
                        plan: selected,
                        interval,
                        channel: 'whatsapp'
                      });
                      window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
                    }
                  );
                  return;
                }
                void trackEvent('purchase_started', { plan: selected, interval, channel: 'whatsapp' });
              }}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-proof-500 px-5 py-2.5 text-sm font-semibold text-on-accent shadow-sm transition-colors hover:bg-proof-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-proof-400 w-full sm:w-auto"
            >
              <ExternalLink className="h-4 w-4" />
              <span>Contact support to buy</span>
            </a>
          )}
        </div>
        )}

        {authConfigured && (showSignInPrompt || accountSession) && (
          <div className="mt-4">
            <AccountPanel
              variant="checkout"
              compact
              onSessionChange={setAccountSession}
              onActivated={() => ctx.closePaywall()}
            />
          </div>
        )}

        <div className="mt-4">
          <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            Step 2 · Enter License Key
          </div>
          <p className="mt-1 text-xs text-slate-400">
            After completing payment, you will receive your signed offline license key. Paste it
            below to unlock on this workstation:
          </p>

          <div className="mt-3">
            <Field label="License key">
              <div className="flex flex-wrap gap-2 sm:flex-nowrap">
                <input
                  aria-label="License key"
                  value={token}
                  onChange={(e) => {
                    setToken(e.target.value);
                    if (movePrompt) setMovePrompt(null);
                  }}
                  placeholder="eyJhbGciOiJFUzI1NiIs…"
                  spellCheck={false}
                  autoComplete="off"
                  className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-ink-850 px-3.5 font-mono text-[13px] text-slate-100 placeholder:text-slate-600 focus:border-proof-500/60 focus:outline-none focus:ring-2 focus:ring-proof-500/25"
                />
                <Button
                  variant="primary"
                  icon={KeyRound}
                  loading={activating}
                  onClick={() => void activate()}
                  className="h-10"
                >
                  Activate License
                </Button>
              </div>
            </Field>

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
          </div>
        </div>
      </m.div>
    </Modal>
    <PaymentStatusModal
      state={paymentStatus}
      onClose={() => setPaymentStatus(null)}
    />
    </>
  );
}

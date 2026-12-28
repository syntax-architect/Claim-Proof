import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Clock,
  ExternalLink,
  KeyRound,
  Mail,
  ShieldCheck,
  XCircle
} from 'lucide-react';
import { BRAND } from '../../config/brand';
import { PLAN_DISPLAY_NAMES } from '../../config/plans';
import { formatISTShort } from '../../lib/dateUtils';
import { useI18n } from '../../lib/i18n';
import { formatRupees } from '../../lib/utils';
import type { LicensePlan, PlanId } from '../../types';
import { Badge, Button, Modal } from '../ui';

export type PaymentStatusKind =
  | 'activated'
  | 'upgraded'
  | 'moved'
  | 'checkout_opened'
  | 'return_success'
  | 'payment_pending'
  | 'payment_failed'
  | 'payment_cancelled';

export interface PaymentStatusState {
  kind: PaymentStatusKind;
  plan?: LicensePlan;
  amountInr?: number;
  seats?: number;
  expiresAt?: number;
  paymentId?: string;
  errorDetail?: string;
  onPasteKey?: () => void;
  onRetry?: () => void;
  onViewPlans?: () => void;
}

export interface ParsedPaymentReturn {
  kind: 'return_success' | 'payment_pending' | 'payment_failed' | 'payment_cancelled';
  paymentId?: string;
  plan?: PlanId;
}

const VALID_PLAN_IDS: ReadonlySet<string> = new Set(['starter', 'claimradar', 'warehouse']);

/**
 * Parses safe, non-authoritative payment return query parameters from the URL
 * (e.g. `?payment=success&razorpay_payment_id=pay_123&plan=claimradar`).
 * NOTE: Never grants a paid plan from URL params — only displays the matching
 * user-friendly status modal guiding offline key paste or account auto-activation.
 */
export function parsePaymentReturnParams(search?: string): ParsedPaymentReturn | null {
  let raw = search ?? '';
  if (search === undefined && typeof window !== 'undefined') {
    if (window.location.search && window.location.search.length > 1) {
      raw = window.location.search;
    } else if (window.location.hash.includes('?')) {
      raw = window.location.hash.slice(window.location.hash.indexOf('?'));
    }
  }
  if (!raw || raw.length < 2) return null;

  const params = new URLSearchParams(raw);
  const statusRaw = (
    params.get('payment') ??
    params.get('payment_status') ??
    params.get('razorpay_payment_link_status') ??
    ''
  )
    .trim()
    .toLowerCase();

  if (!statusRaw) return null;

  const paymentIdRaw = (
    params.get('razorpay_payment_id') ??
    params.get('payment_id') ??
    params.get('reference_id') ??
    ''
  ).trim();
  const paymentId = paymentIdRaw && /^[a-zA-Z0-9_-]{4,80}$/.test(paymentIdRaw)
    ? paymentIdRaw
    : undefined;

  const planRaw = (params.get('plan') ?? '').trim().toLowerCase();
  const plan = VALID_PLAN_IDS.has(planRaw) ? (planRaw as PlanId) : undefined;

  if (statusRaw === 'success' || statusRaw === 'paid' || statusRaw === 'captured') {
    return { kind: 'return_success', paymentId, plan };
  }
  if (statusRaw === 'pending' || statusRaw === 'processing') {
    return { kind: 'payment_pending', paymentId, plan };
  }
  if (statusRaw === 'failed' || statusRaw === 'error') {
    return { kind: 'payment_failed', paymentId, plan };
  }
  if (statusRaw === 'cancelled' || statusRaw === 'canceled' || statusRaw === 'expired') {
    return { kind: 'payment_cancelled', paymentId, plan };
  }
  return null;
}

/**
 * Strips handled payment query params from the URL so refreshing never re-opens the modal.
 */
export function clearPaymentReturnParams(): void {
  if (typeof window === 'undefined' || !window.history?.replaceState) return;
  const url = new URL(window.location.href);
  const keysToRemove = [
    'payment',
    'payment_status',
    'razorpay_payment_link_status',
    'razorpay_payment_id',
    'razorpay_payment_link_id',
    'razorpay_payment_link_reference_id',
    'razorpay_signature',
    'payment_id',
    'reference_id',
    'plan'
  ];
  let changed = false;
  for (const key of keysToRemove) {
    if (url.searchParams.has(key)) {
      url.searchParams.delete(key);
      changed = true;
    }
  }
  let hash = url.hash;
  const hashQIdx = hash.indexOf('?');
  if (hashQIdx !== -1) {
    const hashPath = hash.slice(0, hashQIdx);
    const hashParams = new URLSearchParams(hash.slice(hashQIdx + 1));
    let hashChanged = false;
    for (const key of keysToRemove) {
      if (hashParams.has(key)) {
        hashParams.delete(key);
        hashChanged = true;
      }
    }
    if (hashChanged) {
      const qs = hashParams.toString();
      hash = qs ? `${hashPath}?${qs}` : hashPath;
      changed = true;
    }
  }
  if (changed) {
    const clean = `${url.pathname}${url.search}${hash}`;
    window.history.replaceState(null, '', clean);
  }
}

export function PaymentStatusModal({
  state,
  onClose
}: {
  state: PaymentStatusState | null;
  onClose: () => void;
}) {
  const { t } = useI18n();
  if (!state) return null;

  const planName = state.plan ? (PLAN_DISPLAY_NAMES[state.plan] ?? state.plan) : BRAND.name;
  const amountText = state.amountInr ? formatRupees(state.amountInr) : '';

  const config = (() => {
    switch (state.kind) {
      case 'upgraded':
        return {
          icon: BadgeCheck,
          tone: 'proof' as const,
          title: t('payment.upgradedTitle', { plan: planName }),
          subtitle: t('payment.upgradedSubtitle')
        };
      case 'moved':
        return {
          icon: ShieldCheck,
          tone: 'proof' as const,
          title: t('payment.movedTitle'),
          subtitle: t('payment.movedSubtitle')
        };
      case 'activated':
        return {
          icon: CheckCircle2,
          tone: 'proof' as const,
          title: t('payment.activatedTitle', { plan: planName }),
          subtitle: t('payment.activatedSubtitle')
        };
      case 'checkout_opened':
        return {
          icon: ExternalLink,
          tone: 'info' as const,
          title: t('payment.checkoutOpenedTitle'),
          subtitle: t('payment.checkoutOpenedSubtitle')
        };
      case 'return_success':
        return {
          icon: CheckCircle2,
          tone: 'proof' as const,
          title: t('payment.returnSuccessTitle'),
          subtitle: t('payment.returnSuccessSubtitle')
        };
      case 'payment_pending':
        return {
          icon: Clock,
          tone: 'warn' as const,
          title: t('payment.pendingTitle'),
          subtitle: t('payment.pendingSubtitle')
        };
      case 'payment_failed':
        return {
          icon: XCircle,
          tone: 'danger' as const,
          title: t('payment.failedTitle'),
          subtitle: t('payment.failedSubtitle')
        };
      case 'payment_cancelled':
        return {
          icon: AlertTriangle,
          tone: 'outline' as const,
          title: t('payment.cancelledTitle'),
          subtitle: t('payment.cancelledSubtitle')
        };
    }
  })();

  const isSuccessActivation =
    state.kind === 'activated' || state.kind === 'upgraded' || state.kind === 'moved';

  return (
    <Modal
      open={Boolean(state)}
      onClose={onClose}
      icon={config.icon}
      title={config.title}
      subtitle={config.subtitle}
      width="md"
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          {(state.kind === 'payment_failed' || state.kind === 'payment_pending') && (
            <a
              href={`mailto:${BRAND.supportEmail}?subject=${encodeURIComponent(
                state.paymentId
                  ? `${BRAND.name} Payment Help (${state.paymentId})`
                  : `${BRAND.name} Payment Help`
              )}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line-bright bg-ink-850 px-3 text-xs font-semibold text-slate-200 transition-colors hover:border-proof-500/40 hover:text-white"
            >
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('payment.contactSupport', { supportEmail: BRAND.supportEmail })}</span>
            </a>
          )}
          {state.onViewPlans && (state.kind === 'payment_cancelled' || state.kind === 'payment_failed') && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                onClose();
                state.onViewPlans?.();
              }}
            >
              {t('payment.viewPlans')}
            </Button>
          )}
          {state.onRetry && state.kind === 'payment_failed' && (
            <Button
              variant="primary"
              size="sm"
              iconRight={ArrowRight}
              onClick={() => {
                onClose();
                state.onRetry?.();
              }}
            >
              {t('payment.retryButton')}
            </Button>
          )}
          {state.onPasteKey &&
            (state.kind === 'checkout_opened' ||
              state.kind === 'return_success' ||
              state.kind === 'payment_pending') && (
              <Button
                variant="primary"
                size="sm"
                icon={KeyRound}
                onClick={() => {
                  onClose();
                  window.setTimeout(() => state.onPasteKey?.(), 0);
                }}
              >
                {t('payment.ivePaidButton')}
              </Button>
            )}
          <Button
            variant={isSuccessActivation ? 'primary' : 'ghost'}
            size="sm"
            onClick={onClose}
          >
            {isSuccessActivation ? t('payment.startWorking') : t('payment.doneClose')}
          </Button>
        </div>
      }
    >
      <div className="space-y-4" data-testid={`payment-status-modal-${state.kind}`}>
        {isSuccessActivation && (
          <div className="rounded-xl border border-proof-500/35 bg-proof-500/10 p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">{t('payment.detailPlan')}</span>
              <Badge tone="proof">{planName}</Badge>
            </div>
            {state.seats !== undefined && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">{t('payment.detailSeats')}</span>
                <span className="font-mono font-semibold text-white">{state.seats}</span>
              </div>
            )}
            {state.expiresAt && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">{t('payment.detailValidUntil')}</span>
                <span className="font-mono font-semibold text-white">
                  {formatISTShort(state.expiresAt)}
                </span>
              </div>
            )}
            <p className="border-t border-proof-500/20 pt-2.5 leading-relaxed text-proof-200">
              {t('payment.detailOfflineNote')}
            </p>
          </div>
        )}

        {state.kind === 'checkout_opened' && (
          <p className="rounded-xl border border-info-500/30 bg-info-500/10 p-4 text-xs leading-relaxed text-slate-200">
            {t('payment.checkoutOpenedBody', {
              plan: planName,
              amount: amountText || planName
            })}
          </p>
        )}

        {state.kind === 'return_success' && (
          <p className="rounded-xl border border-proof-500/30 bg-proof-500/10 p-4 text-xs leading-relaxed text-slate-200">
            {t('payment.returnSuccessBody')}
          </p>
        )}

        {state.kind === 'payment_pending' && (
          <p className="rounded-xl border border-warn-500/35 bg-warn-500/10 p-4 text-xs leading-relaxed text-warn-200">
            {t('payment.pendingBody', { supportEmail: BRAND.supportEmail })}
          </p>
        )}

        {state.kind === 'payment_failed' && (
          <div className="space-y-2 rounded-xl border border-danger-500/35 bg-danger-500/10 p-4 text-xs leading-relaxed text-danger-200">
            <p>{t('payment.failedBody', { supportEmail: BRAND.supportEmail })}</p>
            {state.errorDetail && (
              <p className="border-t border-danger-500/25 pt-2 font-mono text-[11px] text-danger-300">
                {state.errorDetail}
              </p>
            )}
          </div>
        )}

        {state.kind === 'payment_cancelled' && (
          <p className="rounded-xl border border-line bg-ink-900/70 p-4 text-xs leading-relaxed text-slate-300">
            {t('payment.cancelledBody')}
          </p>
        )}

        {state.paymentId && (
          <div className="flex items-center justify-between rounded-lg border border-line bg-ink-900/60 px-3 py-2 text-xs">
            <span className="text-slate-400">{t('payment.detailPaymentId')}</span>
            <span className="font-mono font-semibold text-slate-100">{state.paymentId}</span>
          </div>
        )}
      </div>
    </Modal>
  );
}

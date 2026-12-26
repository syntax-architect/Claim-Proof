import { useState } from 'react';
import { AlertTriangle, Clock, ShieldCheck } from 'lucide-react';
import { formatISTShort, formatPaiseINR, formatRelativeDays } from '../lib/format';
import { TIER_LABELS } from '../lib/adminApi';
import type { AdminAccount, PlanTier, SystemControlsState, WebhookEventRow } from '../types';
import { Badge, KpiCard } from '../components/AdminUi';

export function OverviewView({
  accounts,
  webhooks,
  system,
  onSelectAccount
}: {
  accounts: AdminAccount[];
  webhooks: WebhookEventRow[];
  system: SystemControlsState;
  onSelectAccount: (acc: AdminAccount) => void;
}) {
  const activeAccounts = accounts.filter((a) => a.status === 'active');
  const mrrPaise = activeAccounts.reduce((sum, a) => sum + a.mrrPaise, 0);
  const arrPaise = mrrPaise * 12;

  const seatsByTier: Record<PlanTier, number> = { starter: 0, claimradar: 0, warehouse: 0 };
  for (const a of activeAccounts) {
    seatsByTier[a.plan] += a.seatsTotal;
  }

  const [now] = useState(() => Date.now());
  const expiring7d = activeAccounts
    .filter((a) => a.expiresAt - now <= 7 * 86_400_000 && a.expiresAt >= now - 86_400_000)
    .sort((a, b) => a.expiresAt - b.expiresAt);

  const failedPayments = webhooks.filter(
    (w) =>
      w.eventType === 'payment.failed' ||
      w.eventType === 'subscription.halted' ||
      w.status === 'needs_reconcile' ||
      w.status === 'failed'
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Live MRR"
          value={formatPaiseINR(mrrPaise)}
          sub={`${activeAccounts.length} active paying accounts`}
          tone="champagne"
        />
        <KpiCard
          label="Projected ARR"
          value={formatPaiseINR(arrPaise)}
          sub="Annualized from active seats"
          tone="success"
        />
        <KpiCard
          label="Active Seats"
          value={seatsByTier.starter + seatsByTier.claimradar + seatsByTier.warehouse}
          sub={`Starter ${seatsByTier.starter} · Pro ${seatsByTier.claimradar} · Warehouse ${seatsByTier.warehouse}`}
          tone="info"
        />
        <KpiCard
          label="Razorpay Webhook Health"
          value={`${system.webhookSuccessRatePct.toFixed(1)}%`}
          sub={`${webhooks.length} recent events tracked`}
          tone={system.webhookSuccessRatePct >= 95 ? 'success' : 'warn'}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="admin-card p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#F2EFE8]">
              <Clock className="h-4 w-4 text-[#E39A4F]" />
              <span>7-Day Expiring Renewals</span>
            </div>
            <Badge tone="warn">{expiring7d.length} due</Badge>
          </div>
          {expiring7d.length === 0 ? (
            <p className="text-xs text-[#8F8B82]">No renewals expiring within the next 7 days.</p>
          ) : (
            <div className="space-y-2">
              {expiring7d.map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => onSelectAccount(acc)}
                  className="admin-card-soft flex w-full items-center justify-between gap-3 p-3 text-left transition hover:border-[#D4B483]/45"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-[#F2EFE8]">
                      {acc.businessName}
                    </div>
                    <div className="truncate text-xs text-[#A9A59B]">
                      {TIER_LABELS[acc.plan]} · {acc.email}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="mono-tabular text-xs font-semibold text-[#E39A4F]">
                      {formatRelativeDays(acc.expiresAt)}
                    </div>
                    <div className="font-mono text-[10px] text-[#8F8B82]">
                      {formatISTShort(acc.expiresAt)}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="admin-card p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#F2EFE8]">
              <AlertTriangle className="h-4 w-4 text-[#E88A82]" />
              <span>Failed / Halted Payment Alerts</span>
            </div>
            <Badge tone={failedPayments.length > 0 ? 'danger' : 'success'}>
              {failedPayments.length} alerts
            </Badge>
          </div>
          {failedPayments.length === 0 ? (
            <div className="flex items-center gap-2 text-xs text-[#6CC29A]">
              <ShieldCheck className="h-4 w-4" /> All Razorpay captures verified and reconciled.
            </div>
          ) : (
            <div className="space-y-2">
              {failedPayments.map((evt) => (
                <div
                  key={evt.eventId}
                  className="admin-card-soft flex items-center justify-between gap-3 border-[#D9534A]/30 p-3"
                >
                  <div className="min-w-0">
                    <div className="truncate font-mono text-xs font-semibold text-[#E88A82]">
                      {evt.eventType} · {evt.razorpayPaymentId}
                    </div>
                    <div className="truncate text-xs text-[#A9A59B]">{evt.accountEmail}</div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="mono-tabular text-xs font-semibold text-[#F2EFE8]">
                      {formatPaiseINR(evt.amountPaise)}
                    </div>
                    <div className="font-mono text-[10px] text-[#8F8B82]">
                      {formatISTShort(evt.processedAt)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

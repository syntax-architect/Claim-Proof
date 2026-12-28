import { useState } from 'react';
import { AlertTriangle, Clock, ShieldAlert, ShieldCheck, TrendingUp } from 'lucide-react';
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
  const totalSeats = Math.max(1, seatsByTier.starter + seatsByTier.claimradar + seatsByTier.warehouse);

  const [now] = useState(() => Date.now());
  const expiring7d = activeAccounts
    .filter((a) => a.expiresAt - now <= 7 * 86_400_000 && a.expiresAt >= now - 86_400_000)
    .sort((a, b) => a.expiresAt - b.expiresAt);

  const abuseFlagged = accounts.filter((a) => a.abuseFlagged);
  const duplicateHits = webhooks.filter((w) => w.duplicateHit);
  const hmacFailures = webhooks.filter((w) => !w.hmacVerified);

  const failedPayments = webhooks.filter(
    (w) =>
      w.eventType === 'payment.failed' ||
      w.eventType === 'subscription.halted' ||
      w.status === 'needs_reconcile' ||
      w.status === 'failed'
  );

  const milestonePct = Math.min(
    100,
    Math.round((system.manualSalesCount / Math.max(1, system.manualSalesMilestone)) * 100)
  );

  // Real 30-day IST captured revenue sparkline (strictly zero synthetic data)
  const revenueTrend = system.revenueTrend30d ?? [];
  const totalCaptured30dPaise = revenueTrend.reduce((sum, pt) => sum + (pt.amountPaise || 0), 0);
  const hasRealRevenue = revenueTrend.length > 0 && totalCaptured30dPaise > 0;
  const maxSpark = hasRealRevenue
    ? Math.max(1, ...revenueTrend.map((pt) => pt.amountPaise))
    : 1;
  const polyline = hasRealRevenue
    ? revenueTrend
        .map((pt, i) => {
          const x =
            revenueTrend.length === 1
              ? 110
              : Math.round((i / (revenueTrend.length - 1)) * 220);
          const y = Math.round(44 - (pt.amountPaise / maxSpark) * 34);
          return `${x},${y}`;
        })
        .join(' ')
    : '';

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <KpiCard
          label="Live MRR"
          value={formatPaiseINR(mrrPaise)}
          sub={`${activeAccounts.length} active paying sellers`}
          tone="champagne"
        />
        <KpiCard
          label="Projected ARR"
          value={formatPaiseINR(arrPaise)}
          sub="Annualized from active seats"
          tone="success"
        />
        <KpiCard
          label="7-Day Renewals"
          value={expiring7d.length}
          sub={`${seatsByTier.starter + seatsByTier.claimradar + seatsByTier.warehouse} active seats total`}
          tone={expiring7d.length > 0 ? 'warn' : 'info'}
        />
        <KpiCard
          label="Security Alerts"
          value={abuseFlagged.length + failedPayments.length + hmacFailures.length}
          sub={`${duplicateHits.length} dup · ${hmacFailures.length} HMAC fails`}
          tone={abuseFlagged.length + failedPayments.length + hmacFailures.length > 0 ? 'danger' : 'success'}
        />
      </div>

      {/* Milestone Progress + SVG Sparkline & Tier Breakdown */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="admin-card space-y-3 p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#F2EFE8]">
              <TrendingUp className="h-4 w-4 text-[#D4B483]" />
              <span>30-Day Revenue Trend &amp; Tier Mix</span>
            </div>
            <Badge tone="champagne">
              {system.manualSalesCount} / {system.manualSalesMilestone} manual sales
            </Badge>
          </div>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
            {hasRealRevenue ? (
              <div className="w-full max-w-[260px] shrink-0 space-y-1">
                <svg
                  viewBox="0 0 220 50"
                  className="h-14 w-full overflow-visible"
                  aria-label="30-day revenue sparkline"
                >
                  <title>{`Captured last 30 IST days: ${formatPaiseINR(totalCaptured30dPaise)}`}</title>
                  <polyline
                    fill="none"
                    stroke="#D4B483"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={polyline}
                  />
                </svg>
                <div className="mono-tabular font-mono text-[10px] text-[#A9A59B]">
                  {formatPaiseINR(totalCaptured30dPaise)} captured (last 30 IST days)
                </div>
              </div>
            ) : (
              <div className="flex h-14 w-full shrink-0 items-center justify-center rounded-xl border border-dashed border-[#E8E2D4]/15 bg-[#0B0C0E]/50 px-3 text-center text-[11px] text-[#8F8B82] sm:max-w-[260px]">
                No captured payments yet
              </div>
            )}
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#1F2228]">
                <div
                  style={{ width: `${(seatsByTier.starter / totalSeats) * 100}%` }}
                  className="bg-[#7F96AD]"
                  title={`Starter: ${seatsByTier.starter}`}
                />
                <div
                  style={{ width: `${(seatsByTier.claimradar / totalSeats) * 100}%` }}
                  className="bg-[#C9A45C]"
                  title={`ClaimRadar Pro: ${seatsByTier.claimradar}`}
                />
                <div
                  style={{ width: `${(seatsByTier.warehouse / totalSeats) * 100}%` }}
                  className="bg-[#6CC29A]"
                  title={`Warehouse: ${seatsByTier.warehouse}`}
                />
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[10px] text-[#A9A59B]">
                <span>Starter: {seatsByTier.starter}</span>
                <span className="text-[#E3C896]">Pro: {seatsByTier.claimradar}</span>
                <span className="text-[#6CC29A]">Warehouse: {seatsByTier.warehouse}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="admin-card flex flex-col justify-between gap-3 p-5">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8F8B82]">
              Subscriptions Milestone Gate
            </div>
            <div className="mono-tabular mt-1.5 font-display text-2xl font-bold text-[#E3C896]">
              {system.manualSalesCount} / {system.manualSalesMilestone}
            </div>
            <p className="mt-1 text-xs text-[#A9A59B]">
              {system.razorpaySubscriptionsUnlocked
                ? 'Razorpay Subscriptions unlocked.'
                : `${Math.max(0, system.manualSalesMilestone - system.manualSalesCount)} manual sales left before automated billing.`}
            </p>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#292D35]">
            <div
              className="h-full rounded-full bg-[#C9A45C] transition-all"
              style={{ width: `${milestonePct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Security Radar & Renewals */}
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
                      {TIER_LABELS[acc.plan]} · {acc.ownerName}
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
              <ShieldAlert className="h-4 w-4 text-[#E88A82]" />
              <span>Security &amp; Abuse Radar</span>
            </div>
            <Badge
              tone={
                abuseFlagged.length + failedPayments.length + hmacFailures.length > 0
                  ? 'danger'
                  : 'success'
              }
            >
              {abuseFlagged.length + failedPayments.length + hmacFailures.length}{' '}
              {abuseFlagged.length + failedPayments.length + hmacFailures.length === 1 ? 'alert' : 'alerts'}
            </Badge>
          </div>
          {abuseFlagged.length === 0 && failedPayments.length === 0 && hmacFailures.length === 0 ? (
            <div className="flex items-center gap-2 text-xs text-[#6CC29A]">
              <ShieldCheck className="h-4 w-4" /> Zero active abuse flags, HMAC failures, or failed webhooks.
            </div>
          ) : (
            <div className="space-y-2">
              {abuseFlagged.map((acc) => (
                <button
                  key={`abuse_${acc.id}`}
                  type="button"
                  onClick={() => onSelectAccount(acc)}
                  className="admin-card-soft flex w-full items-center justify-between gap-3 border-[#D9534A]/35 p-3 text-left"
                >
                  <div className="min-w-0">
                    <div className="truncate font-mono text-xs font-semibold text-[#E88A82]">
                      abuse_flagged · {acc.activeJti}
                    </div>
                    <div className="truncate text-xs text-[#A9A59B]">
                      {acc.businessName} — {acc.abuseReason ?? 'Potential key sharing'}
                    </div>
                  </div>
                  <Badge tone="danger">REVIEW</Badge>
                </button>
              ))}
              {failedPayments.map((evt) => (
                <div
                  key={evt.eventId}
                  className="admin-card-soft flex items-center justify-between gap-3 border-[#D9534A]/30 p-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start gap-1.5 break-all font-mono text-xs font-semibold text-[#E88A82]">
                      <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                      <span>
                        {evt.eventType} · {evt.razorpayPaymentId}
                      </span>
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

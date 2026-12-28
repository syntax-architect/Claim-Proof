import { useState } from 'react';
import { KeyRound, Loader2, ShieldCheck } from 'lucide-react';
import type { SystemControlsState } from '../types';
import { Badge } from '../components/AdminUi';

export function SystemControlsView({
  state,
  onToggleNotice
}: {
  state: SystemControlsState;
  onToggleNotice: (key: keyof SystemControlsState['notices']) => Promise<void> | void;
}) {
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [toggleError, setToggleError] = useState<string | null>(null);
  const pct = Math.min(
    100,
    Math.round((state.manualSalesCount / Math.max(1, state.manualSalesMilestone)) * 100)
  );

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="admin-card space-y-4 p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#F2EFE8]">
          <KeyRound className="h-4 w-4 text-[#D4B483]" />
          <span>Signing Key &amp; Milestone Gate</span>
        </div>
        <div className="admin-card-soft flex flex-wrap items-center justify-between gap-2 p-4">
          <div className="min-w-0">
            <div className="text-[11px] uppercase tracking-wider text-[#8F8B82]">
              Active LICENSE_JWT_KID
            </div>
            <div className="mt-1 break-all font-mono text-sm font-bold text-[#E3C896]">
              {state.activeJwtKid}
            </div>
          </div>
          <Badge tone="success">
            <ShieldCheck className="h-3 w-3" /> ES256 Active
          </Badge>
        </div>

        <div className="admin-card-soft space-y-2 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#F2EFE8]">
              Razorpay Subscriptions Unlock Gate
            </span>
            <span className="mono-tabular font-mono font-bold text-[#E3C896]">
              {state.manualSalesCount} / {state.manualSalesMilestone} manual sales
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#292D35]">
            <div
              className="h-full rounded-full bg-[#C9A45C] transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className="text-[11px] text-[#8F8B82]">
            {state.razorpaySubscriptionsUnlocked
              ? 'Milestone reached — Razorpay Subscriptions enabled.'
              : `${Math.max(0, state.manualSalesMilestone - state.manualSalesCount)} more manual sales required before unlocking automated Razorpay Subscriptions.`}
          </p>
        </div>
      </div>

      <div className="admin-card space-y-4 p-5">
        <div className="flex items-center justify-between">
          <div className="text-sm font-semibold text-[#F2EFE8]">System Notice Flags</div>
          {pendingKey && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D4B483]" />}
        </div>
        {toggleError && (
          <div
            role="alert"
            className="rounded-lg border border-[#D9534A]/45 bg-[#D9534A]/12 px-3 py-2 text-xs text-[#E88A82]"
          >
            {toggleError}
          </div>
        )}
        {(
          [
            ['maintenanceBanner', 'Maintenance Banner', 'Shows calm read-only status notice to admins.'],
            [
              'pauseSelfServeCheckout',
              'Pause Self-Serve Checkout',
              'Temporarily pauses automated upgrades while keeping existing keys active.'
            ],
            [
              'enforceStrictSeatBinding',
              'Enforce Strict Seat Binding',
              'Requires hardware fingerprint match on activation and sync.'
            ]
          ] as const
        ).map(([key, label, hint]) => {
          const checked = state.notices[key];
          const inputId = `notice-toggle-${key}`;
          return (
            <div
              key={key}
              className="admin-card-soft flex items-center justify-between gap-4 p-4"
            >
              <label htmlFor={inputId} className="cursor-pointer">
                <div className="text-xs font-semibold text-[#F2EFE8]">{label}</div>
                <div className="mt-0.5 text-[11px] text-[#8F8B82]">{hint}</div>
              </label>
              <button
                id={inputId}
                type="button"
                role="switch"
                aria-checked={checked}
                aria-label={label}
                disabled={pendingKey === key}
                onClick={async () => {
                  setToggleError(null);
                  setPendingKey(key);
                  try {
                    await onToggleNotice(key);
                  } catch (err: unknown) {
                    setToggleError(
                      err instanceof Error ? err.message : 'Failed to update system flag.'
                    );
                  } finally {
                    setPendingKey(null);
                  }
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition disabled:opacity-40 ${
                  checked
                    ? 'border-[#D4B483]/60 bg-[#C9A45C]'
                    : 'border-[#E8E2D4]/20 bg-[#1F2228]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-[#F2EFE8] shadow transition ${
                    checked ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

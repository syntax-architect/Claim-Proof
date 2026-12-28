import { useState } from 'react';
import { CheckCircle2, Loader2, RefreshCw, ShieldAlert } from 'lucide-react';
import { formatIST, formatPaiseINR } from '../lib/format';
import { TIER_LABELS } from '../lib/adminApi';
import type { WebhookEventRow } from '../types';
import { Badge } from '../components/AdminUi';

export function PaymentsView({
  webhooks,
  onReconcile
}: {
  webhooks: WebhookEventRow[];
  onReconcile: (eventId: string) => Promise<void> | void;
}) {
  const [pendingEventId, setPendingEventId] = useState<string | null>(null);
  return (
    <div className="admin-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8E2D4]/12 p-5">
        <div>
          <h2 className="font-display text-lg font-bold text-[#F2EFE8]">
            Payments &amp; Webhook Inspector
          </h2>
          <p className="text-xs text-[#A9A59B]">
            Live ledger of <code className="font-mono text-[#E3C896]">cp_webhook_events</code> with
            HMAC verification, idempotency hits &amp; refund revocations.
          </p>
        </div>
        <Badge tone="champagne">{webhooks.length} events</Badge>
      </div>
      {/* Mobile card list */}
      <div className="divide-y divide-[#E8E2D4]/10 md:hidden">
        {webhooks.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs text-[#8F8B82]">
            No webhook events recorded yet.
          </div>
        ) : (
          webhooks.map((w) => (
            <div key={w.eventId} className="space-y-2 px-4 py-3.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 font-mono">
                  <div className="truncate font-semibold text-[#F2EFE8]">{w.razorpayPaymentId}</div>
                  <div className="truncate text-[10px] text-[#E3C896]">{w.eventType}</div>
                </div>
                <div className="mono-tabular shrink-0 font-mono font-semibold text-[#F2EFE8]">
                  {formatPaiseINR(w.amountPaise)}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {w.hmacVerified ? (
                  <Badge tone="success">
                    <CheckCircle2 className="h-3 w-3" /> HMAC OK
                  </Badge>
                ) : (
                  <Badge tone="danger">
                    <ShieldAlert className="h-3 w-3" /> HMAC FAIL
                  </Badge>
                )}
                {w.duplicateHit && <Badge tone="info">DUPLICATE HIT</Badge>}
                {w.refundRevoked && <Badge tone="danger">REFUND REVOKED</Badge>}
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="mono-tabular font-mono text-[10px] text-[#8F8B82]">
                  {formatIST(w.processedAt)}
                </span>
                {(w.status === 'needs_reconcile' || w.status === 'failed') && (
                  <button
                    type="button"
                    disabled={pendingEventId === w.eventId}
                    onClick={async () => {
                      setPendingEventId(w.eventId);
                      try {
                        await onReconcile(w.eventId);
                      } catch {
                        // Error banner surfaced by parent App
                      } finally {
                        setPendingEventId(null);
                      }
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#D4B483]/40 bg-[#D4B483]/12 px-3 py-1.5 text-[11px] font-semibold text-[#E3C896] disabled:opacity-50"
                  >
                    {pendingEventId === w.eventId ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3 w-3" />
                    )}{' '}
                    Reconcile
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[820px] text-left text-xs">
          <thead className="border-b border-[#E8E2D4]/12 bg-[#181A1F] text-[#8F8B82]">
            <tr>
              <th className="px-4 py-3">Payment / Event ID</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Account</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="px-4 py-3">Security / Flags</th>
              <th className="px-4 py-3">Processed (IST)</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8E2D4]/10">
            {webhooks.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-xs text-[#8F8B82]">
                  No webhook events recorded yet.
                </td>
              </tr>
            ) : (
              webhooks.map((w) => (
              <tr key={w.eventId} className="hover:bg-[#181A1F]/70">
                <td className="px-4 py-3 font-mono">
                  <div className="font-semibold text-[#F2EFE8]">{w.razorpayPaymentId}</div>
                  <div className="text-[10px] text-[#8F8B82]">{w.eventId}</div>
                </td>
                <td className="px-4 py-3 font-mono text-[#E3C896]">{w.eventType}</td>
                <td className="px-4 py-3">
                  <div className="text-[#F2EFE8]">{w.accountEmail}</div>
                  <div className="text-[10px] text-[#8F8B82]">{TIER_LABELS[w.plan]}</div>
                </td>
                <td className="mono-tabular px-4 py-3 text-right font-mono font-semibold text-[#F2EFE8]">
                  {formatPaiseINR(w.amountPaise)}
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1">
                    {w.hmacVerified ? (
                      <Badge tone="success">
                        <CheckCircle2 className="h-3 w-3" /> HMAC OK
                      </Badge>
                    ) : (
                      <Badge tone="danger">
                        <ShieldAlert className="h-3 w-3" /> HMAC FAIL
                      </Badge>
                    )}
                    {w.duplicateHit && <Badge tone="info">DUPLICATE HIT</Badge>}
                    {w.refundRevoked && <Badge tone="danger">REFUND REVOKED</Badge>}
                  </div>
                </td>
                <td className="mono-tabular px-4 py-3 font-mono text-[11px] text-[#A9A59B]">
                  {formatIST(w.processedAt)}
                </td>
                <td className="px-4 py-3 text-right">
                  {w.status === 'needs_reconcile' || w.status === 'failed' ? (
                    <button
                      type="button"
                      disabled={pendingEventId === w.eventId}
                      onClick={async () => {
                        setPendingEventId(w.eventId);
                        try {
                          await onReconcile(w.eventId);
                        } catch {
                          // Error banner surfaced by parent App
                        } finally {
                          setPendingEventId(null);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#D4B483]/40 bg-[#D4B483]/12 px-2.5 py-1.5 text-[11px] font-semibold text-[#E3C896] hover:bg-[#D4B483]/20 disabled:opacity-50"
                    >
                      {pendingEventId === w.eventId ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3 w-3" />
                      )}{' '}
                      Reconcile
                    </button>
                  ) : (
                    <Badge tone="neutral">{w.status}</Badge>
                  )}
                </td>
              </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

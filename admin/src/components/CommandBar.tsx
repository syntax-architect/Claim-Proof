import { useEffect, useMemo, useRef, useState } from 'react';
import { CreditCard, Search, Users, X } from 'lucide-react';
import { TIER_LABELS } from '../lib/adminApi';
import { formatPaiseINR } from '../lib/format';
import type { AdminAccount, WebhookEventRow } from '../types';
import { Badge } from './AdminUi';

export function CommandBar({
  open,
  onClose,
  accounts,
  webhooks,
  onSelectAccount,
  onOpenPayments
}: {
  open: boolean;
  onClose: () => void;
  accounts: AdminAccount[];
  webhooks: WebhookEventRow[];
  onSelectAccount: (acc: AdminAccount) => void;
  onOpenPayments: () => void;
}) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const handleClose = () => {
    setQuery('');
    onClose();
  };

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matchedAccounts = accounts.filter(
      (a) =>
        !q ||
        [a.businessName, a.ownerName, a.email, a.phone, a.activeJti, a.paymentRef ?? ''].some((v) =>
          v.toLowerCase().includes(q)
        )
    );
    const matchedWebhooks = webhooks.filter(
      (w) =>
        !q ||
        [w.razorpayPaymentId, w.eventId, w.accountEmail, w.eventType].some((v) =>
          v.toLowerCase().includes(q)
        )
    );
    return {
      accounts: matchedAccounts.slice(0, 6),
      webhooks: matchedWebhooks.slice(0, 4)
    };
  }, [accounts, webhooks, query]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global Command Search"
      className="fixed inset-0 z-[70] flex items-start justify-center bg-black/70 p-4 pt-20 backdrop-blur-sm"
    >
      <button
        type="button"
        aria-label="Close command bar backdrop"
        onClick={handleClose}
        className="fixed inset-0 h-full w-full cursor-default"
      />
      <div className="admin-card relative z-10 w-full max-w-2xl overflow-hidden border-[#D4B483]/35 shadow-2xl">
        <div className="flex items-center gap-3 border-b border-[#E8E2D4]/12 px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-[#D4B483]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search customers, email, phone, JTI, Razorpay payment ID, UTR…"
            aria-label="Command bar search input"
            className="w-full bg-transparent text-sm text-[#F2EFE8] placeholder:text-[#8F8B82] focus:outline-none"
          />
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close command bar"
            className="rounded-md p-1 text-[#8F8B82] hover:bg-[#1F2228] hover:text-[#F2EFE8]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-96 divide-y divide-[#E8E2D4]/10 overflow-y-auto">
          <div className="p-3">
            <div className="mb-2 flex items-center gap-1.5 px-2 text-[10px] font-semibold uppercase tracking-wider text-[#8F8B82]">
              <Users className="h-3 w-3" /> Accounts &amp; Licenses ({results.accounts.length})
            </div>
            {results.accounts.length === 0 ? (
              <div className="px-2 py-2 text-xs text-[#8F8B82]">No matching accounts found.</div>
            ) : (
              results.accounts.map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => {
                    onSelectAccount(acc);
                    handleClose();
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-2 text-left text-xs transition hover:bg-[#181A1F]"
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-[#F2EFE8]">{acc.businessName}</div>
                    <div className="truncate font-mono text-[10px] text-[#8F8B82]">
                      {acc.ownerName} · {acc.activeJti}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge tone="champagne">{TIER_LABELS[acc.plan]}</Badge>
                    <span className="mono-tabular font-mono text-[#E3C896]">
                      {formatPaiseINR(acc.mrrPaise)}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="p-3">
            <div className="mb-2 flex items-center gap-1.5 px-2 text-[10px] font-semibold uppercase tracking-wider text-[#8F8B82]">
              <CreditCard className="h-3 w-3" /> Payments &amp; Webhooks ({results.webhooks.length})
            </div>
            {results.webhooks.length === 0 ? (
              <div className="px-2 py-2 text-xs text-[#8F8B82]">No matching payments found.</div>
            ) : (
              results.webhooks.map((w) => (
                <button
                  key={w.eventId}
                  type="button"
                  onClick={() => {
                    onOpenPayments();
                    handleClose();
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-2 text-left text-xs transition hover:bg-[#181A1F]"
                >
                  <div className="min-w-0">
                    <div className="truncate font-mono font-semibold text-[#E3C896]">
                      {w.razorpayPaymentId}
                    </div>
                    <div className="truncate text-[10px] text-[#8F8B82]">
                      {w.eventType} · {w.eventId}
                    </div>
                  </div>
                  <span className="mono-tabular shrink-0 font-mono text-[#F2EFE8]">
                    {formatPaiseINR(w.amountPaise)}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

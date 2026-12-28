import { useMemo, useState } from 'react';
import {
  Ban,
  CalendarPlus,
  Check,
  Copy,
  KeyRound,
  Loader2,
  MonitorOff,
  RotateCcw,
  Search,
  ShieldCheck,
  UserPlus,
  X
} from 'lucide-react';
import { TIER_LABELS } from '../lib/adminApi';
import { formatIST, formatISTShort, formatPaiseINR, formatRelativeDays } from '../lib/format';
import type {
  AdminAccount,
  CreateCustomerRequest,
  IssueLicenseRequest,
  IssueLicenseResponse,
  PlanTier
} from '../types';
import { Badge, MaskedValue } from '../components/AdminUi';

export function AccountsView({
  accounts,
  selectedAccount,
  onSelectAccount,
  onUnbindDevice,
  onIssueLicense,
  onUpdatePlanOrExtend,
  onRevokeLicense,
  onReinstateLicense,
  onClearAbuseFlag,
  onCreateCustomer
}: {
  accounts: AdminAccount[];
  selectedAccount: AdminAccount | null;
  onSelectAccount: (acc: AdminAccount | null) => void;
  onUnbindDevice: (accountId: string, deviceId: string) => Promise<void> | void;
  onIssueLicense: (
    account: AdminAccount,
    req: IssueLicenseRequest
  ) => Promise<IssueLicenseResponse> | IssueLicenseResponse;
  onUpdatePlanOrExtend: (
    accountId: string,
    plan: PlanTier,
    addDays: number
  ) => Promise<void> | void;
  onRevokeLicense: (accountId: string, reason: string) => Promise<void> | void;
  onReinstateLicense?: (accountId: string, reason: string) => Promise<void> | void;
  onClearAbuseFlag?: (accountId: string, reason: string) => Promise<void> | void;
  onCreateCustomer?: (req: CreateCustomerRequest) => Promise<AdminAccount> | AdminAccount;
}) {
  const [query, setQuery] = useState('');
  const [modal, setModal] = useState<'none' | 'create_customer' | 'issue' | 'update' | 'revoke' | 'reinstate' | 'clear_abuse'>('none');
  const [newEmail, setNewEmail] = useState('');
  const [newBusiness, setNewBusiness] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [unbindingDeviceId, setUnbindingDeviceId] = useState<string | null>(null);

  // Issue License state
  const [issuePlan, setIssuePlan] = useState<PlanTier>('claimradar');
  const [issueCycle, setIssueCycle] = useState<'monthly' | 'annual' | 'custom'>('annual');
  const [issueCustomDays, setIssueCustomDays] = useState(90);
  const [issueSeats, setIssueSeats] = useState(1);
  const [issueUtr, setIssueUtr] = useState('');
  const [issuedResult, setIssuedResult] = useState<IssueLicenseResponse | null>(null);
  const [copiedField, setCopiedField] = useState<'none' | 'key' | 'wa'>('none');

  // Update / Extend state
  const [updatePlan, setUpdatePlan] = useState<PlanTier>('claimradar');
  const [bonusDays, setBonusDays] = useState(30);

  // Revoke state (step-up typed confirmation)
  const [revokeReason, setRevokeReason] = useState('');
  const [revokeConfirmText, setRevokeConfirmText] = useState('');

  // Reinstate & Clear Abuse Flag state
  const [reinstateReason, setReinstateReason] = useState('');
  const [clearAbuseReason, setClearAbuseReason] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter((a) =>
      [a.businessName, a.ownerName, a.email, a.phone, a.activeJti].some((v) =>
        v.toLowerCase().includes(q)
      )
    );
  }, [accounts, query]);

  const openIssueModal = (acc: AdminAccount) => {
    setIssuePlan(acc.plan);
    setIssueCycle('annual');
    setIssueCustomDays(90);
    setIssueSeats(acc.seatsTotal);
    setIssueUtr('');
    setIssuedResult(null);
    setCopiedField('none');
    setModalError(null);
    setModal('issue');
  };

  const openUpdateModal = (acc: AdminAccount) => {
    setUpdatePlan(acc.plan);
    setBonusDays(30);
    setModalError(null);
    setModal('update');
  };

  const openRevokeModal = () => {
    setRevokeReason('');
    setRevokeConfirmText('');
    setModalError(null);
    setModal('revoke');
  };

  const openReinstateModal = () => {
    setReinstateReason('');
    setModalError(null);
    setModal('reinstate');
  };

  const openClearAbuseModal = () => {
    setClearAbuseReason('');
    setModalError(null);
    setModal('clear_abuse');
  };

  const copyText = async (text: string, field: 'key' | 'wa') => {
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField('none'), 2000);
    } catch {
      setModalError('Could not copy to clipboard. Select and copy the text manually.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="admin-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8E2D4]/12 p-5">
          <div>
            <h2 className="font-display text-lg font-bold text-[#F2EFE8]">
              Accounts &amp; License Control
            </h2>
            <p className="text-xs text-[#A9A59B]">
              Search by email, phone, business name, or <code className="font-mono">jti</code> to
              manage seats, plans, and instant revocations.
            </p>
          </div>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-[#E8E2D4]/15 bg-[#0B0C0E] px-3 py-2 sm:w-72 sm:flex-none">
              <Search className="h-4 w-4 text-[#8F8B82]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search email, JTI, phone…"
                aria-label="Search accounts"
                className="w-full bg-transparent text-xs text-[#F2EFE8] placeholder:text-[#8F8B82] focus:outline-none"
              />
            </div>
            {onCreateCustomer && (
              <button
                type="button"
                data-testid="add-customer-btn"
                onClick={() => {
                  setNewEmail(query.includes('@') ? query.trim() : '');
                  setNewBusiness('');
                  setNewPhone('');
                  setNewNotes('');
                  setModalError(null);
                  setModal('create_customer');
                }}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#C9A45C] px-3.5 py-2 text-xs font-semibold text-[#14110A] transition hover:bg-[#D4B483]"
              >
                <UserPlus className="h-3.5 w-3.5" /> Add Customer
              </button>
            )}
          </div>
        </div>

        {/* Mobile card list */}
        <div className="divide-y divide-[#E8E2D4]/10 md:hidden">
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-[#8F8B82]">
              No accounts match your filter.
            </div>
          ) : (
            filtered.map((acc) => (
              <button
                key={acc.id}
                type="button"
                onClick={() => onSelectAccount(acc)}
                className="flex w-full flex-col gap-2.5 px-4 py-3.5 text-left transition active:bg-[#181A1F]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-[#F2EFE8]">
                      {acc.businessName}
                    </div>
                    <div className="truncate text-[11px] text-[#A9A59B]">
                      {acc.email}
                    </div>
                  </div>
                  <Badge
                    tone={
                      acc.status === 'active'
                        ? 'success'
                        : acc.status === 'revoked'
                          ? 'danger'
                          : 'warn'
                    }
                  >
                    {acc.status.toUpperCase()}
                  </Badge>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Badge tone="champagne">{TIER_LABELS[acc.plan]}</Badge>
                    <span className="mono-tabular font-mono text-[11px] text-[#A9A59B]">
                      {acc.seatsUsed}/{acc.seatsTotal} seats
                    </span>
                  </div>
                  <div className="text-right">
                    <div className="mono-tabular font-mono text-xs font-semibold text-[#F2EFE8]">
                      {formatPaiseINR(acc.mrrPaise)}
                    </div>
                    <div className="mono-tabular font-mono text-[10px] text-[#E3C896]">
                      {formatRelativeDays(acc.expiresAt)}
                    </div>
                  </div>
                </div>
              </button>
            ))
          )}
        </div>

        {/* Desktop table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="border-b border-[#E8E2D4]/12 bg-[#181A1F] text-[#8F8B82]">
              <tr>
                <th className="px-4 py-3">Business / Owner</th>
                <th className="px-4 py-3">Contact / JTI</th>
                <th className="px-4 py-3">Tier</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Seats</th>
                <th className="px-4 py-3 text-right">MRR</th>
                <th className="px-4 py-3 text-right">Expiry (IST)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8E2D4]/10">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs text-[#8F8B82]">
                    No accounts match your filter.
                  </td>
                </tr>
              ) : (
                filtered.map((acc) => (
                <tr
                  key={acc.id}
                  onClick={() => onSelectAccount(acc)}
                  className="cursor-pointer hover:bg-[#181A1F]/80"
                >
                  <td className="px-4 py-3">
                    <div className="font-semibold text-[#F2EFE8]">{acc.businessName}</div>
                    <div className="text-[11px] text-[#A9A59B]">{acc.ownerName}</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px]">
                    <div className="text-[#F2EFE8]">
                      <MaskedValue value={acc.email} kind="email" />
                    </div>
                    <div className="text-[#8F8B82]">
                      {acc.phone} · {acc.activeJti}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone="champagne">{TIER_LABELS[acc.plan]}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    <Badge
                      tone={
                        acc.status === 'active'
                          ? 'success'
                          : acc.status === 'revoked'
                            ? 'danger'
                            : 'warn'
                      }
                    >
                      {acc.status.toUpperCase()}
                    </Badge>
                  </td>
                  <td className="mono-tabular px-4 py-3 text-right font-mono text-[#F2EFE8]">
                    {acc.seatsUsed} / {acc.seatsTotal}
                  </td>
                  <td className="mono-tabular px-4 py-3 text-right font-mono font-semibold text-[#F2EFE8]">
                    {formatPaiseINR(acc.mrrPaise)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="mono-tabular font-mono text-[#E3C896]">
                      {formatRelativeDays(acc.expiresAt)}
                    </div>
                    <div className="font-mono text-[10px] text-[#8F8B82]">
                      {formatISTShort(acc.expiresAt)}
                    </div>
                  </td>
                </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Slide-over Account Drawer */}
      {selectedAccount && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`Account details for ${selectedAccount.businessName}`}
        >
          <div className="flex h-full w-full max-w-xl flex-col border-l border-[#E8E2D4]/15 bg-[#121316] shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E8E2D4]/12 p-4 sm:p-5">
              <div className="min-w-0">
                <h3 className="truncate font-display text-lg font-bold text-[#F2EFE8] sm:text-xl">
                  {selectedAccount.businessName}
                </h3>
                <p className="mt-0.5 text-xs text-[#A9A59B]">
                  {selectedAccount.ownerName} · <span className="break-all">{selectedAccount.email}</span> ·{' '}
                  <span className="whitespace-nowrap">{selectedAccount.phone}</span>
                </p>
              </div>
              <button
                type="button"
                aria-label="Close drawer"
                onClick={() => {
                  setModal('none');
                  onSelectAccount(null);
                }}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#8F8B82] hover:bg-[#1F2228] hover:text-[#F2EFE8]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-4 pb-8 sm:p-5">
              {selectedAccount.abuseFlagged && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D9534A]/40 bg-[#D9534A]/10 px-3.5 py-2.5 text-xs text-[#E88A82]"
                >
                  <div>
                    <div className="font-semibold">Abuse Flag Active</div>
                    <div className="text-[11px] text-[#E88A82]/90">
                      {selectedAccount.abuseReason ?? 'Potential key sharing detected.'}
                    </div>
                  </div>
                  {onClearAbuseFlag && (
                    <button
                      type="button"
                      disabled={!selectedAccount.activeJti}
                      onClick={openClearAbuseModal}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#D4B483]/45 bg-[#D4B483]/15 px-2.5 py-1.5 text-[11px] font-semibold text-[#E3C896] hover:bg-[#D4B483]/25 disabled:opacity-40"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" /> Clear Abuse Flag
                    </button>
                  )}
                </div>
              )}

              {/* Action Buttons */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => openIssueModal(selectedAccount)}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#C9A45C] px-3 py-2 text-xs font-semibold text-[#14110A] hover:bg-[#B8923F]"
                >
                  <KeyRound className="h-3.5 w-3.5 shrink-0" /> Issue License
                </button>
                <button
                  type="button"
                  disabled={!selectedAccount.activeJti}
                  onClick={() => openUpdateModal(selectedAccount)}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#D4B483]/40 bg-[#D4B483]/12 px-3 py-2 text-xs font-semibold text-[#E3C896] hover:bg-[#D4B483]/20 disabled:opacity-40"
                >
                  <CalendarPlus className="h-3.5 w-3.5 shrink-0" /> Plan / Extend
                </button>
                {selectedAccount.status === 'revoked' && onReinstateLicense ? (
                  <button
                    type="button"
                    disabled={!selectedAccount.activeJti}
                    onClick={openReinstateModal}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#6CC29A]/40 bg-[#6CC29A]/12 px-3 py-2 text-xs font-semibold text-[#6CC29A] hover:bg-[#6CC29A]/20 disabled:opacity-40"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" /> Reinstate License
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!selectedAccount.activeJti}
                    onClick={openRevokeModal}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#D9534A]/40 bg-[#D9534A]/12 px-3 py-2 text-xs font-semibold text-[#E88A82] hover:bg-[#D9534A]/20 disabled:opacity-40"
                  >
                    <Ban className="h-3.5 w-3.5" /> Revoke Key
                  </button>
                )}
              </div>

              {/* Active Devices */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-[#8F8B82]">
                    Active Devices ({selectedAccount.devices.length} / {selectedAccount.seatsTotal})
                  </h4>
                </div>
                {selectedAccount.devices.length === 0 ? (
                  <div className="admin-card-soft p-3 text-xs text-[#8F8B82]">
                    No bound devices. Next activation binds automatically.
                  </div>
                ) : (
                  selectedAccount.devices.map((dev) => (
                    <div
                      key={dev.id}
                      className="admin-card-soft flex items-center justify-between gap-3 p-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#F2EFE8]">{dev.label}</div>
                        <div className="truncate font-mono text-[10px] text-[#8F8B82]">
                          {dev.fingerprintSha} · {dev.platform}
                        </div>
                        <div className="font-mono text-[10px] text-[#A9A59B]">
                          Last seen: {formatISTShort(dev.lastSeenAt)}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={unbindingDeviceId === dev.id}
                        onClick={async () => {
                          setUnbindingDeviceId(dev.id);
                          try {
                            await onUnbindDevice(selectedAccount.id, dev.id);
                          } catch {
                            // Error banner surfaced by parent App
                          } finally {
                            setUnbindingDeviceId(null);
                          }
                        }}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#E8E2D4]/15 bg-[#1F2228] px-2.5 py-1.5 text-[11px] font-semibold text-[#E3C896] hover:border-[#D4B483]/50 disabled:opacity-50"
                      >
                        {unbindingDeviceId === dev.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <MonitorOff className="h-3 w-3" />
                        )}{' '}
                        Reset / Unbind
                      </button>
                    </div>
                  ))
                )}
              </div>

              {/* Plan History */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#8F8B82]">
                  Plan &amp; License History
                </h4>
                {selectedAccount.licenseHistory.map((lic) => (
                  <div key={lic.id} className="admin-card-soft space-y-1 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-[#E3C896]">{lic.jti}</span>
                      <Badge
                        tone={
                          lic.status === 'active'
                            ? 'success'
                            : lic.status === 'revoked'
                              ? 'danger'
                              : 'warn'
                        }
                      >
                        {lic.status}
                      </Badge>
                    </div>
                    <div className="text-[#F2EFE8]">
                      {TIER_LABELS[lic.plan]} · {lic.seats} seat{lic.seats > 1 ? 's' : ''}
                    </div>
                    <div className="font-mono text-[10px] text-[#8F8B82]">
                      Issued: {formatIST(lic.issuedAt)}
                    </div>
                    <div className="font-mono text-[10px] text-[#8F8B82]">
                      Expires: {formatIST(lic.expiresAt)}
                    </div>
                    {lic.revokedReason && (
                      <div className="text-[11px] text-[#E88A82]">Reason: {lic.revokedReason}</div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Confirmation Modals */}
          {modal === 'issue' && (
            <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4">
              <div className="admin-card max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto p-5 sm:p-6">
                <div className="flex items-center justify-between">
                  <h4 className="font-display text-lg font-bold text-[#F2EFE8]">
                    Issue New ES256 License
                  </h4>
                  <button
                    type="button"
                    aria-label="Close issue license modal"
                    disabled={submitting}
                    onClick={() => {
                      setModalError(null);
                      setModal('none');
                    }}
                    className="text-[#8F8B82] hover:text-[#F2EFE8] disabled:opacity-40"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {!issuedResult ? (
                  <>
                    <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                      <label className="space-y-1">
                        <span className="text-[#A9A59B]">Tier</span>
                        <select
                          value={issuePlan}
                          onChange={(e) => setIssuePlan(e.target.value as PlanTier)}
                          className="w-full rounded-lg border border-[#E8E2D4]/15 bg-[#0B0C0E] px-2.5 py-2 text-[#F2EFE8]"
                        >
                          <option value="starter">Starter Station</option>
                          <option value="claimradar">ClaimRadar Pro</option>
                          <option value="warehouse">Warehouse 3-Table</option>
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-[#A9A59B]">Billing Cycle</span>
                        <select
                          value={issueCycle}
                          onChange={(e) =>
                            setIssueCycle(e.target.value as 'monthly' | 'annual' | 'custom')
                          }
                          className="w-full rounded-lg border border-[#E8E2D4]/15 bg-[#0B0C0E] px-2.5 py-2 text-[#F2EFE8]"
                        >
                          <option value="monthly">Monthly (30d)</option>
                          <option value="annual">Annual (365d)</option>
                          <option value="custom">Custom days</option>
                        </select>
                      </label>
                      {issueCycle === 'custom' && (
                        <label className="space-y-1">
                          <span className="text-[#A9A59B]">Custom Days</span>
                          <input
                            type="number"
                            min={1}
                            max={730}
                            value={issueCustomDays}
                            onChange={(e) =>
                              setIssueCustomDays(
                                Math.max(1, Math.min(730, Math.round(Number(e.target.value) || 30)))
                              )
                            }
                            className="w-full rounded-lg border border-[#E8E2D4]/15 bg-[#0B0C0E] px-2.5 py-2 text-[#F2EFE8]"
                          />
                        </label>
                      )}
                      <label className="space-y-1">
                        <span className="text-[#A9A59B]">Seats (1–10)</span>
                        <input
                          type="number"
                          min={1}
                          max={10}
                          value={issueSeats}
                          onChange={(e) =>
                            setIssueSeats(Math.max(1, Math.min(10, Number(e.target.value) || 1)))
                          }
                          className="w-full rounded-lg border border-[#E8E2D4]/15 bg-[#0B0C0E] px-2.5 py-2 text-[#F2EFE8]"
                        />
                      </label>
                      <label className="space-y-1 sm:col-span-2">
                        <span className="text-[#A9A59B]">Payment Reference / UTR (required)</span>
                        <input
                          type="text"
                          value={issueUtr}
                          onChange={(e) => setIssueUtr(e.target.value)}
                          placeholder="e.g. UTR4321987654 or pay_Pz..."
                          className="w-full rounded-lg border border-[#E8E2D4]/15 bg-[#0B0C0E] px-2.5 py-2 font-mono text-[#F2EFE8]"
                        />
                      </label>
                    </div>
                    {modalError && (
                      <div
                        role="alert"
                        className="rounded-lg border border-[#D9534A]/45 bg-[#D9534A]/12 px-3 py-2 text-xs text-[#E88A82]"
                      >
                        {modalError}
                      </div>
                    )}
                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => {
                          setModalError(null);
                          setModal('none');
                        }}
                        className="rounded-xl border border-[#E8E2D4]/15 px-4 py-2 text-xs text-[#A9A59B] disabled:opacity-40"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={issueUtr.trim().length < 6 || submitting}
                        onClick={async () => {
                          setModalError(null);
                          setSubmitting(true);
                          try {
                            const req: IssueLicenseRequest = {
                              accountId: selectedAccount.id,
                              plan: issuePlan,
                              billingCycle: issueCycle,
                              customDays: issueCustomDays,
                              seats: issueSeats,
                              paymentRef: issueUtr.trim()
                            };
                            const res = await onIssueLicense(selectedAccount, req);
                            setIssuedResult(res);
                          } catch (err: unknown) {
                            setModalError(
                              err instanceof Error ? err.message : 'Failed to issue license.'
                            );
                          } finally {
                            setSubmitting(false);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#C9A45C] px-4 py-2 text-xs font-semibold text-[#14110A] disabled:opacity-40"
                      >
                        {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        {submitting ? 'Issuing…' : 'Generate License Key'}
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="space-y-3 text-xs">
                    <div className="admin-card-soft space-y-2 p-3">
                      <div className="font-semibold text-[#6CC29A]">
                        License Issued · JTI: {issuedResult.jti}
                      </div>
                      <pre className="max-h-24 overflow-auto break-all font-mono text-[10px] text-[#E3C896]">
                        {issuedResult.token}
                      </pre>
                      <button
                        type="button"
                        onClick={() => void copyText(issuedResult.token, 'key')}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#C9A45C] px-3 py-1.5 text-[11px] font-semibold text-[#14110A]"
                      >
                        {copiedField === 'key' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        {copiedField === 'key' ? 'Key Copied' : 'Copy ES256 Key'}
                      </button>
                    </div>
                    <div className="admin-card-soft space-y-2 p-3">
                      <div className="font-semibold text-[#F2EFE8]">WhatsApp Delivery Template</div>
                      <pre className="max-h-32 overflow-auto whitespace-pre-wrap font-mono text-[10px] text-[#A9A59B]">
                        {issuedResult.whatsappTemplate}
                      </pre>
                      <button
                        type="button"
                        onClick={() => void copyText(issuedResult.whatsappTemplate, 'wa')}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#D4B483]/40 px-3 py-1.5 text-[11px] font-semibold text-[#E3C896]"
                      >
                        {copiedField === 'wa' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        {copiedField === 'wa' ? 'Template Copied' : 'Copy WhatsApp Message'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {modal === 'update' && (
            <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4">
              <div className="admin-card w-full max-w-md space-y-4 p-6">
                <h4 className="font-display text-lg font-bold text-[#F2EFE8]">
                  Update Plan / Extend Expiry
                </h4>
                <p className="text-xs text-[#A9A59B]">
                  Triggers automatic <code className="font-mono text-[#E3C896]">license-sync</code>{' '}
                  push to bound devices.
                </p>
                <div className="space-y-3 text-xs">
                  <label className="block space-y-1">
                    <span className="text-[#A9A59B]">Plan Tier</span>
                    <select
                      value={updatePlan}
                      onChange={(e) => setUpdatePlan(e.target.value as PlanTier)}
                      className="w-full rounded-lg border border-[#E8E2D4]/15 bg-[#0B0C0E] px-2.5 py-2 text-[#F2EFE8]"
                    >
                      <option value="starter">Starter Station</option>
                      <option value="claimradar">ClaimRadar Pro</option>
                      <option value="warehouse">Warehouse 3-Table</option>
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[#A9A59B]">Add Bonus Days</span>
                    <input
                      type="number"
                      min={0}
                      max={365}
                      value={bonusDays}
                      onChange={(e) =>
                        setBonusDays(Math.max(0, Math.min(365, Math.round(Number(e.target.value) || 0))))
                      }
                      className="w-full rounded-lg border border-[#E8E2D4]/15 bg-[#0B0C0E] px-2.5 py-2 text-[#F2EFE8]"
                    />
                  </label>
                </div>
                {modalError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-[#D9534A]/45 bg-[#D9534A]/12 px-3 py-2 text-xs text-[#E88A82]"
                  >
                    {modalError}
                  </div>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setModalError(null);
                      setModal('none');
                    }}
                    className="rounded-xl border border-[#E8E2D4]/15 px-4 py-2 text-xs text-[#A9A59B] disabled:opacity-40"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={async () => {
                      setModalError(null);
                      setSubmitting(true);
                      try {
                        await onUpdatePlanOrExtend(selectedAccount.id, updatePlan, bonusDays);
                        setModal('none');
                      } catch (err: unknown) {
                        setModalError(
                          err instanceof Error ? err.message : 'Failed to update license.'
                        );
                      } finally {
                        setSubmitting(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#C9A45C] px-4 py-2 text-xs font-semibold text-[#14110A] disabled:opacity-40"
                  >
                    {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {submitting ? 'Syncing…' : 'Confirm & Sync'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {modal === 'revoke' && (
            <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4">
              <div className="admin-card w-full max-w-md space-y-4 border-[#D9534A]/40 p-6">
                <h4 className="font-display text-lg font-bold text-[#E88A82]">
                  Revoke / Kill-Switch License
                </h4>
                <p className="text-xs text-[#A9A59B]">
                  Immediately revokes <code className="font-mono">{selectedAccount.activeJti}</code>{' '}
                  globally. A written reason is mandatory for the immutable audit log.
                </p>
                <textarea
                  rows={3}
                  value={revokeReason}
                  onChange={(e) => setRevokeReason(e.target.value)}
                  placeholder="Enter revocation reason (min 5 characters)…"
                  className="w-full rounded-lg border border-[#D9534A]/35 bg-[#0B0C0E] p-2.5 text-xs text-[#F2EFE8] focus:border-[#E88A82] focus:outline-none"
                />
                <label className="block space-y-1 text-xs">
                  <span className="text-[#A9A59B]">
                    Step-up confirmation: type <code className="font-mono text-[#E88A82]">REVOKE</code> to proceed
                  </span>
                  <input
                    type="text"
                    value={revokeConfirmText}
                    onChange={(e) => setRevokeConfirmText(e.target.value)}
                    placeholder="REVOKE"
                    className="w-full rounded-lg border border-[#D9534A]/35 bg-[#0B0C0E] px-2.5 py-2 font-mono text-[#F2EFE8] focus:border-[#E88A82] focus:outline-none"
                  />
                </label>
                {modalError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-[#D9534A]/45 bg-[#D9534A]/12 px-3 py-2 text-xs text-[#E88A82]"
                  >
                    {modalError}
                  </div>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setModalError(null);
                      setModal('none');
                    }}
                    className="rounded-xl border border-[#E8E2D4]/15 px-4 py-2 text-xs text-[#A9A59B] disabled:opacity-40"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={
                      submitting ||
                      revokeReason.trim().length < 5 ||
                      revokeConfirmText.trim() !== 'REVOKE'
                    }
                    onClick={async () => {
                      setModalError(null);
                      setSubmitting(true);
                      try {
                        await onRevokeLicense(selectedAccount.id, revokeReason.trim());
                        setModal('none');
                      } catch (err: unknown) {
                        setModalError(
                          err instanceof Error ? err.message : 'Failed to revoke license.'
                        );
                      } finally {
                        setSubmitting(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#B3382F] px-4 py-2 text-xs font-semibold text-white disabled:opacity-40"
                  >
                    {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {submitting ? 'Revoking…' : 'Confirm Global Revocation'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {modal === 'reinstate' && onReinstateLicense && (
            <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4">
              <div className="admin-card w-full max-w-md space-y-4 border-[#6CC29A]/40 p-6">
                <h4 className="font-display text-lg font-bold text-[#6CC29A]">
                  Reinstate License
                </h4>
                <p className="text-xs text-[#A9A59B]">
                  Removes <code className="font-mono">{selectedAccount.activeJti}</code> from the
                  revocation list and restores active status. Provide a reason for the audit log.
                </p>
                <textarea
                  rows={3}
                  value={reinstateReason}
                  onChange={(e) => setReinstateReason(e.target.value)}
                  placeholder="Enter reinstatement reason (min 5 characters)…"
                  className="w-full rounded-lg border border-[#6CC29A]/35 bg-[#0B0C0E] p-2.5 text-xs text-[#F2EFE8] focus:border-[#6CC29A] focus:outline-none"
                />
                {modalError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-[#D9534A]/45 bg-[#D9534A]/12 px-3 py-2 text-xs text-[#E88A82]"
                  >
                    {modalError}
                  </div>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setModalError(null);
                      setModal('none');
                    }}
                    className="rounded-xl border border-[#E8E2D4]/15 px-4 py-2 text-xs text-[#A9A59B] disabled:opacity-40"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={submitting || reinstateReason.trim().length < 5}
                    onClick={async () => {
                      setModalError(null);
                      setSubmitting(true);
                      try {
                        await onReinstateLicense(selectedAccount.id, reinstateReason.trim());
                        setModal('none');
                      } catch (err: unknown) {
                        setModalError(
                          err instanceof Error ? err.message : 'Failed to reinstate license.'
                        );
                      } finally {
                        setSubmitting(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#2F7A55] px-4 py-2 text-xs font-semibold text-white disabled:opacity-40"
                  >
                    {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {submitting ? 'Reinstating…' : 'Confirm Reinstatement'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {modal === 'clear_abuse' && onClearAbuseFlag && (
            <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4">
              <div className="admin-card w-full max-w-md space-y-4 border-[#D4B483]/40 p-6">
                <h4 className="font-display text-lg font-bold text-[#E3C896]">
                  Clear Abuse Flag
                </h4>
                <p className="text-xs text-[#A9A59B]">
                  Clears the abuse flag on{' '}
                  <code className="font-mono">{selectedAccount.activeJti}</code>. Provide a written
                  reason for the immutable audit log.
                </p>
                <textarea
                  rows={3}
                  value={clearAbuseReason}
                  onChange={(e) => setClearAbuseReason(e.target.value)}
                  placeholder="Enter review reason (min 5 characters)…"
                  className="w-full rounded-lg border border-[#D4B483]/35 bg-[#0B0C0E] p-2.5 text-xs text-[#F2EFE8] focus:border-[#E3C896] focus:outline-none"
                />
                {modalError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-[#D9534A]/45 bg-[#D9534A]/12 px-3 py-2 text-xs text-[#E88A82]"
                  >
                    {modalError}
                  </div>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setModalError(null);
                      setModal('none');
                    }}
                    className="rounded-xl border border-[#E8E2D4]/15 px-4 py-2 text-xs text-[#A9A59B] disabled:opacity-40"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={submitting || clearAbuseReason.trim().length < 5}
                    onClick={async () => {
                      setModalError(null);
                      setSubmitting(true);
                      try {
                        await onClearAbuseFlag(selectedAccount.id, clearAbuseReason.trim());
                        setModal('none');
                      } catch (err: unknown) {
                        setModalError(
                          err instanceof Error ? err.message : 'Failed to clear abuse flag.'
                        );
                      } finally {
                        setSubmitting(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#C9A45C] px-4 py-2 text-xs font-semibold text-[#14110A] disabled:opacity-40"
                  >
                    {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {submitting ? 'Clearing…' : 'Confirm Clear Flag'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {modal === 'create_customer' && onCreateCustomer && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4">
          <div className="admin-card max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto p-5 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="add-customer-title">
            <div className="flex items-center justify-between">
              <h4 id="add-customer-title" className="font-display text-lg font-bold text-[#F2EFE8]">
                Add Customer Account
              </h4>
              <button
                type="button"
                aria-label="Close add customer modal"
                disabled={submitting}
                onClick={() => {
                  setModalError(null);
                  setModal('none');
                }}
                className="text-[#8F8B82] hover:text-[#F2EFE8] disabled:opacity-40"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="text-[#A9A59B]">Email (required)</span>
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="seller@gmail.com"
                  className="w-full rounded-lg border border-[#E8E2D4]/15 bg-[#0B0C0E] px-2.5 py-2 text-[#F2EFE8] placeholder:text-[#8F8B82]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[#A9A59B]">Business / Store Name</span>
                <input
                  type="text"
                  value={newBusiness}
                  onChange={(e) => setNewBusiness(e.target.value)}
                  placeholder="e.g. Jaipur Looms"
                  className="w-full rounded-lg border border-[#E8E2D4]/15 bg-[#0B0C0E] px-2.5 py-2 text-[#F2EFE8] placeholder:text-[#8F8B82]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[#A9A59B]">Phone (optional)</span>
                <input
                  type="tel"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="+91 98XXXXXXXX"
                  className="w-full rounded-lg border border-[#E8E2D4]/15 bg-[#0B0C0E] px-2.5 py-2 text-[#F2EFE8] placeholder:text-[#8F8B82]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[#A9A59B]">Notes (optional)</span>
                <input
                  type="text"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="e.g. Owner test account"
                  className="w-full rounded-lg border border-[#E8E2D4]/15 bg-[#0B0C0E] px-2.5 py-2 text-[#F2EFE8] placeholder:text-[#8F8B82]"
                />
              </label>
            </div>
            {modalError && (
              <div className="rounded-lg border border-[#D9534A]/40 bg-[#D9534A]/10 px-3 py-2 text-xs text-[#F2A6A0]">
                {modalError}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setModalError(null);
                  setModal('none');
                }}
                className="rounded-xl border border-[#E8E2D4]/15 px-3.5 py-2 text-xs text-[#A9A59B] hover:text-[#F2EFE8] disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="confirm-add-customer-btn"
                disabled={!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail.trim()) || submitting}
                onClick={async () => {
                  setModalError(null);
                  setSubmitting(true);
                  try {
                    const created = await onCreateCustomer({
                      email: newEmail.trim().toLowerCase(),
                      businessName: newBusiness.trim() || undefined,
                      phone: newPhone.trim() || undefined,
                      notes: newNotes.trim() || undefined
                    });
                    setModal('none');
                    setQuery(created.email);
                    onSelectAccount(created);
                  } catch (err: unknown) {
                    setModalError(err instanceof Error ? err.message : 'Failed to add customer.');
                  } finally {
                    setSubmitting(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#C9A45C] px-4 py-2 text-xs font-semibold text-[#14110A] disabled:opacity-40"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {submitting ? 'Adding…' : 'Add Customer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

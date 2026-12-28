import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  CreditCard,
  FileClock,
  Lock,
  LogOut,
  Search,
  Settings2,
  ShieldCheck,
  Users
} from 'lucide-react';
import { ADMIN_ENV, IDLE_TIMEOUT_MS, IDLE_WARNING_MS } from './config/env';
import {
  adminApi,
  buildSimulatedIssuedLicense,
  EMPTY_SYSTEM_STATE,
  getPlanMonthlyMrrPaise,
  INITIAL_PREVIEW_ACCOUNTS,
  INITIAL_PREVIEW_AUDIT,
  INITIAL_PREVIEW_SYSTEM,
  INITIAL_PREVIEW_WEBHOOKS
} from './lib/adminApi';
import { formatIST } from './lib/format';
import { getSupabaseClient } from './lib/supabase';
import type {
  AdminAccount,
  AdminNavTab,
  AuditLogEntry,
  IssueLicenseRequest,
  PlanTier,
  SystemControlsState,
  SystemFlagKey,
  WebhookEventRow
} from './types';
import { Badge } from './components/AdminUi';
import { CommandBar } from './components/CommandBar';
import { LoginMfaGate, type AuthSession } from './components/LoginMfaGate';
import { OverviewView } from './views/OverviewView';
import { AccountsView } from './views/AccountsView';
import { PaymentsView } from './views/PaymentsView';
import { AuditLogView } from './views/AuditLogView';
import { SystemControlsView } from './views/SystemControlsView';

const NAV_ITEMS: { id: AdminNavTab; label: string; icon: typeof Activity }[] = [
  { id: 'overview', label: 'Command Overview', icon: Activity },
  { id: 'accounts', label: 'Accounts & Licenses', icon: Users },
  { id: 'payments', label: 'Payments & Webhooks', icon: CreditCard },
  { id: 'audit', label: 'Audit Log', icon: FileClock },
  { id: 'system', label: 'System & Plans', icon: Settings2 }
];

export default function App() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [lockReason, setLockReason] = useState<string | undefined>(undefined);
  const [tab, setTab] = useState<AdminNavTab>('overview');
  const [nowIst, setNowIst] = useState(() => formatIST(Date.now()));

  const [accounts, setAccounts] = useState<AdminAccount[]>(
    import.meta.env.DEV ? INITIAL_PREVIEW_ACCOUNTS : []
  );
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [webhooks, setWebhooks] = useState<WebhookEventRow[]>(
    import.meta.env.DEV ? INITIAL_PREVIEW_WEBHOOKS : []
  );
  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>(
    import.meta.env.DEV ? INITIAL_PREVIEW_AUDIT : []
  );
  const [system, setSystem] = useState<SystemControlsState>(
    import.meta.env.DEV ? INITIAL_PREVIEW_SYSTEM : EMPTY_SYSTEM_STATE
  );
  const [apiError, setApiError] = useState<string | null>(null);
  const [commandOpen, setCommandOpen] = useState(false);
  const [idleRemainingMs, setIdleRemainingMs] = useState(IDLE_TIMEOUT_MS);
  const [apiLatencyMs, setApiLatencyMs] = useState<number | null>(null);
  const lastActivityRef = useRef(0);

  const selectedAccount = accounts.find((a) => a.id === selectedAccountId) ?? null;

  const signOut = useCallback(async (reason?: string) => {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut().catch(() => {});
    }
    setSession(null);
    setSelectedAccountId(null);
    setCommandOpen(false);
    setApiError(null);
    setApiLatencyMs(null);
    setIdleRemainingMs(IDLE_TIMEOUT_MS);
    // Clear all in-memory admin data immediately on lock / sign-out
    setAccounts(import.meta.env.DEV ? INITIAL_PREVIEW_ACCOUNTS : []);
    setWebhooks(import.meta.env.DEV ? INITIAL_PREVIEW_WEBHOOKS : []);
    setAuditLog(import.meta.env.DEV ? INITIAL_PREVIEW_AUDIT : []);
    setSystem(import.meta.env.DEV ? INITIAL_PREVIEW_SYSTEM : EMPTY_SYSTEM_STATE);
    setLockReason(reason);
  }, []);

  // Global Ctrl+K command bar shortcut
  useEffect(() => {
    if (!session) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [session]);

  // 15-minute idle auto-lock with 60-second warning countdown
  useEffect(() => {
    if (!session) return;
    lastActivityRef.current = Date.now();

    const resetTimer = () => {
      lastActivityRef.current = Date.now();
    };

    const tick = window.setInterval(() => {
      const remaining = Math.max(0, IDLE_TIMEOUT_MS - (Date.now() - lastActivityRef.current));
      setIdleRemainingMs(remaining);
      if (remaining === 0) {
        void signOut('Session automatically locked after 15 minutes of inactivity.');
      }
    }, 1000);

    const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
    for (const ev of events) window.addEventListener(ev, resetTimer, { passive: true });
    return () => {
      window.clearInterval(tick);
      for (const ev of events) window.removeEventListener(ev, resetTimer);
    };
  }, [session, signOut]);

  useEffect(() => {
    const id = window.setInterval(() => setNowIst(formatIST(Date.now())), 1000);
    return () => window.clearInterval(id);
  }, []);

  const refreshAuditLogs = useCallback(async () => {
    if (!session || session.previewMode || !ADMIN_ENV.isConfigured) return;
    try {
      const audRes = await adminApi.listAuditLogs({ accessToken: session.accessToken });
      if (Array.isArray(audRes?.logs)) setAuditLog(audRes.logs);
    } catch {
      // Keep existing audit log view if background refresh fails
    }
  }, [session]);

  // Keep live Supabase access token synced after silent refresh (avoid stale 1h JWTs)
  const isLiveSession = Boolean(session && !session.previewMode);
  useEffect(() => {
    if (!isLiveSession) return;
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const { data: subscription } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'SIGNED_OUT') {
        void signOut('Your session ended. Please sign in again.');
        return;
      }
      if (event === 'TOKEN_REFRESHED' && nextSession?.access_token) {
        setSession((prev) =>
          prev && !prev.previewMode ? { ...prev, accessToken: nextSession.access_token } : prev
        );
      }
    });
    return () => {
      subscription.subscription.unsubscribe();
    };
  }, [isLiveSession, signOut]);

  // Load live data from admin-api whenever authenticated in live mode
  useEffect(() => {
    if (!session || session.previewMode || !ADMIN_ENV.isConfigured) return;
    let cancelled = false;
    const opts = { accessToken: session.accessToken };
    const t0 = performance.now();

    void Promise.all([
      adminApi.getOverview(opts),
      adminApi.getSystemFlags(opts),
      adminApi.listCustomers(opts),
      adminApi.listWebhooks(opts),
      adminApi.listAuditLogs(opts)
    ])
      .then(([overview, flagsRes, custRes, whRes, audRes]) => {
        if (cancelled) return;
        setApiError(null);
        setApiLatencyMs(Math.round(performance.now() - t0));
        if (Array.isArray(custRes?.customers)) setAccounts(custRes.customers);
        if (Array.isArray(whRes?.events)) setWebhooks(whRes.events);
        if (Array.isArray(audRes?.logs)) setAuditLog(audRes.logs);

        const ov = overview?.data ?? overview;
        setSystem((prev) => ({
          ...prev,
          activeJwtKid:
            typeof ov?.activeJwtKid === 'string' ? ov.activeJwtKid : prev.activeJwtKid,
          manualSalesCount:
            typeof ov?.manualSalesCount === 'number'
              ? ov.manualSalesCount
              : prev.manualSalesCount,
          manualSalesMilestone:
            typeof ov?.manualSalesMilestone === 'number'
              ? ov.manualSalesMilestone
              : prev.manualSalesMilestone,
          razorpaySubscriptionsUnlocked:
            typeof ov?.razorpaySubscriptionsUnlocked === 'boolean'
              ? ov.razorpaySubscriptionsUnlocked
              : prev.razorpaySubscriptionsUnlocked,
          webhookSuccessRatePct:
            typeof ov?.webhookSuccessRatePct === 'number'
              ? ov.webhookSuccessRatePct
              : prev.webhookSuccessRatePct,
          revenueTrend30d: Array.isArray(ov?.revenueTrend30d)
            ? ov.revenueTrend30d
            : prev.revenueTrend30d,
          notices: flagsRes?.flags ? { ...prev.notices, ...flagsRes.flags } : prev.notices
        }));
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setApiError(err instanceof Error ? err.message : 'Unable to reach admin API.');
      });

    return () => {
      cancelled = true;
    };
  }, [session]);

  const appendAudit = (
    action: string,
    target: string,
    before: Record<string, unknown> | null,
    after: Record<string, unknown> | null,
    reason?: string
  ) => {
    setAuditLog((prev) => [
      {
        id: `aud_${Date.now().toString(36)}`,
        actorEmail: session?.email ?? 'unknown',
        action,
        target,
        before,
        after,
        reason,
        createdAt: Date.now()
      },
      ...prev
    ]);
  };

  if (!session) {
    return (
      <LoginMfaGate
        reason={lockReason}
        onAuthenticated={(next) => {
          setLockReason(undefined);
          setIdleRemainingMs(IDLE_TIMEOUT_MS);
          setSession(next);
        }}
      />
    );
  }

  return (
    <div className="flex min-h-screen bg-[#0B0C0E] text-[#F2EFE8]">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[#E8E2D4]/12 bg-[#121316] p-4 md:flex">
        <div className="mb-6 flex items-center gap-2.5 border-b border-[#E8E2D4]/12 pb-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#D4B483]/35 bg-[#D4B483]/12 text-[#D4B483]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="font-display text-sm font-bold text-[#F2EFE8]">SABOOT Admin</div>
            <div className="font-mono text-[10px] text-[#8F8B82]">admin.saboot.in</div>
          </div>
        </div>

        <nav className="space-y-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition ${
                  active
                    ? 'border border-[#D4B483]/40 bg-[#D4B483]/12 text-[#E3C896]'
                    : 'border border-transparent text-[#A9A59B] hover:bg-[#1F2228] hover:text-[#F2EFE8]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-auto space-y-2 border-t border-[#E8E2D4]/12 pt-4">
          <div className="truncate font-mono text-[10px] text-[#A9A59B]">{session.email}</div>
          <div className="flex items-center gap-1.5">
            <Badge tone="success">MFA aal2</Badge>
            {session.previewMode && <Badge tone="warn">SIMULATED</Badge>}
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#E8E2D4]/15 bg-[#181A1F] px-3 py-2 text-xs font-semibold text-[#A9A59B] hover:text-[#F2EFE8]"
          >
            <LogOut className="h-3.5 w-3.5" /> Lock &amp; Sign Out
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-2 border-b border-[#E8E2D4]/12 bg-[#121316]/90 px-3 py-2.5 sm:gap-3 sm:px-6 sm:py-3">
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate font-display text-sm font-bold text-[#F2EFE8] sm:text-base">
              {NAV_ITEMS.find((n) => n.id === tab)?.label}
            </span>
            {session.previewMode && (
              <span className="hidden sm:inline-flex">
                <Badge tone="warn">SIMULATED PREVIEW — NO LIVE WRITES</Badge>
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Open command search"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E8E2D4]/15 bg-[#181A1F] text-[#D4B483] hover:border-[#D4B483]/45 hover:text-[#F2EFE8] sm:hidden"
            >
              <Search className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Open command search"
              className="hidden items-center gap-2 rounded-lg border border-[#E8E2D4]/15 bg-[#181A1F] px-2.5 py-1 text-xs text-[#A9A59B] hover:border-[#D4B483]/45 hover:text-[#F2EFE8] sm:inline-flex"
            >
              <Search className="h-3.5 w-3.5 text-[#D4B483]" />
              <span>Search…</span>
              <kbd className="rounded border border-[#E8E2D4]/15 bg-[#0B0C0E] px-1 font-mono text-[10px] text-[#8F8B82]">
                ⌃K
              </kbd>
            </button>
            <span className="mono-tabular hidden font-mono text-[11px] text-[#8F8B82] lg:inline">
              {nowIst}
            </span>
            <button
              type="button"
              onClick={() => void signOut('Session locked manually by administrator.')}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#D4B483]/35 bg-[#D4B483]/10 px-2.5 py-1 text-xs font-semibold text-[#E3C896] hover:bg-[#D4B483]/20"
            >
              <Lock className="h-3 w-3 shrink-0" /> Lock Now
            </button>
          </div>
        </header>

        {/* System Health & Environment Strip */}
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-[#E8E2D4]/10 bg-[#0F1013] px-3 py-1.5 font-mono text-[10px] text-[#8F8B82] sm:px-6">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5">
            <span>
              API:{' '}
              <strong className={apiError ? 'text-[#E88A82]' : 'text-[#6CC29A]'}>
                {session.previewMode
                  ? 'SIMULATED'
                  : apiError
                    ? 'ERROR'
                    : apiLatencyMs !== null
                      ? `${apiLatencyMs}ms`
                      : 'CONNECTED'}
              </strong>
            </span>
            <span>
              KID: <strong className="text-[#E3C896]">{system.activeJwtKid}</strong>
            </span>
            <span className="text-[#6CC29A]">MFA aal2 ✓</span>
          </div>
          <span className={idleRemainingMs <= IDLE_WARNING_MS ? 'font-bold text-[#E39A4F]' : ''}>
            Idle lock in {Math.floor(idleRemainingMs / 60_000)}:
            {String(Math.floor((idleRemainingMs % 60_000) / 1000)).padStart(2, '0')}
          </span>
        </div>

        {/* 60-second Pre-Lock Warning Banner */}
        {idleRemainingMs <= IDLE_WARNING_MS && (
          <div
            role="alert"
            className="flex items-center justify-between border-b border-[#E39A4F]/40 bg-[#E39A4F]/12 px-4 py-2 text-xs text-[#E39A4F] sm:px-6"
          >
            <span>
              Session will auto-lock in {Math.ceil(idleRemainingMs / 1000)}s due to inactivity.
            </span>
            <button
              type="button"
              onClick={() => {
                lastActivityRef.current = Date.now();
                setIdleRemainingMs(IDLE_TIMEOUT_MS);
              }}
              className="rounded-md border border-[#E39A4F]/45 px-2.5 py-0.5 font-semibold hover:bg-[#E39A4F]/15"
            >
              Stay Signed In
            </button>
          </div>
        )}

        {/* Mobile bottom thumb-friendly navigation bar */}
        <nav
          aria-label="Mobile navigation"
          className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[#E8E2D4]/15 bg-[#121316]/95 px-1 py-1.5 backdrop-blur-md md:hidden"
          style={{ paddingBottom: 'max(0.375rem, env(safe-area-inset-bottom))' }}
        >
          {NAV_ITEMS.map(({ id, icon: Icon }) => {
            const shortLabel =
              id === 'overview'
                ? 'Overview'
                : id === 'accounts'
                  ? 'Accounts'
                  : id === 'payments'
                    ? 'Payments'
                    : id === 'audit'
                      ? 'Audit'
                      : 'System';
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-[10px] font-semibold transition ${
                  tab === id ? 'bg-[#D4B483]/15 text-[#E3C896]' : 'text-[#8F8B82] hover:text-[#F2EFE8]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{shortLabel}</span>
              </button>
            );
          })}
        </nav>

        <main className="mx-auto w-full max-w-7xl flex-1 p-3 pb-24 sm:p-6 md:pb-6">
          {apiError && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-[#D9534A]/40 bg-[#D9534A]/10 px-4 py-3 text-xs text-[#E88A82]"
            >
              {apiError}
            </div>
          )}
          {tab === 'overview' && (
            <OverviewView
              accounts={accounts}
              webhooks={webhooks}
              system={system}
              onSelectAccount={(acc) => {
                setSelectedAccountId(acc.id);
                setTab('accounts');
              }}
            />
          )}

          {tab === 'accounts' && (
            <AccountsView
              accounts={accounts}
              selectedAccount={selectedAccount}
              onSelectAccount={(acc) => setSelectedAccountId(acc?.id ?? null)}
              onCreateCustomer={async (req) => {
                if (!session.previewMode) {
                  if (!ADMIN_ENV.isConfigured) {
                    const err = new Error('Admin API is not configured.');
                    setApiError(err.message);
                    throw err;
                  }
                  const created = await adminApi.createCustomer(
                    { accessToken: session.accessToken },
                    req
                  );
                  setApiError(null);
                  setAccounts((prev) => [created, ...prev.filter((a) => a.id !== created.id)]);
                  await refreshAuditLogs();
                  return created;
                }
                const sim: AdminAccount = {
                  id: `acc_${Date.now()}`,
                  businessName: req.businessName || req.email,
                  ownerName: req.businessName || req.email,
                  email: req.email,
                  phone: req.phone || '',
                  plan: 'starter',
                  status: 'expired',
                  mrrPaise: 0,
                  seatsUsed: 0,
                  seatsTotal: 0,
                  activeJti: '',
                  expiresAt: Date.now(),
                  devices: [],
                  licenseHistory: []
                };
                setAccounts((prev) => [sim, ...prev]);
                appendAudit('customer.created', req.email, null, { email: req.email, status: 'active' });
                return sim;
              }}
              onUnbindDevice={async (accountId, deviceId) => {
                const target = accounts.find((a) => a.id === accountId);
                const dev = target?.devices.find((d) => d.id === deviceId);
                if (!session.previewMode) {
                  if (!ADMIN_ENV.isConfigured) {
                    const err = new Error('Admin API is not configured.');
                    setApiError(err.message);
                    throw err;
                  }
                  try {
                    await adminApi.unbindDevice({ accessToken: session.accessToken }, deviceId);
                  } catch (err: unknown) {
                    const msg = err instanceof Error ? err.message : 'Failed to unbind device.';
                    setApiError(msg);
                    throw err;
                  }
                }
                setApiError(null);
                setAccounts((prev) =>
                  prev.map((a) =>
                    a.id === accountId
                      ? {
                          ...a,
                          devices: a.devices.filter((d) => d.id !== deviceId),
                          seatsUsed: Math.max(0, a.devices.length - 1)
                        }
                      : a
                  )
                );
                if (session.previewMode) {
                  appendAudit(
                    'device.unbound',
                    `${target?.email ?? accountId} (${deviceId})`,
                    { deviceLabel: dev?.label ?? deviceId, bound: true },
                    { bound: false }
                  );
                } else {
                  await refreshAuditLogs();
                }
              }}
              onIssueLicense={async (account, req: IssueLicenseRequest) => {
                let res;
                if (!session.previewMode) {
                  if (!ADMIN_ENV.isConfigured) {
                    const err = new Error('Admin API is not configured.');
                    setApiError(err.message);
                    throw err;
                  }
                  res = await adminApi.issueLicense(
                    { accessToken: session.accessToken },
                    req,
                    account
                  );
                } else {
                  res = buildSimulatedIssuedLicense(account, req);
                }
                setApiError(null);
                setAccounts((prev) =>
                  prev.map((a) =>
                    a.id === account.id
                      ? {
                          ...a,
                          plan: req.plan,
                          status: 'active',
                          seatsTotal: req.seats,
                          mrrPaise: getPlanMonthlyMrrPaise(req.plan, req.billingCycle),
                          activeJti: res.jti,
                          expiresAt: res.expiresAt,
                          licenseHistory: [
                            {
                              id: `lic_${Date.now()}`,
                              jti: res.jti,
                              plan: req.plan,
                              seats: req.seats,
                              status: 'active',
                              issuedAt: Date.now(),
                              expiresAt: res.expiresAt,
                              tokenPreview: `${res.token.slice(0, 22)}...`
                            },
                            ...a.licenseHistory
                          ]
                        }
                      : a
                  )
                );
                if (session.previewMode) {
                  appendAudit(
                    'license.issued',
                    `${account.email} (${res.jti})`,
                    { plan: account.plan, seats: account.seatsTotal },
                    { plan: req.plan, seats: req.seats, status: 'active' }
                  );
                } else {
                  await refreshAuditLogs();
                }
                return res;
              }}
              onUpdatePlanOrExtend={async (accountId, plan: PlanTier, addDays: number) => {
                const target = accounts.find((a) => a.id === accountId);
                if (!session.previewMode) {
                  if (!ADMIN_ENV.isConfigured || !target?.activeJti) {
                    const err = new Error('Cannot update license: active JTI or API missing.');
                    setApiError(err.message);
                    throw err;
                  }
                  try {
                    await adminApi.updateLicense(
                      { accessToken: session.accessToken },
                      target.activeJti,
                      { plan, addDays }
                    );
                  } catch (err: unknown) {
                    const msg = err instanceof Error ? err.message : 'Failed to update license.';
                    setApiError(msg);
                    throw err;
                  }
                }
                setApiError(null);
                setAccounts((prev) =>
                  prev.map((a) =>
                    a.id === accountId
                      ? {
                          ...a,
                          plan,
                          mrrPaise:
                            a.status === 'active'
                              ? a.plan === plan
                                ? a.mrrPaise
                                : getPlanMonthlyMrrPaise(plan, 'annual')
                              : 0,
                          expiresAt: Math.max(a.expiresAt, Date.now()) + addDays * 86_400_000
                        }
                      : a
                  )
                );
                if (session.previewMode) {
                  appendAudit(
                    'license.updated_synced',
                    `${target?.email ?? accountId}`,
                    { plan: target?.plan, expiresAt: target?.expiresAt },
                    { plan, bonusDaysAdded: addDays, syncTriggered: true }
                  );
                } else {
                  await refreshAuditLogs();
                }
              }}
              onRevokeLicense={async (accountId, reason) => {
                const target = accounts.find((a) => a.id === accountId);
                if (!session.previewMode) {
                  if (!ADMIN_ENV.isConfigured || !target?.activeJti) {
                    const err = new Error('Cannot revoke license: active JTI or API missing.');
                    setApiError(err.message);
                    throw err;
                  }
                  try {
                    await adminApi.revokeLicense(
                      { accessToken: session.accessToken },
                      target.activeJti,
                      reason
                    );
                  } catch (err: unknown) {
                    const msg = err instanceof Error ? err.message : 'Failed to revoke license.';
                    setApiError(msg);
                    throw err;
                  }
                }
                setApiError(null);
                setAccounts((prev) =>
                  prev.map((a) =>
                    a.id === accountId
                      ? {
                          ...a,
                          status: 'revoked',
                          mrrPaise: 0,
                          licenseHistory: a.licenseHistory.map((l) =>
                            l.jti === a.activeJti
                              ? { ...l, status: 'revoked', revokedReason: reason }
                              : l
                          )
                        }
                      : a
                  )
                );
                if (session.previewMode) {
                  appendAudit(
                    'license.revoked',
                    `${target?.email ?? accountId} (${target?.activeJti ?? ''})`,
                    { status: target?.status },
                    { status: 'revoked' },
                    reason
                  );
                } else {
                  await refreshAuditLogs();
                }
              }}
              onReinstateLicense={async (accountId, reason) => {
                const target = accounts.find((a) => a.id === accountId);
                if (!session.previewMode) {
                  if (!ADMIN_ENV.isConfigured || !target?.activeJti) {
                    const err = new Error('Cannot reinstate license: active JTI or API missing.');
                    setApiError(err.message);
                    throw err;
                  }
                  try {
                    await adminApi.reinstateLicense(
                      { accessToken: session.accessToken },
                      target.activeJti,
                      reason
                    );
                  } catch (err: unknown) {
                    const msg =
                      err instanceof Error ? err.message : 'Failed to reinstate license.';
                    setApiError(msg);
                    throw err;
                  }
                }
                setApiError(null);
                setAccounts((prev) =>
                  prev.map((a) =>
                    a.id === accountId
                      ? {
                          ...a,
                          status: 'active',
                          mrrPaise: a.mrrPaise > 0 ? a.mrrPaise : getPlanMonthlyMrrPaise(a.plan, 'annual'),
                          licenseHistory: a.licenseHistory.map((l) =>
                            l.jti === a.activeJti
                              ? { ...l, status: 'active', revokedReason: undefined }
                              : l
                          )
                        }
                      : a
                  )
                );
                if (session.previewMode) {
                  appendAudit(
                    'license.reinstate',
                    `${target?.email ?? accountId} (${target?.activeJti ?? ''})`,
                    { status: target?.status },
                    { status: 'active' },
                    reason
                  );
                } else {
                  await refreshAuditLogs();
                }
              }}
              onClearAbuseFlag={async (accountId, reason) => {
                const target = accounts.find((a) => a.id === accountId);
                if (!session.previewMode) {
                  if (!ADMIN_ENV.isConfigured || !target?.activeJti) {
                    const err = new Error('Cannot clear abuse flag: active JTI or API missing.');
                    setApiError(err.message);
                    throw err;
                  }
                  try {
                    await adminApi.updateLicense(
                      { accessToken: session.accessToken },
                      target.activeJti,
                      { clearAbuseFlag: true, reason }
                    );
                  } catch (err: unknown) {
                    const msg =
                      err instanceof Error ? err.message : 'Failed to clear abuse flag.';
                    setApiError(msg);
                    throw err;
                  }
                }
                setApiError(null);
                setAccounts((prev) =>
                  prev.map((a) =>
                    a.id === accountId
                      ? {
                          ...a,
                          abuseFlagged: false,
                          abuseReason: undefined
                        }
                      : a
                  )
                );
                if (session.previewMode) {
                  appendAudit(
                    'license.clear_abuse_flag',
                    `${target?.email ?? accountId} (${target?.activeJti ?? ''})`,
                    { abuseFlagged: true, abuseReason: target?.abuseReason ?? null },
                    { abuseFlagged: false },
                    reason
                  );
                } else {
                  await refreshAuditLogs();
                }
              }}
            />
          )}

          {tab === 'payments' && (
            <PaymentsView
              webhooks={webhooks}
              onReconcile={async (eventId) => {
                const target = webhooks.find((w) => w.eventId === eventId);
                if (!session.previewMode) {
                  if (!ADMIN_ENV.isConfigured) {
                    const err = new Error('Admin API is not configured.');
                    setApiError(err.message);
                    throw err;
                  }
                  try {
                    await adminApi.reconcileWebhook(
                      { accessToken: session.accessToken },
                      eventId
                    );
                  } catch (err: unknown) {
                    const msg =
                      err instanceof Error ? err.message : 'Failed to reconcile webhook.';
                    setApiError(msg);
                    throw err;
                  }
                }
                setApiError(null);
                setWebhooks((prev) =>
                  prev.map((w) => (w.eventId === eventId ? { ...w, status: 'processed' } : w))
                );
                if (session.previewMode) {
                  appendAudit(
                    'webhook.reconciled',
                    `${eventId} (${target?.razorpayPaymentId ?? ''})`,
                    { status: target?.status },
                    { status: 'processed' }
                  );
                } else {
                  await refreshAuditLogs();
                }
              }}
            />
          )}

          {tab === 'audit' && <AuditLogView entries={auditLog} />}

          {tab === 'system' && (
            <SystemControlsView
              state={system}
              onToggleNotice={async (key: SystemFlagKey) => {
                const beforeVal = system.notices[key];
                const nextVal = !beforeVal;
                if (!session.previewMode) {
                  if (!ADMIN_ENV.isConfigured) {
                    const err = new Error('Admin API is not configured.');
                    setApiError(err.message);
                    throw err;
                  }
                  try {
                    const res = await adminApi.updateSystemFlag(
                      { accessToken: session.accessToken },
                      key,
                      nextVal
                    );
                    setApiError(null);
                    setSystem((prev) => ({
                      ...prev,
                      notices: res?.flags
                        ? { ...prev.notices, ...res.flags }
                        : { ...prev.notices, [key]: nextVal }
                    }));
                    await refreshAuditLogs();
                  } catch (err: unknown) {
                    const msg =
                      err instanceof Error ? err.message : 'Failed to update system flag.';
                    setApiError(msg);
                    throw err;
                  }
                  return;
                }
                setSystem((prev) => ({
                  ...prev,
                  notices: { ...prev.notices, [key]: nextVal }
                }));
                appendAudit(
                  'system.notice_toggled',
                  key,
                  { [key]: beforeVal },
                  { [key]: nextVal }
                );
              }}
            />
          )}
        </main>
      </div>

      <CommandBar
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        accounts={accounts}
        webhooks={webhooks}
        onSelectAccount={(acc) => {
          setSelectedAccountId(acc.id);
          setTab('accounts');
        }}
        onOpenPayments={() => setTab('payments')}
      />
    </div>
  );
}

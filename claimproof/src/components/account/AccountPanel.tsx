import { useCallback, useEffect, useRef, useState, type FormEvent, type JSX } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  CheckCircle2,
  KeyRound,
  LogOut,
  Mail,
  MonitorSmartphone,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserCheck,
  WifiOff
} from 'lucide-react';
import {
  claimAndActivateAccountLicense,
  fetchAccountLicense,
  getAccountSession,
  isAccountAuthConfigured,
  onAccountAuthStateChange,
  sendEmailOtp,
  signInWithGoogle,
  signOutAccount,
  unbindOwnDevice,
  verifyEmailOtp,
  type AccountDeviceDto,
  type AccountLicenseSummary
} from '../../services/accountAuthService';
import { formatISTShort } from '../../lib/dateUtils';
import { useI18n } from '../../lib/i18n';
import { navigateTo } from '../../lib/router';
import { useOnlineStatus } from '../../lib/useOnlineStatus';
import { useOfflineAction } from '../../providers/OfflineActionProvider';
import { Badge, Button, useToast } from '../ui';

export interface AccountPanelProps {
  /** 'checkout' shows the "I've Paid — Activate Automatically" CTA; 'settings' shows full seat management. */
  variant: 'checkout' | 'settings';
  /** Called after an automatic license activation succeeds. */
  onActivated?: () => void;
  /** Optional compact styling when embedded inside PaywallModal. */
  compact?: boolean;
  /** Called when signed-in state changes (e.g. so PaywallModal can proceed to Razorpay). */
  onSessionChange?: (session: Session | null) => void;
}

export function AccountPanel({
  variant,
  onActivated,
  compact = false,
  onSessionChange
}: AccountPanelProps): JSX.Element | null {
  const { t } = useI18n();
  const toast = useToast();
  const online = useOnlineStatus();
  const { guardOnlineAction } = useOfflineAction();

  const [session, setSession] = useState<Session | null>(null);
  const [email, setEmail] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [unbindingId, setUnbindingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [summary, setSummary] = useState<AccountLicenseSummary | null>(null);
  const [devices, setDevices] = useState<AccountDeviceDto[]>([]);
  const [seatWarning, setSeatWarning] = useState<string | null>(null);

  const configured = isAccountAuthConfigured();
  const mountedRef = useRef(true);
  const onSessionChangeRef = useRef(onSessionChange);
  onSessionChangeRef.current = onSessionChange;
  const loadInFlightRef = useRef(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadAccount = useCallback(async () => {
    if (loadInFlightRef.current) return;
    loadInFlightRef.current = true;
    if (mountedRef.current) setSyncing(true);
    try {
      const res = await fetchAccountLicense({ claimDevice: false });
      if (!mountedRef.current) return;
      if (res.ok) {
        setSummary(res.account ?? null);
        setDevices(res.devices ?? []);
      } else if (res.error) {
        setErrorMsg(res.error);
      }
    } finally {
      loadInFlightRef.current = false;
      if (mountedRef.current) setSyncing(false);
    }
  }, []);

  useEffect(() => {
    if (!configured) return;
    let active = true;
    void getAccountSession().then((s) => {
      if (!active) return;
      setSession(s);
      onSessionChangeRef.current?.(s);
      if (s && variant === 'settings') {
        void loadAccount();
      }
    });
    const unsub = onAccountAuthStateChange((s) => {
      if (!active) return;
      setSession(s);
      onSessionChangeRef.current?.(s);
      if (s) {
        void loadAccount();
      } else {
        setSummary(null);
        setDevices([]);
        setSeatWarning(null);
        setErrorMsg(null);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [configured, variant, loadAccount]);

  if (!configured) return null;

  const formatTimestampSafe = (iso: string | null): string | null => {
    if (!iso) return null;
    const ms = Date.parse(iso);
    return Number.isFinite(ms) ? formatISTShort(ms) : null;
  };

  const openOfflineKey = () => {
    const el = document.querySelector<HTMLInputElement>(
      'input[aria-label="License key"], input[placeholder^="eyJ"]'
    );
    if (el) {
      el.focus();
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else {
      navigateTo('pricing');
    }
  };

  const handleSendOtp = async (e?: FormEvent) => {
    e?.preventDefault();
    if (busy || !email.trim()) return;
    guardOnlineAction(
      {
        actionLabel: 'Email 6-digit OTP',
        showOfflineKeyHint: true,
        onOpenOfflineKey: openOfflineKey
      },
      () => {
        void (async () => {
          setErrorMsg(null);
          setBusy(true);
          try {
            const res = await sendEmailOtp(email);
            if (!mountedRef.current) return;
            if (!res.ok) {
              setErrorMsg(res.error ?? t('account.err.sendOtp'));
              return;
            }
            setOtpSent(true);
            toast.success(t('account.codeSent'));
          } finally {
            if (mountedRef.current) setBusy(false);
          }
        })();
      }
    );
  };

  const handleVerifyOtp = async (e?: FormEvent) => {
    e?.preventDefault();
    if (busy || otpCode.length !== 6) return;
    guardOnlineAction(
      {
        actionLabel: 'Verify OTP',
        showOfflineKeyHint: true,
        onOpenOfflineKey: openOfflineKey
      },
      () => {
        void (async () => {
          setErrorMsg(null);
          setBusy(true);
          try {
            const res = await verifyEmailOtp(email, otpCode);
            if (!mountedRef.current) return;
            if (!res.ok || !res.session) {
              setErrorMsg(res.error ?? t('account.err.invalidCode'));
              return;
            }
            setSession(res.session);
            setOtpCode('');
            setOtpSent(false);
            onSessionChangeRef.current?.(res.session);
            await loadAccount();
          } finally {
            if (mountedRef.current) setBusy(false);
          }
        })();
      }
    );
  };

  const handleGoogle = async () => {
    if (busy) return;
    guardOnlineAction(
      {
        actionLabel: 'Google Sign-In',
        showOfflineKeyHint: true,
        onOpenOfflineKey: openOfflineKey
      },
      () => {
        void (async () => {
          setErrorMsg(null);
          setBusy(true);
          try {
            const res = await signInWithGoogle();
            if (!mountedRef.current) return;
            if (!res.ok) setErrorMsg(res.error ?? t('account.err.googleFailed'));
          } finally {
            if (mountedRef.current) setBusy(false);
          }
        })();
      }
    );
  };

  const handleClaimAndActivate = async () => {
    if (syncing || signingOut || unbindingId !== null) return;
    guardOnlineAction(
      {
        actionLabel: variant === 'checkout' ? 'Auto-Activate License' : 'Sync License',
        showOfflineKeyHint: true,
        onOpenOfflineKey: openOfflineKey
      },
      () => {
        void (async () => {
          setErrorMsg(null);
          setSeatWarning(null);
          setSyncing(true);
          try {
            const res = await claimAndActivateAccountLicense();
            if (!mountedRef.current) return;
            if (res.account) setSummary(res.account);
            setDevices(res.devices);

            if (res.status === 'seat_limit_exceeded') {
              setSeatWarning(res.error ?? t('account.err.seatLimit'));
              return;
            }
            if (res.status === 'no_license') {
              toast.info(t('account.noPaidLicense'));
              return;
            }
            if (res.ok && res.activated) {
              toast.success(t('account.activatedAuto'));
              onActivated?.();
              return;
            }
            setErrorMsg(res.error ?? t('account.err.activationFailed'));
          } finally {
            if (mountedRef.current) setSyncing(false);
          }
        })();
      }
    );
  };

  const handleRemoveDevice = async (deviceId: string) => {
    if (unbindingId !== null || syncing || signingOut) return;
    guardOnlineAction(
      {
        actionLabel: 'Remove PC seat',
        showOfflineKeyHint: true,
        onOpenOfflineKey: openOfflineKey
      },
      () => {
        void (async () => {
          setErrorMsg(null);
          setUnbindingId(deviceId);
          try {
            const res = await unbindOwnDevice(deviceId);
            if (!mountedRef.current) return;
            if (!res.ok) {
              setErrorMsg(res.error ?? t('account.err.removePcFailed'));
              return;
            }
            setDevices((prev) => prev.filter((d) => d.id !== deviceId));
            setSummary((prev) =>
              prev ? { ...prev, seatsUsed: Math.max(0, prev.seatsUsed - 1) } : prev
            );
            setSeatWarning(null);
            toast.success(t('account.pcRemoved'));
          } finally {
            if (mountedRef.current) setUnbindingId(null);
          }
        })();
      }
    );
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    setErrorMsg(null);
    try {
      await signOutAccount();
      if (!mountedRef.current) return;
      setSession(null);
      setSummary(null);
      setDevices([]);
      setSeatWarning(null);
      setOtpSent(false);
      setOtpCode('');
      onSessionChangeRef.current?.(null);
    } finally {
      if (mountedRef.current) setSigningOut(false);
    }
  };

  return (
    <div
      className={
        compact
          ? 'rounded-xl border border-line bg-ink-900/70 p-4 space-y-3'
          : 'space-y-4'
      }
      data-testid="account-login-panel"
    >
      {!online && (
        <div
          role="status"
          data-testid="account-offline-banner"
          className="flex items-start gap-2 rounded-lg border border-warn-500/35 bg-warn-500/10 px-3 py-2 text-xs text-warn-200"
        >
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-warn-300" aria-hidden="true" />
          <span>{t('offline.accountBanner')}</span>
        </div>
      )}
      {!session ? (
        <div className="space-y-3">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <UserCheck className="h-4 w-4 text-proof-400" />
              <span>{t('account.signInHeading')}</span>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">{t('account.signInSub')}</p>
          </div>

          {!otpSent ? (
            <form onSubmit={(e) => void handleSendOtp(e)} className="flex flex-col gap-2 sm:flex-row">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-label={t('account.emailPlaceholder')}
                placeholder={t('account.emailPlaceholder')}
                autoComplete="email"
                className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-ink-850 px-3 text-xs text-white placeholder:text-slate-500 focus:border-proof-500/60 focus:outline-none"
              />
              <Button
                type="submit"
                variant="primary"
                size="sm"
                icon={Mail}
                loading={busy}
                disabled={!email.trim() || busy}
                className="h-10"
              >
                {t('account.sendCode')}
              </Button>
            </form>
          ) : (
            <form onSubmit={(e) => void handleVerifyOtp(e)} className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                aria-label={t('account.codePlaceholder')}
                placeholder={t('account.codePlaceholder')}
                autoComplete="one-time-code"
                className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-ink-850 px-3 font-mono text-sm tracking-widest text-white placeholder:text-slate-500 focus:border-proof-500/60 focus:outline-none"
              />
              <Button
                type="submit"
                variant="primary"
                size="sm"
                icon={CheckCircle2}
                loading={busy}
                disabled={otpCode.length !== 6 || busy}
                className="h-10"
              >
                {t('account.verifyCode')}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => {
                  setOtpSent(false);
                  setOtpCode('');
                  setErrorMsg(null);
                }}
                className="h-10"
              >
                {t('account.changeEmail')}
              </Button>
            </form>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="secondary"
              size="sm"
              loading={busy}
              onClick={() => void handleGoogle()}
            >
              {t('account.continueGoogle')}
            </Button>
            <span className="text-[11px] text-slate-500">{t('account.privacyNote')}</span>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-lg border border-danger-500/40 bg-danger-500/10 px-3 py-2 text-xs text-danger-300"
            >
              {errorMsg}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-white">
                <ShieldCheck className="h-4 w-4 text-proof-400" />
                <span className="truncate">
                  {t('account.signedInAs', { email: session.user.email ?? summary?.email ?? '' })}
                </span>
                {summary?.plan && summary.plan !== 'free' && (
                  <Badge tone="proof">{String(summary.plan).toUpperCase()}</Badge>
                )}
              </div>
              {summary && (
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                  <span>
                    {t('account.seatsUsed', {
                      used: String(summary.seatsUsed),
                      total: String(summary.seatsTotal)
                    })}
                  </span>
                  {formatTimestampSafe(summary.expiresAt) && (
                    <span>
                      {t('account.expiresLabel')}: {formatTimestampSafe(summary.expiresAt)}
                    </span>
                  )}
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="primary"
                size="sm"
                icon={variant === 'checkout' ? KeyRound : RefreshCw}
                loading={syncing}
                disabled={syncing || signingOut || unbindingId !== null}
                onClick={() => void handleClaimAndActivate()}
              >
                {variant === 'checkout'
                  ? t('account.ivePaidActivate')
                  : t('account.syncNow')}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                icon={LogOut}
                loading={signingOut}
                disabled={signingOut || syncing}
                onClick={() => void handleSignOut()}
              >
                {t('account.signOut')}
              </Button>
            </div>
          </div>

          {seatWarning && (
            <div
              role="alert"
              className="rounded-lg border border-warn-500/40 bg-warn-500/10 px-3 py-2 text-xs text-warn-300"
            >
              {seatWarning}
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-lg border border-danger-500/40 bg-danger-500/10 px-3 py-2 text-xs text-danger-300"
            >
              {errorMsg}
            </div>
          )}

          {(variant === 'settings' || seatWarning || devices.length > 0) && (
            <div className="space-y-2">
              {devices.length === 0 ? (
                <div className="text-xs text-slate-500">{t('account.noDevices')}</div>
              ) : (
                devices.map((dev) => (
                  <div
                    key={dev.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-line bg-ink-850/70 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-semibold text-white">
                        <MonitorSmartphone className="h-3.5 w-3.5 shrink-0 text-proof-400" />
                        <span className="truncate">{dev.label}</span>
                      </div>
                      <div className="font-mono text-[10px] text-slate-500">
                        {dev.fingerprintPrefix}
                        {formatTimestampSafe(dev.lastSeenAt)
                          ? ` · ${formatTimestampSafe(dev.lastSeenAt)}`
                          : ''}
                      </div>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={Trash2}
                      loading={unbindingId === dev.id}
                      disabled={unbindingId !== null || syncing || signingOut}
                      onClick={() => void handleRemoveDevice(dev.id)}
                    >
                      {t('account.removePc')}
                    </Button>
                  </div>
                ))
              )}
            </div>
          )}

          <p className="text-[11px] text-slate-500">{t('account.signOutNote')}</p>
        </div>
      )}
    </div>
  );
}

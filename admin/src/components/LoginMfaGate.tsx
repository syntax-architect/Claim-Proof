import { useState, type FormEvent } from 'react';
import { Check, Copy, KeyRound, Lock, ShieldAlert, ShieldCheck } from 'lucide-react';
import { ADMIN_ENV, canUsePreviewMode } from '../config/env';
import { getSupabaseClient } from '../lib/supabase';

export interface AuthSession {
  email: string;
  aal: 'aal2';
  accessToken?: string;
  previewMode: boolean;
}

function toQrImageSrc(qrCode: string): string {
  const trimmed = qrCode.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:image/')) return trimmed;
  if (trimmed.startsWith('<svg')) {
    return `data:image/svg+xml;utf8,${encodeURIComponent(trimmed)}`;
  }
  return '';
}

export function LoginMfaGate({
  reason,
  onAuthenticated
}: {
  reason?: string;
  onAuthenticated: (session: AuthSession) => void;
}) {
  const [step, setStep] = useState<'password' | 'mfa' | 'enroll_mfa'>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [factorId, setFactorId] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [enrollQrCode, setEnrollQrCode] = useState('');
  const [enrollSecret, setEnrollSecret] = useState('');
  const [secretCopied, setSecretCopied] = useState(false);
  const [accessToken, setAccessToken] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    const supabase = getSupabaseClient();
    if (!supabase) {
      setError(
        'Supabase env vars are not configured. Set VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, and VITE_ADMIN_API_URL to sign in.'
      );
      return;
    }

    setBusy(true);
    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password
      });
      if (signInError || !data.session) {
        setError(signInError?.message || 'Sign-in failed. Verify your email and password.');
        return;
      }

      // Enforce super_admin role immediately before checking or enrolling MFA
      if (data.user?.app_metadata?.role !== 'super_admin') {
        await supabase.auth.signOut().catch(() => {});
        setError('Access denied: administrator role required');
        return;
      }

      setAccessToken(data.session.access_token);
      const { data: factors, error: factorError } = await supabase.auth.mfa.listFactors();
      if (factorError) {
        await supabase.auth.signOut().catch(() => {});
        setAccessToken('');
        setError('Unable to check MFA factors. Try signing in again.');
        return;
      }

      const verifiedTotp = factors.totp.find((f) => f.status === 'verified');
      if (!verifiedTotp) {
        // Clean up any abandoned unverified TOTP factors so re-enrollment does not hit duplicate friendlyName errors
        const staleUnverified = factors.totp.filter((f) => f.status !== 'verified');
        for (const stale of staleUnverified) {
          if (typeof supabase.auth.mfa.unenroll === 'function') {
            await supabase.auth.mfa.unenroll({ factorId: stale.id }).catch(() => {});
          }
        }
        // First-time super_admin setup: enroll TOTP authenticator in-app instead of locking out
        const { data: enrolled, error: enrollError } = await supabase.auth.mfa.enroll({
          factorType: 'totp',
          friendlyName: 'SABOOT Admin Authenticator'
        });
        if (enrollError || !enrolled?.id || !enrolled?.totp) {
          await supabase.auth.signOut().catch(() => {});
          setAccessToken('');
          setError(
            enrollError?.message ||
              'Could not start TOTP MFA enrollment. Please try signing in again.'
          );
          return;
        }
        setFactorId(enrolled.id);
        setChallengeId('');
        setEnrollQrCode(enrolled.totp.qr_code ?? '');
        setEnrollSecret(enrolled.totp.secret ?? '');
        setSecretCopied(false);
        setTotpCode('');
        setStep('enroll_mfa');
        return;
      }

      const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
        factorId: verifiedTotp.id
      });
      if (challengeError || !challenge) {
        await supabase.auth.signOut().catch(() => {});
        setAccessToken('');
        setError('Could not initiate TOTP challenge. Please try again.');
        return;
      }

      setFactorId(verifiedTotp.id);
      setChallengeId(challenge.id);
      setTotpCode('');
      setStep('mfa');
    } finally {
      setBusy(false);
    }
  };

  const handleMfaSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const cleanCode = totpCode.replace(/\D/g, '');
    if (cleanCode.length !== 6) {
      setError('Enter the 6-digit code from your authenticator app.');
      return;
    }

    setBusy(true);
    try {
      let activeChallengeId = challengeId;
      if (step === 'enroll_mfa' || !activeChallengeId) {
        const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
          factorId
        });
        if (challengeError || !challenge?.id) {
          setError(
            challengeError?.message || 'Could not initiate TOTP challenge. Please try again.'
          );
          return;
        }
        activeChallengeId = challenge.id;
        setChallengeId(challenge.id);
      }

      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId,
        challengeId: activeChallengeId,
        code: cleanCode
      });
      if (verifyError) {
        setError('Invalid TOTP code. Check your authenticator clock and try again.');
        return;
      }
      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aal?.currentLevel !== 'aal2') {
        await supabase.auth.signOut().catch(() => {});
        setAccessToken('');
        setError('Session did not elevate to aal2. Access denied.');
        return;
      }
      const { data: latest } = await supabase.auth.getSession();
      onAuthenticated({
        email: latest.session?.user?.email ?? email.trim().toLowerCase(),
        aal: 'aal2',
        accessToken: latest.session?.access_token ?? accessToken,
        previewMode: false
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCopySecret = async () => {
    if (!enrollSecret) return;
    try {
      await navigator.clipboard?.writeText(enrollSecret);
      setSecretCopied(true);
      window.setTimeout(() => setSecretCopied(false), 2000);
    } catch {
      setError('Could not copy secret to clipboard. Copy it manually from the box above.');
    }
  };

  const handleCancelMfa = async () => {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut().catch(() => {});
    }
    setStep('password');
    setFactorId('');
    setChallengeId('');
    setEnrollQrCode('');
    setEnrollSecret('');
    setAccessToken('');
    setTotpCode('');
    setSecretCopied(false);
    setError('');
  };

  const allowPreview = canUsePreviewMode();

  if (!ADMIN_ENV.isConfigured && !allowPreview) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B0C0E] p-4">
        <div
          role="alert"
          data-testid="admin-env-missing-screen"
          className="admin-card w-full max-w-md space-y-4 border-[#D9534A]/40 p-7 text-center"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#D9534A]/40 bg-[#D9534A]/12 text-[#E88A82]">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="font-display text-xl font-bold text-[#F2EFE8]">
            Admin environment not configured
          </h1>
          <p className="text-xs leading-relaxed text-[#A9A59B]">
            This production build is missing required public environment variables (
            <code className="font-mono text-[#E3C896]">VITE_SUPABASE_URL</code>,{' '}
            <code className="font-mono text-[#E3C896]">VITE_SUPABASE_ANON_KEY</code>, and{' '}
            <code className="font-mono text-[#E3C896]">VITE_ADMIN_API_URL</code>). Simulated preview
            mode is disabled in production.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0B0C0E] p-4">
      <div className="admin-card w-full max-w-md space-y-6 p-7">
        <div className="space-y-2 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#D4B483]/35 bg-[#D4B483]/12 text-[#D4B483]">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="font-display text-2xl font-bold text-[#F2EFE8]">
            SABOOT Control Plane
          </h1>
          <p className="text-xs text-[#A9A59B]">
            Restricted to authorized administrators behind Cloudflare Access · Mandatory MFA (aal2)
          </p>
        </div>

        {reason && (
          <div className="rounded-xl border border-[#E39A4F]/35 bg-[#E39A4F]/10 p-3 text-xs text-[#E39A4F]">
            {reason}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-[#D9534A]/40 bg-[#D9534A]/10 p-3 text-xs text-[#E88A82]"
          >
            {error}
          </div>
        )}

        {step === 'password' ? (
          <form onSubmit={(e) => void handlePasswordSubmit(e)} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="admin-email" className="block text-xs font-medium text-[#A9A59B]">
                Admin Email
              </label>
              <input
                id="admin-email"
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@saboot.in"
                className="w-full rounded-xl border border-[#E8E2D4]/15 bg-[#0B0C0E] px-3 py-2.5 text-sm text-[#F2EFE8] placeholder:text-[#8F8B82] focus:border-[#D4B483] focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="admin-password" className="block text-xs font-medium text-[#A9A59B]">
                Password
              </label>
              <input
                id="admin-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-[#E8E2D4]/15 bg-[#0B0C0E] px-3 py-2.5 text-sm text-[#F2EFE8] focus:border-[#D4B483] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#C9A45C] px-4 py-2.5 text-sm font-semibold text-[#14110A] transition hover:bg-[#B8923F] disabled:opacity-50"
            >
              <Lock className="h-4 w-4" />
              {busy ? 'Verifying…' : 'Continue to TOTP MFA'}
            </button>
          </form>
        ) : step === 'enroll_mfa' ? (
          <form onSubmit={(e) => void handleMfaSubmit(e)} className="space-y-4">
            <div className="space-y-1 text-center">
              <h2 className="font-display text-base font-bold text-[#F2EFE8]">
                Set Up Authenticator App
              </h2>
              <p className="text-xs text-[#A9A59B]">
                Scan this QR code with Google Authenticator, 1Password, or Authy, then enter the
                6-digit code below.
              </p>
            </div>

            {toQrImageSrc(enrollQrCode) && (
              <div className="mx-auto flex w-fit items-center justify-center rounded-xl border border-[#E8E2D4]/15 bg-white p-3">
                <img
                  src={toQrImageSrc(enrollQrCode)}
                  alt="TOTP Authenticator QR code"
                  className="h-44 w-44"
                />
              </div>
            )}

            {enrollSecret && (
              <div className="space-y-1.5 rounded-xl border border-[#E8E2D4]/15 bg-[#0B0C0E] p-3">
                <div className="text-[11px] font-medium text-[#A9A59B]">
                  Manual setup secret
                </div>
                <div className="flex items-center justify-between gap-2">
                  <code
                    data-testid="mfa-enroll-secret"
                    className="min-w-0 break-all font-mono text-xs text-[#E3C896]"
                  >
                    {enrollSecret}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopySecret()}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#D4B483]/40 bg-[#D4B483]/12 px-2.5 py-1 text-[11px] font-semibold text-[#E3C896] hover:bg-[#D4B483]/20"
                  >
                    {secretCopied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {secretCopied ? 'Copied' : 'Copy Secret'}
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="admin-totp-enroll" className="block text-xs font-medium text-[#A9A59B]">
                6-Digit Authenticator Code (aal2)
              </label>
              <input
                id="admin-totp-enroll"
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                autoComplete="one-time-code"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                className="mono-tabular w-full rounded-xl border border-[#E8E2D4]/15 bg-[#0B0C0E] px-3 py-2.5 text-center font-mono text-lg tracking-[0.35em] text-[#F2EFE8] focus:border-[#D4B483] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#C9A45C] px-4 py-2.5 text-sm font-semibold text-[#14110A] transition hover:bg-[#B8923F] disabled:opacity-50"
            >
              <KeyRound className="h-4 w-4" />
              {busy ? 'Enrolling & Verifying…' : 'Enable MFA & Unlock'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleCancelMfa()}
              className="w-full rounded-xl border border-[#E8E2D4]/15 px-3 py-2 text-xs font-semibold text-[#A9A59B] hover:text-[#F2EFE8] disabled:opacity-50"
            >
              Back to Sign In
            </button>
          </form>
        ) : (
          <form onSubmit={(e) => void handleMfaSubmit(e)} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="admin-totp" className="block text-xs font-medium text-[#A9A59B]">
                6-Digit Authenticator Code (aal2)
              </label>
              <input
                id="admin-totp"
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                autoComplete="one-time-code"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                className="mono-tabular w-full rounded-xl border border-[#E8E2D4]/15 bg-[#0B0C0E] px-3 py-2.5 text-center font-mono text-lg tracking-[0.35em] text-[#F2EFE8] focus:border-[#D4B483] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#C9A45C] px-4 py-2.5 text-sm font-semibold text-[#14110A] transition hover:bg-[#B8923F] disabled:opacity-50"
            >
              <KeyRound className="h-4 w-4" />
              {busy ? 'Checking MFA…' : 'Verify & Unlock'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleCancelMfa()}
              className="w-full rounded-xl border border-[#E8E2D4]/15 px-3 py-2 text-xs font-semibold text-[#A9A59B] hover:text-[#F2EFE8] disabled:opacity-50"
            >
              Back to Sign In
            </button>
          </form>
        )}

        {!ADMIN_ENV.isConfigured && allowPreview && (
          <div className="border-t border-[#E8E2D4]/12 pt-4 text-center">
            <p className="mb-2 text-[11px] text-[#8F8B82]">
              DEV mode only — inspect UI using clearly labeled simulated preview data.
            </p>
            <button
              type="button"
              onClick={() =>
                onAuthenticated({
                  email: 'preview@saboot.local',
                  aal: 'aal2',
                  previewMode: true
                })
              }
              className="w-full rounded-xl border border-[#E8E2D4]/20 bg-[#181A1F] px-3 py-2 text-xs font-semibold text-[#E3C896] transition hover:border-[#D4B483]/50"
            >
              Open Simulated Preview (DEV Only)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

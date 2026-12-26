import { useState, type FormEvent } from 'react';
import { KeyRound, Lock, ShieldAlert, ShieldCheck } from 'lucide-react';
import { ADMIN_ENV, canUsePreviewMode } from '../config/env';
import { getSupabaseClient } from '../lib/supabase';

export interface AuthSession {
  email: string;
  aal: 'aal2';
  accessToken?: string;
  previewMode: boolean;
}

export function LoginMfaGate({
  reason,
  onAuthenticated
}: {
  reason?: string;
  onAuthenticated: (session: AuthSession) => void;
}) {
  const [step, setStep] = useState<'password' | 'mfa'>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [factorId, setFactorId] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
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

      setAccessToken(data.session.access_token);
      const { data: factors, error: factorError } = await supabase.auth.mfa.listFactors();
      if (factorError) {
        setError('Unable to check MFA factors. Try signing in again.');
        return;
      }

      const verifiedTotp = factors.totp.find((f) => f.status === 'verified');
      if (!verifiedTotp) {
        setError(
          'Mandatory TOTP MFA (aal2) is required. Enroll an authenticator app in Supabase Auth before accessing the Admin Control Plane.'
        );
        await supabase.auth.signOut();
        return;
      }

      const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
        factorId: verifiedTotp.id
      });
      if (challengeError || !challenge) {
        setError('Could not initiate TOTP challenge. Please try again.');
        return;
      }

      setFactorId(verifiedTotp.id);
      setChallengeId(challenge.id);
      setStep('mfa');
    } finally {
      setBusy(false);
    }
  };

  const handleMfaSubmit = async (e: FormEvent) => {
    e.preventDefault();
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
      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId,
        challengeId,
        code: cleanCode
      });
      if (verifyError) {
        setError('Invalid TOTP code. Check your authenticator clock and try again.');
        return;
      }
      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aal?.currentLevel !== 'aal2') {
        setError('Session did not elevate to aal2. Access denied.');
        return;
      }
      const { data: latest } = await supabase.auth.getSession();
      onAuthenticated({
        email: email.trim(),
        aal: 'aal2',
        accessToken: latest.session?.access_token ?? accessToken,
        previewMode: false
      });
    } finally {
      setBusy(false);
    }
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

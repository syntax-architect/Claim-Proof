import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import type { Session } from '@supabase/supabase-js';
import { AccountPanel } from './AccountPanel';
import { ToastProvider } from '../ui';
import { I18nProvider } from '../../lib/i18n';
import * as accountAuth from '../../services/accountAuthService';

vi.mock('../../services/accountAuthService', () => ({
  isAccountAuthConfigured: vi.fn(() => true),
  getAccountSession: vi.fn(),
  onAccountAuthStateChange: vi.fn(() => () => undefined),
  sendEmailOtp: vi.fn(),
  verifyEmailOtp: vi.fn(),
  signInWithGoogle: vi.fn(),
  signOutAccount: vi.fn(),
  fetchAccountLicense: vi.fn(),
  claimAndActivateAccountLicense: vi.fn(),
  unbindOwnDevice: vi.fn()
}));

const fakeSession = {
  access_token: 'tok-123',
  user: { id: 'u1', email: 'seller@example.in' }
} as unknown as Session;

function renderPanel(props: Partial<React.ComponentProps<typeof AccountPanel>> = {}) {
  return render(
    <I18nProvider>
      <ToastProvider>
        <AccountPanel variant="settings" {...props} />
      </ToastProvider>
    </I18nProvider>
  );
}

describe('AccountPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(accountAuth.isAccountAuthConfigured).mockReturnValue(true);
    vi.mocked(accountAuth.onAccountAuthStateChange).mockReturnValue(() => undefined);
    vi.mocked(accountAuth.getAccountSession).mockResolvedValue(null);
  });

  it('does not re-fetch session when parent passes a new inline onSessionChange callback', async () => {
    const { rerender } = render(
      <I18nProvider>
        <ToastProvider>
          <AccountPanel variant="checkout" onSessionChange={() => undefined} />
        </ToastProvider>
      </I18nProvider>
    );

    await waitFor(() => {
      expect(accountAuth.getAccountSession).toHaveBeenCalledTimes(1);
    });

    rerender(
      <I18nProvider>
        <ToastProvider>
          <AccountPanel variant="checkout" onSessionChange={() => undefined} />
        </ToastProvider>
      </I18nProvider>
    );

    expect(accountAuth.getAccountSession).toHaveBeenCalledTimes(1);
  });

  it('surfaces loadAccount error instead of swallowing it silently', async () => {
    vi.mocked(accountAuth.getAccountSession).mockResolvedValue(fakeSession);
    vi.mocked(accountAuth.fetchAccountLicense).mockResolvedValue({
      ok: false,
      error: 'Account server unreachable'
    });

    renderPanel();

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Account server unreachable');
  });

  it('handles malformed expiresAt and lastSeenAt timestamps without rendering NaN or Invalid Date', async () => {
    vi.mocked(accountAuth.getAccountSession).mockResolvedValue(fakeSession);
    vi.mocked(accountAuth.fetchAccountLicense).mockResolvedValue({
      ok: true,
      account: {
        email: 'seller@example.in',
        plan: 'claimradar',
        status: 'active',
        expiresAt: 'not-a-date',
        seatsUsed: 1,
        seatsTotal: 1
      },
      devices: [
        {
          id: 'dev-1',
          fingerprintPrefix: 'abc123',
          label: 'Packing PC 1',
          lastSeenAt: 'invalid-iso',
          createdAt: null
        }
      ]
    });

    renderPanel();

    await screen.findByText('Packing PC 1');
    expect(document.body.textContent).not.toContain('Invalid Date');
    expect(document.body.textContent).not.toContain('NaN');
  });

  it('submits email OTP form on Enter and clears state cleanly on sign-out', async () => {
    vi.mocked(accountAuth.sendEmailOtp).mockResolvedValue({ ok: true });
    vi.mocked(accountAuth.verifyEmailOtp).mockResolvedValue({ ok: true, session: fakeSession });
    vi.mocked(accountAuth.fetchAccountLicense).mockResolvedValue({
      ok: true,
      account: {
        email: 'seller@example.in',
        plan: 'starter',
        status: 'active',
        expiresAt: null,
        seatsUsed: 1,
        seatsTotal: 1
      },
      devices: []
    });
    vi.mocked(accountAuth.signOutAccount).mockResolvedValue(undefined);

    renderPanel();

    const emailInput = await screen.findByLabelText(/you@yourstore\.in/i);
    fireEvent.change(emailInput, { target: { value: 'seller@example.in' } });
    fireEvent.submit(emailInput.closest('form')!);

    const otpInput = await screen.findByLabelText(/Enter 6-digit code/i);
    fireEvent.change(otpInput, { target: { value: '123456' } });
    fireEvent.submit(otpInput.closest('form')!);

    const signOutBtn = await screen.findByRole('button', { name: /Sign Out/i });
    fireEvent.click(signOutBtn);

    await waitFor(() => {
      expect(accountAuth.signOutAccount).toHaveBeenCalledTimes(1);
      expect(screen.getByLabelText(/you@yourstore\.in/i)).toBeInTheDocument();
    });
  });
});

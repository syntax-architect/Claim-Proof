// @vitest-environment jsdom
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { csvCell, formatIST, formatPaiseINR } from './lib/format';
import { canUsePreviewMode, IDLE_TIMEOUT_MS, IDLE_WARNING_MS } from './config/env';
import {
  adminApi,
  AdminApiError,
  EMPTY_SYSTEM_STATE,
  INITIAL_PREVIEW_ACCOUNTS,
  INITIAL_PREVIEW_WEBHOOKS
} from './lib/adminApi';
import { MaskedValue } from './components/AdminUi';
import { CommandBar } from './components/CommandBar';
import { AccountsView } from './views/AccountsView';
import { OverviewView } from './views/OverviewView';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('SABOOT Admin Control Plane helpers & security config', () => {
  afterEach(() => {
    cleanup();
  });
  it('formats integer paise in ₹ with Indian numbering grouping', () => {
    expect(formatPaiseINR(899_900)).toBe('₹8,999');
    expect(formatPaiseINR(12_345_600)).toBe('₹1,23,456');
  });

  it('formats timestamps strictly in IST with IST suffix', () => {
    const epoch = Date.parse('2026-10-31T11:05:12Z');
    const formatted = formatIST(epoch);
    expect(formatted).toContain('31-Oct-2026');
    expect(formatted).toContain('16:35:12 IST');
  });

  it('neutralizes spreadsheet formula injection in CSV export', () => {
    expect(csvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(csvCell('+cmd|"calc"!A0')).toBe('"\'+cmd|""calc""!A0"');
    expect(csvCell('normal')).toBe('normal');
  });

  it('disables simulated preview mode in production builds', () => {
    expect(canUsePreviewMode(false)).toBe(false);
    expect(canUsePreviewMode(true)).toBe(true);
  });

  it('wires live adminApi fetch calls for overview load and license mutation', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true, webhookSuccessRatePct: 99.1 })
    });
    const opts = {
      accessToken: 'jwt-aal2-token',
      baseUrl: 'https://admin-api.example',
      fetchImpl: fetchMock as unknown as typeof fetch
    };

    await adminApi.getOverview(opts);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://admin-api.example/overview',
      expect.objectContaining({ method: 'GET' })
    );

    await adminApi.issueLicense(opts, {
      accountId: 'acc_01',
      plan: 'claimradar',
      billingCycle: 'annual',
      seats: 1
    }).catch(() => undefined);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://admin-api.example/licenses/issue',
      expect.objectContaining({ method: 'POST' })
    );

    await adminApi.revokeLicense(opts, 'jti_123', 'Refund issued');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://admin-api.example/licenses/jti_123/revoke',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('awaits and returns real server-signed ES256 token on live issueLicense (never SIMULATED_NOT_SIGNED)', async () => {
    const serverToken = 'eyJhbGciOiJFUzI1NiIsImtpZCI6ImNwLWRldi0xIn0.eyJwbGFuIjoiY2xhaW1yYWRhciJ9.REAL_SIG';
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        ok: true,
        license_key: serverToken,
        license: {
          jti: 'sab_live_123',
          plan: 'claimradar',
          seats: 2,
          expires_at: '2027-12-26T00:00:00.000Z'
        }
      })
    });
    const res = await adminApi.issueLicense(
      {
        accessToken: 'jwt-aal2-token',
        baseUrl: 'https://admin-api.example',
        fetchImpl: fetchMock as unknown as typeof fetch
      },
      {
        accountId: 'acc_01',
        plan: 'claimradar',
        billingCycle: 'annual',
        seats: 2,
        paymentRef: 'UTR99887766'
      },
      INITIAL_PREVIEW_ACCOUNTS[0]
    );
    expect(res.token).toBe(serverToken);
    expect(res.token).not.toContain('SIMULATED_NOT_SIGNED');
    expect(res.jti).toBe('sab_live_123');
    expect(res.whatsappTemplate).toContain(serverToken);
  });

  it('wires updateSystemFlag, reinstateLicense, and clearAbuseFlag PATCH payload', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        ok: true,
        flags: {
          maintenanceBanner: true,
          pauseSelfServeCheckout: false,
          enforceStrictSeatBinding: true
        }
      })
    });
    const opts = {
      accessToken: 'jwt-aal2-token',
      baseUrl: 'https://admin-api.example',
      fetchImpl: fetchMock as unknown as typeof fetch
    };

    const flagRes = await adminApi.updateSystemFlag(opts, 'maintenanceBanner', true);
    expect(flagRes.flags.maintenanceBanner).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://admin-api.example/system-flags',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ key: 'maintenanceBanner', value: true })
      })
    );

    await adminApi.reinstateLicense(opts, 'jti_rev_1', 'Chargeback reversed');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://admin-api.example/licenses/jti_rev_1/reinstate',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ reason: 'Chargeback reversed' })
      })
    );

    await adminApi.updateLicense(opts, 'jti_ab_1', {
      clearAbuseFlag: true,
      reason: 'Verified warehouse expansion'
    });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://admin-api.example/licenses/jti_ab_1',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({
          clearAbuseFlag: true,
          reason: 'Verified warehouse expansion'
        })
      })
    );
  });

  it('surfaces HTTP 409 duplicate UTR error inside issue modal without mutating state', async () => {
    const acc = INITIAL_PREVIEW_ACCOUNTS[0];
    const onIssueLicense = vi.fn().mockRejectedValue(
      new AdminApiError('HTTP 409: Duplicate payment reference / UTR already used.', 409, 'DUPLICATE_UTR')
    );

    render(
      createElement(AccountsView, {
        accounts: [acc],
        selectedAccount: acc,
        onSelectAccount: vi.fn(),
        onUnbindDevice: vi.fn(),
        onIssueLicense,
        onUpdatePlanOrExtend: vi.fn(),
        onRevokeLicense: vi.fn()
      })
    );

    fireEvent.click(screen.getByRole('button', { name: /Issue License/i }));
    fireEvent.change(screen.getByPlaceholderText(/UTR4321987654/i), {
      target: { value: 'UTR_DUP_001' }
    });
    fireEvent.click(screen.getByRole('button', { name: /Generate License Key/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('409');
    });
    expect(screen.queryByText(/SIMULATED_NOT_SIGNED/)).toBeNull();
    expect(screen.queryByText(/License Issued/i)).toBeNull();
  });

  it('renders Reinstate License and Clear Abuse Flag controls for flagged/revoked accounts', async () => {
    const revokedFlagged = {
      ...INITIAL_PREVIEW_ACCOUNTS[0],
      status: 'revoked' as const,
      abuseFlagged: true,
      abuseReason: '5 distinct devices in 7 days'
    };
    const onReinstate = vi.fn().mockResolvedValue(undefined);
    const onClearAbuse = vi.fn().mockResolvedValue(undefined);

    render(
      createElement(AccountsView, {
        accounts: [revokedFlagged],
        selectedAccount: revokedFlagged,
        onSelectAccount: vi.fn(),
        onUnbindDevice: vi.fn(),
        onIssueLicense: vi.fn(),
        onUpdatePlanOrExtend: vi.fn(),
        onRevokeLicense: vi.fn(),
        onReinstateLicense: onReinstate,
        onClearAbuseFlag: onClearAbuse
      })
    );

    // Clear Abuse Flag flow
    fireEvent.click(screen.getByRole('button', { name: /Clear Abuse Flag/i }));
    fireEvent.change(screen.getByPlaceholderText(/Enter review reason/i), {
      target: { value: 'Verified new packing PC' }
    });
    fireEvent.click(screen.getByRole('button', { name: /Confirm Clear Flag/i }));
    await waitFor(() => {
      expect(onClearAbuse).toHaveBeenCalledWith(revokedFlagged.id, 'Verified new packing PC');
    });

    // Reinstate License flow
    fireEvent.click(screen.getByRole('button', { name: /Reinstate License/i }));
    fireEvent.change(screen.getByPlaceholderText(/Enter reinstatement reason/i), {
      target: { value: 'Dispute resolved by bank' }
    });
    fireEvent.click(screen.getByRole('button', { name: /Confirm Reinstatement/i }));
    await waitFor(() => {
      expect(onReinstate).toHaveBeenCalledWith(revokedFlagged.id, 'Dispute resolved by bank');
    });
  });

  it('shows empty state when no captured payments exist and plots real sparkline otherwise', () => {
    const { rerender } = render(
      createElement(OverviewView, {
        accounts: INITIAL_PREVIEW_ACCOUNTS,
        webhooks: INITIAL_PREVIEW_WEBHOOKS,
        system: { ...EMPTY_SYSTEM_STATE, revenueTrend30d: [] },
        onSelectAccount: vi.fn()
      })
    );
    expect(screen.getByText('No captured payments yet')).toBeTruthy();

    rerender(
      createElement(OverviewView, {
        accounts: INITIAL_PREVIEW_ACCOUNTS,
        webhooks: INITIAL_PREVIEW_WEBHOOKS,
        system: {
          ...EMPTY_SYSTEM_STATE,
          revenueTrend30d: [
            { date: '2026-12-25', amountPaise: 249_900, count: 1 },
            { date: '2026-12-26', amountPaise: 449_900, count: 1 }
          ]
        },
        onSelectAccount: vi.fn()
      })
    );
    expect(screen.queryByText('No captured payments yet')).toBeNull();
    expect(screen.getByText(/₹6,998 captured/i)).toBeTruthy();
  });

  it('ships strict security headers and noindex directives', () => {
    const headers = readFileSync(resolve(process.cwd(), 'public/_headers'), 'utf8');
    expect(headers).toContain('X-Robots-Tag: noindex, nofollow');
    expect(headers).toContain('X-Frame-Options: DENY');
    expect(headers).toContain('Referrer-Policy: no-referrer');
    expect(headers).toContain('Cache-Control: no-store');

    const vercel = JSON.parse(readFileSync(resolve(process.cwd(), 'vercel.json'), 'utf8')) as {
      headers: Array<{ headers: Array<{ key: string; value: string }> }>;
    };
    const keys = vercel.headers[0].headers.map((h) => h.key);
    expect(keys).toContain('X-Robots-Tag');
    expect(keys).toContain('X-Frame-Options');
    expect(keys).toContain('Content-Security-Policy');
    expect(keys).toContain('Referrer-Policy');
    expect(keys).toContain('Cache-Control');
  });

  it('enforces 15-minute idle timeout with 60-second pre-lock warning', () => {
    expect(IDLE_TIMEOUT_MS).toBe(15 * 60 * 1000);
    expect(IDLE_WARNING_MS).toBe(60 * 1000);
  });

  it('masks sensitive values by default and reveals on click', () => {
    render(createElement(MaskedValue, { value: 'dispatch@suratlooms.example', kind: 'email' }));
    expect(screen.queryByText('dispatch@suratlooms.example')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Reveal sensitive value/i }));
    expect(screen.getByText('dispatch@suratlooms.example')).toBeTruthy();
  });

  it('filters accounts and webhooks inside the Ctrl+K CommandBar', () => {
    const onSelect = vi.fn();
    render(
      createElement(CommandBar, {
        open: true,
        onClose: vi.fn(),
        accounts: INITIAL_PREVIEW_ACCOUNTS,
        webhooks: INITIAL_PREVIEW_WEBHOOKS,
        onSelectAccount: onSelect,
        onOpenPayments: vi.fn()
      })
    );
    const input = screen.getByLabelText('Command bar search input');
    fireEvent.change(input, { target: { value: 'jti_jb_4022' } });
    expect(screen.getByText('Jaipur Block Prints')).toBeTruthy();
    fireEvent.click(screen.getByText('Jaipur Block Prints'));
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('surfaces live API errors cleanly', async () => {
    const failFetch = vi.fn().mockResolvedValue({ ok: false, status: 403 });
    await expect(
      adminApi.getOverview({
        accessToken: 'bad',
        baseUrl: 'https://admin-api.example',
        fetchImpl: failFetch as unknown as typeof fetch
      })
    ).rejects.toThrow(/403/);
  });
});

// @vitest-environment jsdom
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { csvCell, formatIST, formatPaiseINR, formatRelativeDays } from './lib/format';
import { canUsePreviewMode, IDLE_TIMEOUT_MS, IDLE_WARNING_MS } from './config/env';
import {
  adminApi,
  AdminApiError,
  adminFetch,
  EMPTY_SYSTEM_STATE,
  getPlanMonthlyMrrPaise,
  INITIAL_PREVIEW_ACCOUNTS,
  INITIAL_PREVIEW_WEBHOOKS
} from './lib/adminApi';
import { MaskedValue } from './components/AdminUi';
import { CommandBar } from './components/CommandBar';
import { AccountsView } from './views/AccountsView';
import { AuditLogView } from './views/AuditLogView';
import { OverviewView } from './views/OverviewView';
import { PaymentsView } from './views/PaymentsView';
import { LoginMfaGate } from './components/LoginMfaGate';
import * as supabaseMod from './lib/supabase';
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
    expect(headers).toContain('Strict-Transport-Security: max-age=31536000; includeSubDomains; preload');
    expect(headers).toContain('Cache-Control: no-store');

    const vercel = JSON.parse(readFileSync(resolve(process.cwd(), 'vercel.json'), 'utf8')) as {
      headers: Array<{ headers: Array<{ key: string; value: string }> }>;
    };
    const keys = vercel.headers[0].headers.map((h) => h.key);
    expect(keys).toContain('X-Robots-Tag');
    expect(keys).toContain('X-Frame-Options');
    expect(keys).toContain('Strict-Transport-Security');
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

  it('maps raw snake_case admin-api payloads cleanly and renders Accounts, Payments, and AuditLog views', async () => {
    const rawCustomersPayload = {
      ok: true,
      total: 1,
      customers: [
        {
          id: 'cust_live_01',
          email: 'owner@meeshoseller.in',
          phone: '+91 98111 22334',
          business_name: 'Raja Textiles',
          status: 'active',
          created_at: '2026-12-01T06:00:00.000Z',
          licenses: [
            {
              id: 'lic_live_01',
              customer_id: 'cust_live_01',
              jti: 'sab_live_jti_1',
              plan: 'claimradar',
              billing_cycle: 'annual',
              status: 'active',
              seats: 1,
              max_seats: 2,
              payment_ref: 'UTR5544332211',
              issued_at: '2026-12-10T06:00:00.000Z',
              expires_at: '2027-12-10T06:00:00.000Z',
              signed_token_hash: 'abcdef1234567890abcdef1234567890',
              token: 'eyJhbGciOiJFUzI1NiJ9.payload.sig',
              abuse_flagged: false
            }
          ],
          devices: [
            {
              id: 'dev_live_01',
              license_jti: 'sab_live_jti_1',
              fingerprint_hash: 'fp_9988776655',
              label: 'Packing Desk A',
              platform: { browser: 'Chrome', os: 'Win11' },
              first_seen_at: '2026-12-10T06:05:00.000Z',
              last_seen_at: '2026-12-26T04:00:00.000Z'
            }
          ]
        }
      ]
    };

    const rawWebhooksPayload = {
      ok: true,
      total: 1,
      webhooks: [
        {
          event_id: 'evt_live_900',
          event_type: 'payment.captured',
          processed_at: '2026-12-26T05:30:00.000Z',
          payload: {
            hmac_verified: true,
            payload: {
              payment: {
                entity: {
                  id: 'pay_live_900',
                  amount: 449_900,
                  currency: 'INR',
                  email: 'owner@meeshoseller.in',
                  notes: { plan: 'claimradar' }
                }
              }
            }
          }
        }
      ]
    };

    const rawAuditPayload = {
      ok: true,
      total: 1,
      logs: [
        {
          id: 'aud_live_01',
          admin_user_id: 'adm_1',
          admin_email: 'founder@saboot.in',
          action: 'license.issue',
          target_type: 'license',
          target_id: 'sab_live_jti_1',
          before_state: null,
          after_state: { plan: 'claimradar', status: 'active', reason: 'Manual UPI verified' },
          ip_hash: 'hash123',
          created_at: '2026-12-10T06:00:00.000Z'
        }
      ]
    };

    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/customers')) {
        return { ok: true, json: async () => rawCustomersPayload };
      }
      if (url.includes('/webhooks')) {
        return { ok: true, json: async () => rawWebhooksPayload };
      }
      if (url.includes('/audit-logs')) {
        return { ok: true, json: async () => rawAuditPayload };
      }
      return { ok: false, status: 404 };
    });

    const opts = {
      accessToken: 'jwt-aal2',
      baseUrl: 'https://admin-api.example',
      fetchImpl: fetchMock as unknown as typeof fetch
    };

    const [{ customers }, { events }, { logs }] = await Promise.all([
      adminApi.listCustomers(opts),
      adminApi.listWebhooks(opts),
      adminApi.listAuditLogs(opts)
    ]);

    expect(customers).toHaveLength(1);
    expect(events).toHaveLength(1);
    expect(logs).toHaveLength(1);

    // Assert zero undefined fields across mapped shapes
    for (const obj of [customers[0], customers[0].devices[0], customers[0].licenseHistory[0], events[0], logs[0]]) {
      for (const value of Object.values(obj)) {
        expect(value).not.toBeUndefined();
      }
    }

    render(
      createElement(AccountsView, {
        accounts: customers,
        selectedAccount: customers[0],
        onSelectAccount: vi.fn(),
        onUnbindDevice: vi.fn(),
        onIssueLicense: vi.fn(),
        onUpdatePlanOrExtend: vi.fn(),
        onRevokeLicense: vi.fn()
      })
    );
    expect(screen.getAllByText('Raja Textiles').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Packing Desk A')).toBeTruthy();
    cleanup();

    render(createElement(PaymentsView, { webhooks: events, onReconcile: vi.fn() }));
    expect(screen.getAllByText('pay_live_900').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('₹4,499').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('ClaimRadar Pro').length).toBeGreaterThanOrEqual(1);
    cleanup();

    render(createElement(AuditLogView, { entries: logs }));
    expect(screen.getByText('license: sab_live_jti_1')).toBeTruthy();
    expect(screen.getAllByText(/Manual UPI verified/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('10-Dec-2026 11:30:00 IST')).toBeTruthy();
  });

  it('denies non-super_admin users and walks first-time super_admin through enroll_mfa QR setup', async () => {
    const signOut = vi.fn().mockResolvedValue({ error: null });
    const enroll = vi.fn().mockResolvedValue({
      data: {
        id: 'factor_totp_new',
        totp: {
          qr_code: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"></svg>',
          secret: 'JBSWY3DPEHPK3PXP'
        }
      },
      error: null
    });
    const challenge = vi.fn().mockResolvedValue({
      data: { id: 'chal_01' },
      error: null
    });
    const verify = vi.fn().mockResolvedValue({ data: {}, error: null });
    const getAuthenticatorAssuranceLevel = vi.fn().mockResolvedValue({
      data: { currentLevel: 'aal2', nextLevel: 'aal2' },
      error: null
    });
    const getSession = vi.fn().mockResolvedValue({
      data: { session: { access_token: 'tok-aal2' } },
      error: null
    });
    const signInWithPassword = vi
      .fn()
      // 1st attempt: non-admin role
      .mockResolvedValueOnce({
        data: {
          user: { id: 'u1', email: 'viewer@saboot.in', app_metadata: { role: 'user' } },
          session: { access_token: 'tok-user' }
        },
        error: null
      })
      // 2nd attempt: first-time super_admin with no verified TOTP factor
      .mockResolvedValueOnce({
        data: {
          user: { id: 'a1', email: 'founder@saboot.in', app_metadata: { role: 'super_admin' } },
          session: { access_token: 'tok-aal1' }
        },
        error: null
      });
    const listFactors = vi.fn().mockResolvedValue({
      data: { totp: [], phone: [], all: [] },
      error: null
    });

    const spy = vi.spyOn(supabaseMod, 'getSupabaseClient').mockReturnValue({
      auth: {
        signInWithPassword,
        signOut,
        getSession,
        mfa: {
          listFactors,
          enroll,
          challenge,
          verify,
          getAuthenticatorAssuranceLevel
        }
      }
    } as unknown as ReturnType<typeof supabaseMod.getSupabaseClient>);

    const onAuthenticated = vi.fn();
    try {
      render(createElement(LoginMfaGate, { onAuthenticated }));

      // 1. Non-super_admin rejected immediately
      fireEvent.change(screen.getByLabelText(/Admin Email/i), {
        target: { value: 'viewer@saboot.in' }
      });
      fireEvent.change(screen.getByLabelText(/Password/i), {
        target: { value: 'secret-pass' }
      });
      fireEvent.click(screen.getByRole('button', { name: /Continue to TOTP MFA/i }));
      await waitFor(() => {
        expect(screen.getByRole('alert').textContent).toContain(
          'Access denied: administrator role required'
        );
      });
      expect(signOut).toHaveBeenCalledTimes(1);
      expect(enroll).not.toHaveBeenCalled();

      // 2. First-time super_admin enters enroll_mfa QR setup
      fireEvent.change(screen.getByLabelText(/Admin Email/i), {
        target: { value: 'founder@saboot.in' }
      });
      fireEvent.click(screen.getByRole('button', { name: /Continue to TOTP MFA/i }));
      await waitFor(() => {
        expect(screen.getByText(/Set Up Authenticator App/i)).toBeTruthy();
      });
      expect(enroll).toHaveBeenCalledWith({
        factorType: 'totp',
        friendlyName: 'SABOOT Admin Authenticator'
      });
      expect(screen.getByTestId('mfa-enroll-secret').textContent).toBe('JBSWY3DPEHPK3PXP');
      const qrImg = screen.getByAltText(/TOTP Authenticator QR code/i) as HTMLImageElement;
      expect(qrImg.src).toContain('data:image/svg+xml');

      // 3. Submit 6-digit code -> challenge -> verify -> aal2 -> unlock
      fireEvent.change(screen.getByLabelText(/6-Digit Authenticator Code/i), {
        target: { value: '123456' }
      });
      fireEvent.click(screen.getByRole('button', { name: /Enable MFA & Unlock/i }));
      await waitFor(() => {
        expect(onAuthenticated).toHaveBeenCalledWith({
          email: 'founder@saboot.in',
          aal: 'aal2',
          accessToken: 'tok-aal2',
          previewMode: false
        });
      });
      expect(challenge).toHaveBeenCalledWith({ factorId: 'factor_totp_new' });
      expect(verify).toHaveBeenCalledWith({
        factorId: 'factor_totp_new',
        challengeId: 'chal_01',
        code: '123456'
      });
    } finally {
      spy.mockRestore();
    }
  });

  it('returns — for missing expiry dates and computes exact MRR paise by billing cycle', () => {
    expect(formatRelativeDays(0)).toBe('—');
    expect(getPlanMonthlyMrrPaise('starter', 'monthly')).toBe(34_900);
    expect(getPlanMonthlyMrrPaise('claimradar', 'monthly')).toBe(59_900);
    expect(getPlanMonthlyMrrPaise('warehouse', 'monthly')).toBe(119_900);
    expect(getPlanMonthlyMrrPaise('starter', 'annual')).toBe(Math.round(249_900 / 12));
    expect(getPlanMonthlyMrrPaise('claimradar', 'annual')).toBe(Math.round(449_900 / 12));
    expect(getPlanMonthlyMrrPaise('warehouse', 'annual')).toBe(Math.round(899_900 / 12));
  });

  it('aborts hung adminFetch requests cleanly with HTTP 408 TIMEOUT', async () => {
    const hangingFetch = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('The operation was aborted.', 'AbortError'));
          });
        })
    );
    await expect(
      adminFetch('/overview', {
        baseUrl: 'https://admin-api.example',
        fetchImpl: hangingFetch as unknown as typeof fetch,
        timeoutMs: 25
      })
    ).rejects.toMatchObject({ status: 408, code: 'TIMEOUT' });
  });

  it('requests limit=100 on listCustomers/listWebhooks/listAuditLogs and omits Content-Type on GET', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true, customers: [], webhooks: [], logs: [], total: 0 })
    });
    const opts = {
      accessToken: 'tok',
      baseUrl: 'https://admin-api.example',
      fetchImpl: fetchMock as unknown as typeof fetch
    };
    await Promise.all([
      adminApi.listCustomers(opts),
      adminApi.listWebhooks(opts),
      adminApi.listAuditLogs(opts)
    ]);
    const urls = fetchMock.mock.calls.map((c) => String(c[0]));
    expect(urls).toContain('https://admin-api.example/customers?limit=100');
    expect(urls).toContain('https://admin-api.example/webhooks?limit=100');
    expect(urls).toContain('https://admin-api.example/audit-logs?limit=100');
    const firstHeaders = fetchMock.mock.calls[0][1].headers as Headers;
    expect(firstHeaders.has('Content-Type')).toBe(false);
  });

  it('unenrolls stale unverified TOTP factors before re-enrolling and fails closed if listFactors fails', async () => {
    const signOut = vi.fn().mockResolvedValue({ error: null });
    const unenroll = vi.fn().mockResolvedValue({ data: {}, error: null });
    const enroll = vi.fn().mockResolvedValue({
      data: {
        id: 'factor_fresh',
        totp: { qr_code: '<svg xmlns="http://www.w3.org/2000/svg"></svg>', secret: 'SECRET123' }
      },
      error: null
    });
    const listFactors = vi
      .fn()
      .mockResolvedValueOnce({ data: null, error: { message: 'boom' } })
      .mockResolvedValueOnce({
        data: { totp: [{ id: 'factor_stale', status: 'unverified' }], phone: [], all: [] },
        error: null
      });
    const signInWithPassword = vi.fn().mockResolvedValue({
      data: {
        user: { id: 'a1', email: 'founder@saboot.in', app_metadata: { role: 'super_admin' } },
        session: { access_token: 'tok-aal1' }
      },
      error: null
    });
    const spy = vi.spyOn(supabaseMod, 'getSupabaseClient').mockReturnValue({
      auth: {
        signInWithPassword,
        signOut,
        mfa: { listFactors, unenroll, enroll }
      }
    } as unknown as ReturnType<typeof supabaseMod.getSupabaseClient>);

    try {
      render(createElement(LoginMfaGate, { onAuthenticated: vi.fn() }));
      fireEvent.change(screen.getByLabelText(/Admin Email/i), {
        target: { value: 'founder@saboot.in' }
      });
      fireEvent.change(screen.getByLabelText(/Password/i), {
        target: { value: 'secret-pass' }
      });

      // 1. listFactors error -> fails closed via signOut
      fireEvent.click(screen.getByRole('button', { name: /Continue to TOTP MFA/i }));
      await waitFor(() => {
        expect(screen.getByRole('alert').textContent).toContain('Unable to check MFA factors');
      });
      expect(signOut).toHaveBeenCalledTimes(1);

      // 2. Retry with stale unverified factor -> unenrolls stale before calling enroll
      fireEvent.click(screen.getByRole('button', { name: /Continue to TOTP MFA/i }));
      await waitFor(() => {
        expect(screen.getByText(/Set Up Authenticator App/i)).toBeTruthy();
      });
      expect(unenroll).toHaveBeenCalledWith({ factorId: 'factor_stale' });
      expect(enroll).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }
  });

  it('disables license action buttons when activeJti is empty and shows empty state when filtered list is empty', () => {
    const noLicAcc = {
      ...INITIAL_PREVIEW_ACCOUNTS[0],
      activeJti: '',
      abuseFlagged: true
    };
    render(
      createElement(AccountsView, {
        accounts: [noLicAcc],
        selectedAccount: noLicAcc,
        onSelectAccount: vi.fn(),
        onUnbindDevice: vi.fn(),
        onIssueLicense: vi.fn(),
        onUpdatePlanOrExtend: vi.fn(),
        onRevokeLicense: vi.fn(),
        onClearAbuseFlag: vi.fn()
      })
    );
    expect((screen.getByRole('button', { name: /Plan \/ Extend/i }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: /Revoke Key/i }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: /Clear Abuse Flag/i }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(screen.getByLabelText('Search accounts'), { target: { value: 'zzzz-no-match' } });
    expect(screen.getAllByText('No accounts match your filter.').length).toBeGreaterThanOrEqual(1);
  });
});

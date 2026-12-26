// @vitest-environment jsdom
import { render, screen, fireEvent } from '@testing-library/react';
import { createElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { csvCell, formatIST, formatPaiseINR } from './lib/format';
import { canUsePreviewMode, IDLE_TIMEOUT_MS, IDLE_WARNING_MS } from './config/env';
import { adminApi, INITIAL_PREVIEW_ACCOUNTS, INITIAL_PREVIEW_WEBHOOKS } from './lib/adminApi';
import { MaskedValue } from './components/AdminUi';
import { CommandBar } from './components/CommandBar';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('SABOOT Admin Control Plane helpers & security config', () => {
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
    });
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

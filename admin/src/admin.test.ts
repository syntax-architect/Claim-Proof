// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { csvCell, formatIST, formatPaiseINR } from './lib/format';
import { canUsePreviewMode } from './config/env';
import { adminApi } from './lib/adminApi';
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
});

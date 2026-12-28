import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { BRAND } from '../config/brand';
import * as plans from '../config/plans';
import { ToastProvider } from '../components/ui';
import { PaywallProvider, usePaywall } from '../providers/PaywallProvider';
import { PaywallModal } from '../components/paywall/PaywallModal';
import { PaymentStatusModal } from '../components/paywall/PaymentStatusModal';
import PricingPage from '../pages/PricingPage';
import { assertProductionCheckoutEnv, getMissingCheckoutEnvVars } from '../config/checkoutEnv';

vi.mock('../services/licenseService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/licenseService')>();
  return {
    ...actual,
    useLicense: () => ({
      plan: 'free',
      seats: 1,
      deviceFingerprint: 'test-fp',
      boundDevices: ['test-fp'],
      demo: false
    })
  };
});

function PaywallHarness() {
  const { openPaywall } = usePaywall();
  useEffect(() => {
    openPaywall({ plan: 'claimradar' });
  }, [openPaywall]);
  return <PaywallModal />;
}

describe('Production checkout env validation', () => {
  it('fails naming VITE_SABOOT_VPA when missing, invalid, or placeholder', () => {
    expect(() =>
      assertProductionCheckoutEnv(
        { VITE_SUPPORT_WHATSAPP_NUMBER: '919900112233' },
        { command: 'build', mode: 'production' }
      )
    ).toThrow(/VITE_SABOOT_VPA/);

    expect(() =>
      assertProductionCheckoutEnv(
        { VITE_SABOOT_VPA: 'saboot@upi', VITE_SUPPORT_WHATSAPP_NUMBER: '919900112233' },
        { command: 'build', mode: 'production' }
      )
    ).toThrow(/VITE_SABOOT_VPA/);

    expect(() =>
      assertProductionCheckoutEnv(
        { VITE_SABOOT_VPA: 'not-a-vpa', VITE_SUPPORT_WHATSAPP_NUMBER: '919900112233' },
        { command: 'build', mode: 'production' }
      )
    ).toThrow(/VITE_SABOOT_VPA/);
  });

  it('fails naming VITE_SUPPORT_WHATSAPP_NUMBER when missing, too short, or placeholder', () => {
    expect(() =>
      assertProductionCheckoutEnv(
        { VITE_SABOOT_VPA: 'merchant@okhdfcbank' },
        { command: 'build', mode: 'production' }
      )
    ).toThrow(/VITE_SUPPORT_WHATSAPP_NUMBER/);

    for (const placeholder of [
      '+919876543210',
      '9876543210',
      '910000000000',
      '0000000000',
      '1234567890',
      '12345'
    ]) {
      expect(() =>
        assertProductionCheckoutEnv(
          { VITE_SABOOT_VPA: 'merchant@okhdfcbank', VITE_SUPPORT_WHATSAPP_NUMBER: placeholder },
          { command: 'build', mode: 'production' }
        )
      ).toThrow(/VITE_SUPPORT_WHATSAPP_NUMBER/);
    }
  });

  it('fails naming BOTH variables when both are missing', () => {
    const missing = getMissingCheckoutEnvVars({});
    expect(missing.map((m) => m.name)).toEqual([
      'VITE_SABOOT_VPA',
      'VITE_SUPPORT_WHATSAPP_NUMBER'
    ]);

    expect(() =>
      assertProductionCheckoutEnv({}, { command: 'build', mode: 'production' })
    ).toThrow(/VITE_SABOOT_VPA[\s\S]*VITE_SUPPORT_WHATSAPP_NUMBER/);
  });

  it('passes in production build when both real values are set', () => {
    expect(() =>
      assertProductionCheckoutEnv(
        {
          VITE_SABOOT_VPA: 'merchant@okhdfcbank',
          VITE_SUPPORT_WHATSAPP_NUMBER: '+919900112233'
        },
        { command: 'build', mode: 'production' }
      )
    ).not.toThrow();
  });

  it('does not throw in dev mode, test mode, or serve command when vars are missing', () => {
    expect(() =>
      assertProductionCheckoutEnv({}, { command: 'serve', mode: 'development' })
    ).not.toThrow();
    expect(() =>
      assertProductionCheckoutEnv({}, { command: 'serve', mode: 'test' })
    ).not.toThrow();
    expect(() =>
      assertProductionCheckoutEnv({}, { command: 'build', mode: 'development' })
    ).not.toThrow();
    expect(() =>
      assertProductionCheckoutEnv({}, { command: 'build', mode: 'test' })
    ).not.toThrow();
  });
});

describe('Checkout links with missing vs configured env vars', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(plans, 'getPaymentUrl').mockReturnValue(null);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('uses mailto: without target=_blank and zero placeholders when WhatsApp is missing', () => {
    vi.stubEnv('VITE_SUPPORT_WHATSAPP_NUMBER', '');
    vi.stubEnv('VITE_WHATSAPP_NUMBER', '');
    vi.stubEnv('VITE_SABOOT_VPA', '');

    const { container } = render(
      <ToastProvider>
        <PaywallProvider>
          <PaywallHarness />
        </PaywallProvider>
      </ToastProvider>
    );

    const link = screen.getByRole('link', { name: /Contact support to buy/i });
    expect(link.getAttribute('href')).toMatch(
      new RegExp(`^mailto:${BRAND.supportEmail.replace('.', '\\.')}\\?`)
    );
    expect(link.getAttribute('target')).toBeNull();
    expect(container.textContent).not.toContain('9876543210');
    expect(container.textContent).not.toContain('saboot@upi');
    expect(container.querySelectorAll('img')).toHaveLength(0);
  });

  it('uses wa.me with target=_blank on PricingPage when WhatsApp and VPA are set', () => {
    vi.stubEnv('VITE_SUPPORT_WHATSAPP_NUMBER', '919900112233');
    vi.stubEnv('VITE_SABOOT_VPA', 'merchant@okhdfcbank');

    render(
      <ToastProvider>
        <PricingPage />
      </ToastProvider>
    );

    const links = screen.getAllByRole('link', { name: /Contact support to buy/i });
    expect(links).toHaveLength(3);
    for (const link of links) {
      expect(link.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/919900112233\?text=/);
      expect(link.getAttribute('target')).toBe('_blank');
    }
  });
});

describe('Single source of truth for BRAND.supportEmail', () => {
  it('contains no hardcoded support@saboot.in strings in src outside brand.ts and tests', () => {
    const srcRoot = resolve(process.cwd(), 'src');
    const walk = (dir: string): string[] => {
      const files: string[] = [];
      for (const entry of readdirSync(dir)) {
        const full = join(dir, entry);
        if (statSync(full).isDirectory()) {
          files.push(...walk(full));
        } else if (/\.(ts|tsx|json)$/i.test(entry) && !/\.test\.(ts|tsx)$/i.test(entry)) {
          files.push(full);
        }
      }
      return files;
    };

    const hits: string[] = [];
    for (const file of walk(srcRoot)) {
      const normalized = file.replace(/\\/g, '/');
      if (normalized.endsWith('/src/config/brand.ts')) continue;
      const content = readFileSync(file, 'utf8');
      if (content.includes('support@saboot.in')) {
        hits.push(normalized);
      }
    }

    expect(hits).toEqual([]);
  });

  it('interpolates BRAND.supportEmail in PaymentStatusModal pending and failed views', () => {
    const { rerender } = render(
      <PaymentStatusModal state={{ kind: 'payment_pending', paymentId: 'pay_1' }} onClose={vi.fn()} />
    );
    expect(screen.getAllByText(new RegExp(BRAND.supportEmail.replace('.', '\\.'))).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('link', { name: new RegExp(BRAND.supportEmail.replace('.', '\\.')) }).getAttribute('href')).toContain(
      `mailto:${BRAND.supportEmail}`
    );

    rerender(
      <PaymentStatusModal state={{ kind: 'payment_failed' }} onClose={vi.fn()} />
    );
    expect(screen.getAllByText(new RegExp(BRAND.supportEmail.replace('.', '\\.'))).length).toBeGreaterThanOrEqual(1);
  });
});

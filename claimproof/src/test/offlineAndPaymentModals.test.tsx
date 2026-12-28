import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { axe, toHaveNoViolations } from 'jest-axe';
import { ToastProvider } from '../components/ui';
import { OfflineActionProvider, useOfflineAction } from '../providers/OfflineActionProvider';
import {
  clearPaymentReturnParams,
  parsePaymentReturnParams,
  PaymentStatusModal
} from '../components/paywall/PaymentStatusModal';

expect.extend(toHaveNoViolations);

function OfflineHarness({ onRan }: { onRan: () => void }) {
  const { guardOnlineAction } = useOfflineAction();
  return (
    <button
      type="button"
      onClick={() =>
        guardOnlineAction(
          {
            actionLabel: 'Purchase ClaimRadar Pro via Razorpay',
            showOfflineKeyHint: true,
            onOpenOfflineKey: () => undefined
          },
          onRan
        )
      }
    >
      Trigger Online Action
    </button>
  );
}

describe('OfflineActionProvider & OfflineActionModal', () => {
  const originalOnLine = Object.getOwnPropertyDescriptor(Navigator.prototype, 'onLine');

  const setOnline = (online: boolean) => {
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      get: () => online
    });
  };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    if (originalOnLine) {
      Object.defineProperty(Navigator.prototype, 'onLine', originalOnLine);
    }
  });

  it('runs online action immediately when connected', () => {
    setOnline(true);
    const onRan = vi.fn();
    render(
      <ToastProvider>
        <OfflineActionProvider>
          <OfflineHarness onRan={onRan} />
        </OfflineActionProvider>
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Trigger Online Action/i }));
    expect(onRan).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('offline-action-modal')).toBeNull();
  });

  it('intercepts online action when offline, shows reassuring modal, and retries when back online', async () => {
    setOnline(false);
    const onRan = vi.fn();
    const { container } = render(
      <ToastProvider>
        <OfflineActionProvider>
          <OfflineHarness onRan={onRan} />
        </OfflineActionProvider>
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Trigger Online Action/i }));
    expect(onRan).not.toHaveBeenCalled();
    expect(screen.getByTestId('offline-action-modal')).toBeDefined();
    expect(screen.getByText(/Purchase ClaimRadar Pro via Razorpay/i)).toBeDefined();
    expect(screen.getByText(/What still works offline right now/i)).toBeDefined();

    const axeResults = await axe(container, { rules: { region: { enabled: false } } });
    expect(axeResults).toHaveNoViolations();

    // Still offline retry keeps modal open and does not execute
    fireEvent.click(screen.getByRole('button', { name: /Check connection & retry/i }));
    expect(onRan).not.toHaveBeenCalled();

    // Go back online and retry
    setOnline(true);
    fireEvent.click(screen.getByRole('button', { name: /Check connection & retry/i }));
    expect(onRan).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('offline-action-modal')).toBeNull();
  });
});

describe('PaymentStatusModal & URL Return Param Parsing', () => {
  it('parses valid payment return query params safely without granting access', () => {
    expect(parsePaymentReturnParams('?payment=success&razorpay_payment_id=pay_ABC123&plan=claimradar')).toEqual({
      kind: 'return_success',
      paymentId: 'pay_ABC123',
      plan: 'claimradar'
    });
    expect(parsePaymentReturnParams('?payment_status=pending&payment_id=pay_999')).toEqual({
      kind: 'payment_pending',
      paymentId: 'pay_999',
      plan: undefined
    });
    expect(parsePaymentReturnParams('?payment=failed')).toEqual({
      kind: 'payment_failed',
      paymentId: undefined,
      plan: undefined
    });
    expect(parsePaymentReturnParams('?razorpay_payment_link_status=cancelled')).toEqual({
      kind: 'payment_cancelled',
      paymentId: undefined,
      plan: undefined
    });
    expect(parsePaymentReturnParams('?foo=bar')).toBeNull();
  });

  it('parses and strips payment return params from hash URLs', () => {
    window.history.replaceState(
      null,
      '',
      '/#/pricing?payment=success&razorpay_payment_id=pay_HASH1&keep=2'
    );
    expect(parsePaymentReturnParams()).toEqual({
      kind: 'return_success',
      paymentId: 'pay_HASH1',
      plan: undefined
    });
    clearPaymentReturnParams();
    expect(window.location.hash).toBe('#/pricing?keep=2');
    window.history.replaceState(null, '', '/');
  });

  it('strips payment query params cleanly from browser history', () => {
    window.history.replaceState(null, '', '/?payment=success&razorpay_payment_id=pay_123&keep=1#/pricing');
    clearPaymentReturnParams();
    expect(window.location.search).toBe('?keep=1');
    expect(window.location.hash).toBe('#/pricing');
    window.history.replaceState(null, '', '/');
  });

  it('renders activated status modal with IST expiry and passes axe', async () => {
    const onClose = vi.fn();
    const { container } = render(
      <PaymentStatusModal
        state={{
          kind: 'upgraded',
          plan: 'warehouse',
          seats: 3,
          expiresAt: Date.UTC(2027, 11, 27, 6, 30, 0),
          paymentId: 'pay_UPG001'
        }}
        onClose={onClose}
      />
    );

    expect(screen.getByTestId('payment-status-modal-upgraded')).toBeDefined();
    expect(screen.getByText(/Upgraded to Warehouse 3-Table Pack/i)).toBeDefined();
    expect(screen.getByText(/IST/)).toBeDefined();
    expect(screen.getByText('pay_UPG001')).toBeDefined();

    const axeResults = await axe(container, { rules: { region: { enabled: false } } });
    expect(axeResults).toHaveNoViolations();
  });

  it('renders checkout_opened, pending, failed, and cancelled states cleanly', () => {
    const { rerender } = render(
      <PaymentStatusModal
        state={{
          kind: 'checkout_opened',
          plan: 'claimradar',
          amountInr: 4499,
          onPasteKey: vi.fn()
        }}
        onClose={vi.fn()}
      />
    );
    expect(screen.getByTestId('payment-status-modal-checkout_opened')).toBeDefined();
    expect(screen.getByText(/₹4,499/)).toBeDefined();

    rerender(
      <PaymentStatusModal
        state={{ kind: 'payment_pending', paymentId: 'pay_PEND1' }}
        onClose={vi.fn()}
      />
    );
    expect(screen.getByTestId('payment-status-modal-payment_pending')).toBeDefined();
    expect(screen.getByText(/Please do not pay again/i)).toBeDefined();

    rerender(
      <PaymentStatusModal
        state={{ kind: 'payment_failed', errorDetail: 'Bank declined' }}
        onClose={vi.fn()}
      />
    );
    expect(screen.getByTestId('payment-status-modal-payment_failed')).toBeDefined();
    expect(screen.getByText(/Bank declined/)).toBeDefined();

    rerender(
      <PaymentStatusModal
        state={{ kind: 'payment_cancelled' }}
        onClose={vi.fn()}
      />
    );
    expect(screen.getByTestId('payment-status-modal-payment_cancelled')).toBeDefined();
  });
});

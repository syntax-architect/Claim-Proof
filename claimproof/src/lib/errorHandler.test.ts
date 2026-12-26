import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { setupGlobalErrorHandlers, teardownGlobalErrorHandlers } from './errorHandler';
import * as crashGuard from '../services/recorderCrashGuard';
import type { ToastPayload } from '../components/ui';

describe('global errorHandler', () => {
  beforeEach(() => {
    teardownGlobalErrorHandlers();
  });

  afterEach(() => {
    teardownGlobalErrorHandlers();
  });

  it('handles window.onerror by triggering emergency save and dispatching plain-language toast', () => {
    const emergencySpy = vi.spyOn(crashGuard, 'triggerEmergencySave');
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const toastListener = vi.fn();

    window.addEventListener('cp-toast', (e) => {
      const custom = e as CustomEvent<ToastPayload>;
      toastListener(custom.detail);
    });

    setupGlobalErrorHandlers();

    // Trigger window.onerror with a raw TypeError string
    const testError = new TypeError("Cannot read properties of undefined (reading 'length')");
    window.onerror?.(
      "Uncaught TypeError: Cannot read properties of undefined (reading 'length')",
      'main.js',
      42,
      10,
      testError
    );

    expect(emergencySpy).toHaveBeenCalledWith(testError);
    expect(toastListener).toHaveBeenCalledWith(
      expect.objectContaining({
        tone: 'error',
        title: 'Something went wrong',
        message:
          'Something went wrong loading this view. Refresh the station or open Diagnostics in Settings.'
      })
    );
    expect(warnSpy).toHaveBeenCalled();

    emergencySpy.mockRestore();
    warnSpy.mockRestore();
  });

  it('handles unhandledrejection by triggering emergency save and dispatching plain-language toast', () => {
    const emergencySpy = vi.spyOn(crashGuard, 'triggerEmergencySave');
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const toastListener = vi.fn();

    window.addEventListener('cp-toast', (e) => {
      const custom = e as CustomEvent<ToastPayload>;
      toastListener(custom.detail);
    });

    setupGlobalErrorHandlers();

    // Dispatch unhandledrejection
    const rejectionError = new Error('File System Access API permission revoked');
    const rejectionEvent = new Event('unhandledrejection') as unknown as PromiseRejectionEvent;
    Object.defineProperty(rejectionEvent, 'reason', { value: rejectionError });
    window.dispatchEvent(rejectionEvent);

    expect(emergencySpy).toHaveBeenCalledWith(rejectionError);
    expect(toastListener).toHaveBeenCalledWith(
      expect.objectContaining({
        tone: 'error',
        title: 'Background task interrupted',
        message:
          'Something went wrong loading this view. Refresh the station or open Diagnostics in Settings.'
      })
    );
    expect(warnSpy).toHaveBeenCalled();

    emergencySpy.mockRestore();
    warnSpy.mockRestore();
  });
});

/* SABOOT Suite — Global error & unhandled rejection handlers.
 * Intercepts uncaught errors, triggers emergency saving of any in-progress
 * recorder session, and displays a non-blocking toast notification.
 */

import { notifyToast } from '../components/ui';
import { emitDbRecoveryIfNeeded } from './dbRecovery';
import { t } from './i18n';
import { triggerEmergencySave } from '../services/recorderCrashGuard';
import { reportError, scrubError } from '../services/telemetry';

let lastToastKey = '';
let lastToastTime = 0;

function showDeduplicatedToast(title: string, message: string) {
  const now = Date.now();
  const key = `${title}|${message}`;
  if (key === lastToastKey && now - lastToastTime < 1000) {
    return;
  }
  lastToastKey = key;
  lastToastTime = now;

  notifyToast({
    tone: 'error',
    title,
    message
  });
}

let originalOnError: typeof window.onerror | null = null;
let unhandledRejectionListener: ((event: PromiseRejectionEvent) => void) | null = null;
let isInitialized = false;

export function setupGlobalErrorHandlers(): void {
  if (typeof window === 'undefined' || isInitialized) return;
  isInitialized = true;

  originalOnError = window.onerror;

  window.onerror = (message, source, lineno, colno, error) => {
    // 1. Immediately protect any active in-progress recording
    void triggerEmergencySave(error ?? message);
    emitDbRecoveryIfNeeded(error ?? message);

    // 2. Report error with scrubbing (if user opted in) and log scrubbed detail for diagnostics
    const scrubbed = scrubError(error ?? message);
    void reportError(error ?? message);
    console.warn('[diagnostics] scrubbed runtime error:', scrubbed.name, scrubbed.message);

    // 3. Per AGENTS.md Rule 12, show a plain-language i18n message with an actionable next step
    //    (never expose raw JS stack traces or TypeError strings inside user-facing toasts).
    showDeduplicatedToast(t('errors.unexpectedTitle'), t('errors.unexpectedViewMessage'));

    if (typeof originalOnError === 'function') {
      return originalOnError(message, source, lineno, colno, error);
    }
    // Return false so normal browser console error logging still occurs
    return false;
  };

  unhandledRejectionListener = (event: PromiseRejectionEvent) => {
    // 1. Immediately protect any active in-progress recording
    void triggerEmergencySave(event.reason);
    emitDbRecoveryIfNeeded(event.reason);

    // 2. Report error with scrubbing (if user opted in) and log scrubbed detail for diagnostics
    const scrubbed = scrubError(event.reason);
    void reportError(event.reason);
    console.warn('[diagnostics] scrubbed unhandled rejection:', scrubbed.name, scrubbed.message);

    // 3. Show a plain-language i18n message with an actionable next step
    showDeduplicatedToast(t('errors.unhandledPromiseTitle'), t('errors.unhandledPromiseMessage'));
  };

  window.addEventListener('unhandledrejection', unhandledRejectionListener);
}

export function teardownGlobalErrorHandlers(): void {
  if (typeof window === 'undefined' || !isInitialized) return;
  isInitialized = false;
  lastToastKey = '';
  lastToastTime = 0;

  window.onerror = originalOnError;
  originalOnError = null;

  if (unhandledRejectionListener) {
    window.removeEventListener('unhandledrejection', unhandledRejectionListener);
    unhandledRejectionListener = null;
  }
}

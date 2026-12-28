/* Shared checkout environment validation constants & guard.
 * Used by both runtime helpers (support.ts, upi.ts) and vite.config.ts
 * so production builds fail loudly if required checkout variables are missing
 * or still set to placeholders, while dev mode and tests continue working.
 */

import { BRAND } from './brand';

export const PLACEHOLDER_UPI_ADDRESSES = [
  'saboot@upi',
  `${BRAND.legacyDbName}@upi`,
  'placeholder@upi'
] as const;

export const PLACEHOLDER_PHONE_DIGITS = new Set([
  '919876543210',
  '9876543210',
  '910000000000',
  '0000000000',
  '1234567890'
]);

const UPI_VPA_PATTERN = /^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,}$/;

export function isPlaceholderUpiAddress(address?: string | null): boolean {
  if (!address || !address.trim()) return true;
  const normalized = address.trim().toLowerCase();
  return PLACEHOLDER_UPI_ADDRESSES.includes(
    normalized as (typeof PLACEHOLDER_UPI_ADDRESSES)[number]
  );
}

export function isValidProductionVpa(value?: string | null): boolean {
  const trimmed = (value ?? '').trim();
  if (!trimmed || isPlaceholderUpiAddress(trimmed)) return false;
  return UPI_VPA_PATTERN.test(trimmed);
}

export function isValidSupportWhatsApp(value?: string | null): boolean {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return false;
  const digits = trimmed.replace(/[^0-9]/g, '');
  if (!digits || digits.length < 10 || digits.length > 15) return false;
  return !PLACEHOLDER_PHONE_DIGITS.has(digits);
}

export interface MissingCheckoutEnvVar {
  name: 'VITE_SABOOT_VPA' | 'VITE_SUPPORT_WHATSAPP_NUMBER';
  reason: string;
}

export function getMissingCheckoutEnvVars(
  env: Record<string, string | undefined>
): MissingCheckoutEnvVar[] {
  const missing: MissingCheckoutEnvVar[] = [];

  const legacyVpaKey = `VITE_${BRAND.legacyDbName.toUpperCase()}_VPA`;
  const rawVpa =
    (env.VITE_SABOOT_VPA ?? '').trim() ||
    (env.VITE_PAYMENT_VPA ?? '').trim() ||
    (env[legacyVpaKey] ?? '').trim();
  if (!rawVpa) {
    missing.push({
      name: 'VITE_SABOOT_VPA',
      reason: 'is missing (set a real merchant UPI ID, e.g. merchant@okhdfcbank)'
    });
  } else if (isPlaceholderUpiAddress(rawVpa)) {
    missing.push({
      name: 'VITE_SABOOT_VPA',
      reason: 'is still set to a placeholder UPI address'
    });
  } else if (!UPI_VPA_PATTERN.test(rawVpa)) {
    missing.push({
      name: 'VITE_SABOOT_VPA',
      reason: 'is not a valid UPI ID format (expected handle@bank)'
    });
  }

  const rawWa =
    (env.VITE_SUPPORT_WHATSAPP_NUMBER ?? '').trim() ||
    (env.VITE_WHATSAPP_NUMBER ?? '').trim();
  if (!rawWa) {
    missing.push({
      name: 'VITE_SUPPORT_WHATSAPP_NUMBER',
      reason: 'is missing (set a real WhatsApp number with country code, e.g. 919900112233)'
    });
  } else if (!isValidSupportWhatsApp(rawWa)) {
    missing.push({
      name: 'VITE_SUPPORT_WHATSAPP_NUMBER',
      reason: 'is invalid or still set to a placeholder phone number'
    });
  }

  return missing;
}

export function assertProductionCheckoutEnv(
  env: Record<string, string | undefined>,
  context: { command?: string; mode?: string }
): void {
  if (context.command !== 'build' || context.mode !== 'production') {
    return;
  }
  const missing = getMissingCheckoutEnvVars(env);
  if (missing.length === 0) return;

  const details = missing.map((item) => `  - ${item.name}: ${item.reason}`).join('\n');
  throw new Error(
    `[SABOOT production build blocked] Required checkout configuration is missing or invalid:\n${details}\n\n` +
      'Set these real values in your hosting environment or .env.production before building.\n' +
      'Development (vite dev) and tests (vitest) are unaffected.'
  );
}

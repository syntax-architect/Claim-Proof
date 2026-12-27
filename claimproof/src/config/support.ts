import { BRAND } from './brand';
import type { BillingInterval } from '../types';

/**
 * SABOOT Support Configuration.
 * Single source of truth for seller support channels, operating hours, and contact links.
 * WhatsApp number is read strictly from environment configuration (never a placeholder).
 */

const PLACEHOLDER_PHONE_DIGITS = new Set([
  '919876543210',
  '9876543210',
  '910000000000',
  '0000000000',
  '1234567890'
]);

function readConfiguredWhatsAppNumber(customNumber?: string): string | null {
  const envNumber =
    (typeof import.meta !== 'undefined' &&
      (import.meta.env?.VITE_SUPPORT_WHATSAPP_NUMBER || import.meta.env?.VITE_WHATSAPP_NUMBER)) ||
    undefined;

  const raw = (customNumber ?? envNumber ?? '').trim();
  if (!raw) return null;

  const digits = raw.replace(/[^0-9]/g, '');
  if (!digits || digits.length < 10 || PLACEHOLDER_PHONE_DIGITS.has(digits)) {
    return null;
  }
  return raw;
}

export function getSupportWhatsAppNumber(customNumber?: string): string | null {
  return readConfiguredWhatsAppNumber(customNumber);
}

export function hasSupportWhatsApp(customNumber?: string): boolean {
  return Boolean(readConfiguredWhatsAppNumber(customNumber));
}

export function getSupportMailtoUrl(subject?: string): string {
  const finalSubject = subject ?? `${BRAND.name} Support Request`;
  return `mailto:${BRAND.supportEmail}?subject=${encodeURIComponent(finalSubject)}`;
}

export function getSupportContactUrl(customNumber?: string): string {
  const valid = readConfiguredWhatsAppNumber(customNumber);
  if (!valid) {
    return getSupportMailtoUrl();
  }
  const digits = valid.replace(/[^0-9]/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(`Hi ${BRAND.name} Support, I need assistance with my workstation:`)}`;
}

export const SUPPORT_CONFIG = {
  email: BRAND.supportEmail,
  url: getSupportMailtoUrl(),
  label: 'Contact Support',
  whatsappNumber: getSupportWhatsAppNumber(),
  whatsappUrl: getSupportContactUrl(),
  hours: BRAND.operatingHours,
  location: BRAND.operatingLocation,
  responseTime: 'Within 1 business day on Email (WhatsApp faster when enabled)'
} as const;

/**
 * Builds a direct WhatsApp click-to-chat link for purchasing a plan
 * when an online checkout payment link is not configured.
 * Falls back safely to mailto: supportEmail if no real WhatsApp number is configured.
 */
export function getWhatsAppBuyUrl(
  planName?: string,
  interval?: BillingInterval,
  customNumber?: string
): string {
  const valid = readConfiguredWhatsAppNumber(customNumber);
  const intervalLabel = interval === 'monthly' ? 'Monthly Pass' : 'Annual Pass';
  const planInfo = planName ? ` for the ${planName} (${intervalLabel})` : '';
  const text = `Hi ${BRAND.name} Support, I want to buy a license${planInfo}. Please share payment details.`;

  if (!valid) {
    return `mailto:${BRAND.supportEmail}?subject=${encodeURIComponent(`${BRAND.name} License Inquiry${planInfo}`)}&body=${encodeURIComponent(text)}`;
  }

  const digits = valid.replace(/[^0-9]/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

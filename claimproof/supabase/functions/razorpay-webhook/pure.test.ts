import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  b64url,
  timingSafeEqual,
  calculateLicenseExpiry,
  calculateSubscriptionExpiry,
  verifyRazorpaySignature,
  buildLicenseJwtParts,
  signEs256Jwt,
  buildAndSignLicenseJwt,
  processRazorpayWebhook,
  type WebhookDatabaseAdapter,
  LICENSE_DAYS,
  LICENSE_ISSUER,
  VALID_PLANS,
  MIN_MANUAL_SALES_FOR_SUBSCRIPTIONS,
  SUBSCRIPTION_GRACE_PERIOD_DAYS,
  RAZORPAY_DOC_CITATIONS,
  MAX_WEBHOOK_BODY_BYTES,
  CANONICAL_PLAN_PRICES_PAISE,
  validatePlanPayment,
  inferPlanFromAmount,
  sendLicenseEmailViaResend,
  buildLicenseEmailContent,
  canTransitionStatus
} from './pure.ts';
import { LICENSE_JWT_PUBLIC_JWK, LICENSE_JWT_KID } from '../../../src/lib/licenseKeys';

interface DevKeysFile {
  pub: JsonWebKey;
  priv: JsonWebKey;
}

const cwdKeysPath = resolve(process.cwd(), 'scripts/.license-dev-keys.json');
const devKeysPath = existsSync(cwdKeysPath)
  ? cwdKeysPath
  : resolve(__dirname, '../../../scripts/.license-dev-keys.json');
const devKeys: DevKeysFile | null = existsSync(devKeysPath)
  ? (JSON.parse(readFileSync(devKeysPath, 'utf8')) as DevKeysFile)
  : null;

function base64UrlToBytes(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

describe('Pure License & Webhook Utilities', () => {
  describe('calculateLicenseExpiry', () => {
    it('calculates license expiry using LICENSE_DAYS * 24 * 3600 * 1000 without multiplying by 1000 twice', () => {
      const fixedNow = 1700000000000; // Fixed timestamp
      const result = calculateLicenseExpiry(fixedNow, LICENSE_DAYS);

      const expectedDeltaMs = LICENSE_DAYS * 24 * 3600 * 1000;
      const expectedExpiryMs = fixedNow + expectedDeltaMs;

      // Ensure 365 days is ~31.5 million seconds (~1 year), NOT ~1000 years
      expect(expectedDeltaMs).toBe(31_536_000_000);
      expect(new Date(result.expiresAt).getTime()).toBe(expectedExpiryMs);
      expect(result.exp).toBe(Math.floor(expectedExpiryMs / 1000));
      expect(result.expiresAt).toBe(new Date(expectedExpiryMs).toISOString());

      // Explicitly check that it is NOT the old bug (3_600_000 * 1000 = multiplied by 1000 twice)
      const buggyDeltaMs = LICENSE_DAYS * 24 * 3_600_000 * 1000;
      expect(new Date(result.expiresAt).getTime() - fixedNow).not.toBe(buggyDeltaMs);
    });

    it('supports custom duration in days', () => {
      const fixedNow = 1700000000000;
      const result30Days = calculateLicenseExpiry(fixedNow, 30);
      const expectedDelta30 = 30 * 24 * 3600 * 1000;

      expect(new Date(result30Days.expiresAt).getTime() - fixedNow).toBe(expectedDelta30);
      expect(result30Days.exp).toBe(Math.floor((fixedNow + expectedDelta30) / 1000));
    });

    it('defaults to Date.now() when no timestamp is passed', () => {
      const before = Date.now();
      const result = calculateLicenseExpiry();
      const after = Date.now();

      const expectedDelta = LICENSE_DAYS * 24 * 3600 * 1000;
      const expiryMs = new Date(result.expiresAt).getTime();
      expect(expiryMs).toBeGreaterThanOrEqual(before + expectedDelta);
      expect(expiryMs).toBeLessThanOrEqual(after + expectedDelta);
    });
  });

  describe('timingSafeEqual', () => {
    it('returns true for identical strings', () => {
      expect(timingSafeEqual('abcdef123', 'abcdef123')).toBe(true);
      expect(timingSafeEqual('', '')).toBe(true);
    });

    it('returns false for strings of different lengths', () => {
      expect(timingSafeEqual('short', 'longer-string')).toBe(false);
      expect(timingSafeEqual('a', '')).toBe(false);
    });

    it('returns false for strings of the same length with different characters', () => {
      expect(timingSafeEqual('abcdef', 'abcdeg')).toBe(false);
      expect(timingSafeEqual('123456', '654321')).toBe(false);
    });
  });

  describe('verifyRazorpaySignature', () => {
    const secret = 'webhook_secret_key_xyz_789';
    const payload = JSON.stringify({
      event: 'payment.captured',
      payload: { payment: { entity: { id: 'pay_999', amount: 49900 } } }
    });

    async function computeValidSignature(body: string, sec: string): Promise<string> {
      const key = await crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(sec),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
      );
      const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body));
      return Array.from(new Uint8Array(mac))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }

    it('verifies a valid HMAC-SHA256 signature correctly', async () => {
      const validSig = await computeValidSignature(payload, secret);
      const isValid = await verifyRazorpaySignature(payload, validSig, secret);
      expect(isValid).toBe(true);
    });

    it('rejects an invalid signature', async () => {
      const validSig = await computeValidSignature(payload, secret);
      const corruptedSig = validSig.slice(0, -2) + '00';
      const isValid = await verifyRazorpaySignature(payload, corruptedSig, secret);
      expect(isValid).toBe(false);
    });

    it('rejects if the payload body is tampered with', async () => {
      const validSig = await computeValidSignature(payload, secret);
      const tamperedBody = payload + ' ';
      const isValid = await verifyRazorpaySignature(tamperedBody, validSig, secret);
      expect(isValid).toBe(false);
    });

    it('rejects if verified against the wrong secret', async () => {
      const validSig = await computeValidSignature(payload, secret);
      const isValid = await verifyRazorpaySignature(payload, validSig, 'wrong_secret');
      expect(isValid).toBe(false);
    });

    it('rejects empty or missing parameters', async () => {
      expect(await verifyRazorpaySignature(payload, '', secret)).toBe(false);
      expect(await verifyRazorpaySignature(payload, 'sig', '')).toBe(false);
    });
  });

  describe('b64url', () => {
    it('produces URL-safe base64 without padding characters', () => {
      // Bytes that produce + and / in standard base64: [251, 239] -> ++8=
      const bytes = new Uint8Array([251, 239]);
      const encoded = b64url(bytes);
      expect(encoded).not.toContain('+');
      expect(encoded).not.toContain('/');
      expect(encoded).not.toContain('=');
    });

    it('correctly encodes and decodes ASCII strings', () => {
      const input = 'Hello World from SABOOT!';
      const encoded = b64url(new TextEncoder().encode(input));
      const decodedBytes = base64UrlToBytes(encoded);
      const decoded = new TextDecoder().decode(decodedBytes);
      expect(decoded).toBe(input);
    });
  });

  describe('buildLicenseJwtParts and signEs256Jwt', () => {
    const payloadParams = {
      licenseId: 'lic_abc_123',
      plan: 'claimradar',
      seats: 2,
      fingerprint: 'sha256_mock_device_fp',
      licenseeName: 'Sharma Electronics',
      iat: 1700000000,
      exp: 1731536000,
      jti: 'jti_unique_token_id',
      iss: LICENSE_ISSUER
    };

    it('builds JWT parts with correct structure, header, and payload', () => {
      const parts = buildLicenseJwtParts(payloadParams, { kid: 'cp-dev-1' });

      expect(parts.headerB64).toBeDefined();
      expect(parts.payloadB64).toBeDefined();
      expect(parts.signingInput).toBe(`${parts.headerB64}.${parts.payloadB64}`);

      const header = JSON.parse(new TextDecoder().decode(base64UrlToBytes(parts.headerB64)));
      expect(header).toEqual({
        alg: 'ES256',
        typ: 'JWT',
        kid: 'cp-dev-1'
      });

      const payload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(parts.payloadB64)));
      expect(payload).toEqual({
        iss: LICENSE_ISSUER,
        sub: 'lic_abc_123',
        cid: 'lic_abc_123',
        plan: 'claimradar',
        seats: 2,
        fp: 'sha256_mock_device_fp',
        iat: 1700000000,
        exp: 1731536000,
        jti: 'jti_unique_token_id',
        name: 'Sharma Electronics'
      });
    });

    it.skipIf(!devKeys)('signs and generates offline-verifiable ES256 token matching public key', async () => {
      const privateJwk = devKeys!.priv;
      const token = await buildAndSignLicenseJwt(payloadParams, privateJwk, { kid: LICENSE_JWT_KID });

      const parts = token.split('.');
      expect(parts.length).toBe(3);
      const [h, p, s] = parts;

      // Cryptographically verify with public key from src/lib/licenseKeys
      const verifyKey = await crypto.subtle.importKey(
        'jwk',
        LICENSE_JWT_PUBLIC_JWK,
        { name: 'ECDSA', namedCurve: 'P-256' },
        false,
        ['verify']
      );

      const isValid = await crypto.subtle.verify(
        { name: 'ECDSA', hash: 'SHA-256' },
        verifyKey,
        base64UrlToBytes(s),
        new TextEncoder().encode(`${h}.${p}`)
      );

      expect(isValid).toBe(true);
    });

    it.skipIf(!devKeys)('rejects verification if token payload has been tampered with', async () => {
      const privateJwk = devKeys!.priv;
      const token = await buildAndSignLicenseJwt(payloadParams, privateJwk, { kid: LICENSE_JWT_KID });

      const [h, p, s] = token.split('.');
      const tamperedPayload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(p)));
      tamperedPayload.plan = 'warehouse'; // unauthorized plan tampering
      const tamperedPB64 = b64url(new TextEncoder().encode(JSON.stringify(tamperedPayload)));

      const verifyKey = await crypto.subtle.importKey(
        'jwk',
        LICENSE_JWT_PUBLIC_JWK,
        { name: 'ECDSA', namedCurve: 'P-256' },
        false,
        ['verify']
      );

      const isValid = await crypto.subtle.verify(
        { name: 'ECDSA', hash: 'SHA-256' },
        verifyKey,
        base64UrlToBytes(s),
        new TextEncoder().encode(`${h}.${tamperedPB64}`)
      );

      expect(isValid).toBe(false);
    });
  });

  describe('Constants and Plan Validation', () => {
    it('defines valid plans', () => {
      expect(VALID_PLANS.has('starter')).toBe(true);
      expect(VALID_PLANS.has('claimradar')).toBe(true);
      expect(VALID_PLANS.has('warehouse')).toBe(true);
      expect(VALID_PLANS.has('enterprise')).toBe(false);
    });

    it('has standard 365 days license period and issuer domain', () => {
      expect(LICENSE_DAYS).toBe(365);
      expect(LICENSE_ISSUER).toBe('https://saboot.in');
    });
  });

  describe('calculateSubscriptionExpiry (Paid period + 3-day grace)', () => {
    it('adds exactly 3 days (259,200 seconds) grace period to current_end', () => {
      const currentEndSec = 1772592000; // e.g. 1 month period
      const result = calculateSubscriptionExpiry(currentEndSec, SUBSCRIPTION_GRACE_PERIOD_DAYS);

      const expectedGraceSec = 3 * 24 * 3600;
      expect(result.paidPeriodEndSec).toBe(currentEndSec);
      expect(result.expiresAtSec).toBe(currentEndSec + expectedGraceSec);
      expect(result.graceDays).toBe(3);
      expect(new Date(result.expiresAtIso).getTime()).toBe((currentEndSec + expectedGraceSec) * 1000);
      expect(new Date(result.renewsAtIso).getTime()).toBe(currentEndSec * 1000);
    });

    it('cites official Razorpay documentation pages', () => {
      expect(RAZORPAY_DOC_CITATIONS.subscriptions).toBe(
        'https://razorpay.com/docs/api/payments/subscriptions/webhooks/'
      );
      expect(RAZORPAY_DOC_CITATIONS.subscriptionPayloads).toBe(
        'https://razorpay.com/docs/webhooks/payloads/subscriptions/'
      );
      expect(RAZORPAY_DOC_CITATIONS.paymentsPayloads).toBe(
        'https://razorpay.com/docs/webhooks/payloads/payments/'
      );
      expect(RAZORPAY_DOC_CITATIONS.refundsPayloads).toBe(
        'https://razorpay.com/docs/webhooks/payloads/refunds/'
      );
    });
  });

  describe.skipIf(!devKeys)('processRazorpayWebhook with Recorded Sample Payloads', () => {
    const secret = 'webhook_secret_sub_test';
    const privateJwk = devKeys?.priv as JsonWebKey;

    async function computeSig(body: string): Promise<string> {
      const key = await crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(secret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
      );
      const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body));
      return Array.from(new Uint8Array(mac))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }

    interface MockLicenseRecord {
      id: string;
      plan: string;
      billing_cycle?: 'monthly' | 'annual';
      seats: number;
      status: string;
      subscription_id?: string;
      razorpay_payment_id?: string;
      expires_at: string;
      renews_at?: string;
      fingerprint_sha?: string;
      revoked_at?: string;
      revocation_reason?: string;
      token?: string;
    }

    function createMockDb(initialManualSales = 20) {
      const events = new Set<string>();
      const licenses = new Map<string, MockLicenseRecord>();
      const payments = new Map<string, Record<string, unknown>>();
      let manualSales = initialManualSales;

      const adapter: WebhookDatabaseAdapter = {
        async isEventProcessed(eventId: string) {
          return events.has(eventId);
        },
        async recordEvent(eventId: string) {
          events.add(eventId);
        },
        async getManualSalesCount() {
          return manualSales;
        },
        async upsertLicense(lic) {
          const id = lic.id || lic.subscription_id || `lic_${Date.now()}`;
          const rec: MockLicenseRecord = {
            id,
            plan: lic.plan,
            billing_cycle: lic.billing_cycle,
            seats: lic.seats,
            status: lic.status,
            subscription_id: lic.subscription_id,
            razorpay_payment_id: lic.razorpay_payment_id,
            expires_at: lic.expires_at,
            renews_at: lic.renews_at,
            fingerprint_sha: lic.fingerprint_sha,
            token: lic.token
          };
          licenses.set(id, rec);
          return { id };
        },
        async getLicenseBySubscriptionId(subId: string) {
          for (const lic of licenses.values()) {
            if (lic.subscription_id === subId) return lic;
          }
          return null;
        },
        async getLicenseByPaymentId(paymentId: string) {
          for (const lic of licenses.values()) {
            if (lic.razorpay_payment_id === paymentId) return lic;
          }
          return null;
        },
        async updateLicense(id: string, updates: Record<string, unknown>) {
          const existing = licenses.get(id);
          if (existing) {
            licenses.set(id, { ...existing, ...updates });
          }
        },
        async revokeLicenseByPaymentId(paymentId: string, reason?: string) {
          for (const [id, lic] of licenses.entries()) {
            if (lic.razorpay_payment_id === paymentId) {
              licenses.set(id, {
                ...lic,
                status: 'revoked',
                revoked_at: new Date().toISOString(),
                revocation_reason: reason
              });
            }
          }
        },
        async recordPayment(pmt) {
          payments.set(pmt.razorpay_payment_id, pmt);
        }
      };

      return {
        adapter,
        licenses,
        payments,
        events,
        setManualSales: (count: number) => {
          manualSales = count;
        }
      };
    }

    /* Recorded sample payload: subscription.activated (Official Razorpay Doc Schema) */
    const sampleSubActivated = JSON.stringify({
      entity: 'event',
      account_id: 'acc_1Aa00000000001',
      event: 'subscription.activated',
      contains: ['subscription'],
      payload: {
        subscription: {
          entity: {
            id: 'sub_test_activated_101',
            entity: 'subscription',
            plan_id: 'plan_claimradar_monthly',
            status: 'active',
            current_start: 1770000000,
            current_end: 1772592000,
            ended_at: null,
            quantity: 1,
            charge_at: 1772592000,
            start_at: 1770000000,
            customer_id: 'cust_retail_789',
            notes: {
              plan: 'claimradar',
              fingerprint: 'fp_pc1_test',
              customerId: 'cust_retail_789'
            },
            created_at: 1770000000
          }
        }
      },
      created_at: 1770000005
    });

    /* Recorded sample payload: subscription.charged (Official Razorpay Doc Schema) */
    const sampleSubCharged = JSON.stringify({
      entity: 'event',
      account_id: 'acc_1Aa00000000001',
      event: 'subscription.charged',
      contains: ['subscription', 'payment'],
      payload: {
        subscription: {
          entity: {
            id: 'sub_test_activated_101',
            entity: 'subscription',
            plan_id: 'plan_claimradar_monthly',
            status: 'active',
            current_start: 1772592000,
            current_end: 1775184000,
            customer_id: 'cust_retail_789',
            notes: {
              plan: 'claimradar',
              fingerprint: 'fp_pc1_test'
            }
          }
        },
        payment: {
          entity: {
            id: 'pay_sub_charged_999',
            entity: 'payment',
            amount: 59900,
            currency: 'INR',
            status: 'captured',
            order_id: 'order_sub_charge_101',
            invoice_id: 'inv_sub_charge_101',
            method: 'upi',
            notes: {
              subscription_id: 'sub_test_activated_101',
              plan: 'claimradar'
            }
          }
        }
      },
      created_at: 1772592010
    });

    /* Recorded sample payload: subscription.halted (Official Razorpay Doc Schema) */
    const sampleSubHalted = JSON.stringify({
      entity: 'event',
      account_id: 'acc_1Aa00000000001',
      event: 'subscription.halted',
      contains: ['subscription'],
      payload: {
        subscription: {
          entity: {
            id: 'sub_test_activated_101',
            entity: 'subscription',
            status: 'halted',
            plan_id: 'plan_claimradar_monthly'
          }
        }
      },
      created_at: 1772600000
    });

    /* Recorded sample payload: subscription.cancelled (Official Razorpay Doc Schema) */
    const sampleSubCancelled = JSON.stringify({
      entity: 'event',
      account_id: 'acc_1Aa00000000001',
      event: 'subscription.cancelled',
      contains: ['subscription'],
      payload: {
        subscription: {
          entity: {
            id: 'sub_test_activated_101',
            entity: 'subscription',
            status: 'cancelled',
            ended_at: 1772650000
          }
        }
      },
      created_at: 1772650005
    });

    /* Recorded sample payload: payment.failed (Official Razorpay Doc Schema) */
    const samplePaymentFailed = JSON.stringify({
      entity: 'event',
      account_id: 'acc_1Aa00000000001',
      event: 'payment.failed',
      contains: ['payment'],
      payload: {
        payment: {
          entity: {
            id: 'pay_failed_404',
            entity: 'payment',
            amount: 59900,
            currency: 'INR',
            status: 'failed',
            error_code: 'BAD_REQUEST_ERROR',
            error_description: 'Payment was declined by the bank',
            error_reason: 'insufficient_funds',
            notes: {
              subscription_id: 'sub_test_activated_101',
              plan: 'claimradar'
            }
          }
        }
      },
      created_at: 1772592020
    });

    /* Recorded sample payload: refund.processed (Official Razorpay Doc Schema) */
    const sampleRefundProcessed = JSON.stringify({
      entity: 'event',
      account_id: 'acc_1Aa00000000001',
      event: 'refund.processed',
      contains: ['refund', 'payment'],
      payload: {
        refund: {
          entity: {
            id: 'rfnd_refund_777',
            entity: 'refund',
            amount: 59900,
            currency: 'INR',
            payment_id: 'pay_sub_charged_999',
            status: 'processed',
            created_at: 1772700000
          }
        },
        payment: {
          entity: {
            id: 'pay_sub_charged_999',
            entity: 'payment',
            amount: 59900,
            currency: 'INR',
            status: 'captured',
            amount_refunded: 59900,
            refund_status: 'full'
          }
        }
      },
      created_at: 1772700005
    });

    it('enforces the milestone gate: rejects subscriptions before 20 manual sales', async () => {
      const mock = createMockDb(19); // 19 sales -> below threshold
      const sig = await computeSig(sampleSubActivated);

      const res = await processRazorpayWebhook(sampleSubActivated, sig, secret, mock.adapter, {
        signingKey: privateJwk,
        eventIdHeader: 'evt_gate_001'
      });

      expect(res.ok).toBe(false);
      expect(res.status).toBe(403);
      expect(res.milestoneBlocked).toBe(true);
      expect(res.error).toContain('at least 20 manual sales');
      expect(mock.licenses.size).toBe(0);
    });

    it('allows subscription activation when at least 20 manual sales milestone is met', async () => {
      const mock = createMockDb(MIN_MANUAL_SALES_FOR_SUBSCRIPTIONS);
      const sig = await computeSig(sampleSubActivated);

      const res = await processRazorpayWebhook(sampleSubActivated, sig, secret, mock.adapter, {
        signingKey: privateJwk,
        eventIdHeader: 'evt_act_001'
      });

      expect(res.ok).toBe(true);
      expect(res.status).toBe(200);
      expect(res.event).toBe('subscription.activated');
      expect(res.licenseStatus).toBe('active');
      expect(res.token).toBeDefined();

      const lic = await mock.adapter.getLicenseBySubscriptionId('sub_test_activated_101');
      expect(lic).toBeDefined();
      expect(lic?.status).toBe('active');
      expect(lic?.plan).toBe('claimradar');

      // Expiry includes paid period (1772592000) + 3 days grace (259200s) = 1772851200
      const expectedExpiryMs = (1772592000 + 3 * 24 * 3600) * 1000;
      expect(new Date(lic!.expires_at).getTime()).toBe(expectedExpiryMs);
      expect(new Date(lic!.renews_at!).getTime()).toBe(1772592000 * 1000);
    });

    it('handles subscription.charged: extends paid period + 3-day grace and records payment', async () => {
      const mock = createMockDb(25);
      const sig = await computeSig(sampleSubCharged);

      const res = await processRazorpayWebhook(sampleSubCharged, sig, secret, mock.adapter, {
        signingKey: privateJwk,
        eventIdHeader: 'evt_charged_001'
      });

      expect(res.ok).toBe(true);
      expect(res.status).toBe(200);
      expect(res.event).toBe('subscription.charged');

      const lic = await mock.adapter.getLicenseBySubscriptionId('sub_test_activated_101');
      expect(lic).toBeDefined();
      expect(lic?.status).toBe('active');
      expect(lic?.razorpay_payment_id).toBe('pay_sub_charged_999');

      // Extended cycle end: 1775184000 + 3 days grace
      const expectedExtendedMs = (1775184000 + 3 * 24 * 3600) * 1000;
      expect(new Date(lic!.expires_at).getTime()).toBe(expectedExtendedMs);
      expect(new Date(lic!.renews_at!).getTime()).toBe(1775184000 * 1000);

      // Payment record
      const pmt = mock.payments.get('pay_sub_charged_999');
      expect(pmt).toBeDefined();
      expect(pmt?.status).toBe('captured');
    });

    it('handles subscription.halted: sets license status to halted for retry prompt', async () => {
      const mock = createMockDb(25);
      // Pre-seed active license
      await mock.adapter.upsertLicense({
        subscription_id: 'sub_test_activated_101',
        plan: 'claimradar',
        seats: 1,
        status: 'active',
        expires_at: new Date(Date.now() + 86400000).toISOString()
      });

      const sig = await computeSig(sampleSubHalted);
      const res = await processRazorpayWebhook(sampleSubHalted, sig, secret, mock.adapter, {
        eventIdHeader: 'evt_halt_001'
      });

      expect(res.ok).toBe(true);
      expect(res.licenseStatus).toBe('halted');

      const lic = await mock.adapter.getLicenseBySubscriptionId('sub_test_activated_101');
      expect(lic?.status).toBe('halted');
    });

    it('handles subscription.cancelled: marks license cancelled', async () => {
      const mock = createMockDb(25);
      await mock.adapter.upsertLicense({
        subscription_id: 'sub_test_activated_101',
        plan: 'claimradar',
        seats: 1,
        status: 'active',
        expires_at: new Date(Date.now() + 86400000).toISOString()
      });

      const sig = await computeSig(sampleSubCancelled);
      const res = await processRazorpayWebhook(sampleSubCancelled, sig, secret, mock.adapter, {
        eventIdHeader: 'evt_cancel_001'
      });

      expect(res.ok).toBe(true);
      expect(res.licenseStatus).toBe('cancelled');

      const lic = await mock.adapter.getLicenseBySubscriptionId('sub_test_activated_101');
      expect(lic?.status).toBe('cancelled');
    });

    it('handles payment.failed: records error and flags license as payment_failed', async () => {
      const mock = createMockDb(25);
      await mock.adapter.upsertLicense({
        subscription_id: 'sub_test_activated_101',
        plan: 'claimradar',
        seats: 1,
        status: 'active',
        expires_at: new Date(Date.now() + 86400000).toISOString()
      });

      const sig = await computeSig(samplePaymentFailed);
      const res = await processRazorpayWebhook(samplePaymentFailed, sig, secret, mock.adapter, {
        eventIdHeader: 'evt_fail_001'
      });

      expect(res.ok).toBe(true);
      expect(res.licenseStatus).toBe('payment_failed');

      const lic = await mock.adapter.getLicenseBySubscriptionId('sub_test_activated_101');
      expect(lic?.status).toBe('payment_failed');

      const pmt = mock.payments.get('pay_failed_404');
      expect(pmt?.status).toBe('failed');
      expect(pmt?.error_code).toBe('BAD_REQUEST_ERROR');
    });

    it('handles refund.processed: revokes license row', async () => {
      const mock = createMockDb(25);
      // Pre-seed active license linked to payment pay_sub_charged_999
      await mock.adapter.upsertLicense({
        id: 'lic_refund_target',
        plan: 'claimradar',
        seats: 1,
        status: 'active',
        razorpay_payment_id: 'pay_sub_charged_999',
        expires_at: new Date(Date.now() + 86400000).toISOString()
      });

      const sig = await computeSig(sampleRefundProcessed);
      const res = await processRazorpayWebhook(sampleRefundProcessed, sig, secret, mock.adapter, {
        eventIdHeader: 'evt_rfnd_001'
      });

      expect(res.ok).toBe(true);
      expect(res.revoked).toBe(true);

      const lic = await mock.adapter.getLicenseByPaymentId('pay_sub_charged_999');
      expect(lic?.status).toBe('revoked');
    });

    it('enforces idempotency: ignores duplicate event deliveries without mutating state', async () => {
      const mock = createMockDb(25);
      const sig = await computeSig(sampleSubActivated);
      const eventId = 'evt_idempotent_unique_999';

      // First delivery
      const res1 = await processRazorpayWebhook(sampleSubActivated, sig, secret, mock.adapter, {
        signingKey: privateJwk,
        eventIdHeader: eventId
      });
      expect(res1.ok).toBe(true);
      expect(res1.deduped).toBeUndefined();

      // Duplicate delivery (e.g. Razorpay network retry)
      const res2 = await processRazorpayWebhook(sampleSubActivated, sig, secret, mock.adapter, {
        signingKey: privateJwk,
        eventIdHeader: eventId
      });
      expect(res2.ok).toBe(true);
      expect(res2.status).toBe(200);
      expect(res2.deduped).toBe(true);
    });
  });

  describe('Financial Hardening (price/currency, payload cap, precedence & revocations)', () => {
    const secret = 'webhook_secret_hardening_test';

    async function computeSig(body: string): Promise<string> {
      const key = await crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(secret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
      );
      const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body));
      return Array.from(new Uint8Array(mac))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }

    function createHardenedMockDb() {
      const events = new Map<string, { eventType: string; alertReason?: string }>();
      const licenses = new Map<
        string,
        {
          id: string;
          plan: string;
          seats: number;
          status: string;
          razorpay_payment_id?: string;
          jti?: string;
          last_event_at?: number | null;
        }
      >();
      const revocations = new Map<string, { jti: string; reason: string; source_event: string }>();
      const audits: Array<{ action: string; event_type: string; new_status?: string; jti?: string }> = [];

      const adapter: WebhookDatabaseAdapter = {
        async isEventProcessed(id) {
          return events.has(id);
        },
        async recordEvent(id, eventType) {
          events.set(id, { eventType });
        },
        async flagEventAlert(id, alertReason) {
          const existing = events.get(id);
          if (existing) existing.alertReason = alertReason;
        },
        async upsertLicense(lic) {
          const id = lic.id || `lic_${lic.razorpay_payment_id || Date.now()}`;
          licenses.set(id, {
            id,
            plan: lic.plan,
            seats: lic.seats,
            status: lic.status,
            razorpay_payment_id: lic.razorpay_payment_id,
            jti: lic.jti,
            last_event_at: lic.last_event_at
          });
          return { id, jti: lic.jti, status: lic.status };
        },
        async getLicenseBySubscriptionId() {
          return null;
        },
        async getLicenseByPaymentId(paymentId) {
          for (const lic of licenses.values()) {
            if (lic.razorpay_payment_id === paymentId) return lic;
          }
          return null;
        },
        async updateLicense(id, updates) {
          const existing = licenses.get(id);
          if (existing) {
            licenses.set(id, { ...existing, ...(updates as Partial<typeof existing>) });
          }
        },
        async revokeLicenseByPaymentId(paymentId) {
          for (const [id, lic] of licenses.entries()) {
            if (lic.razorpay_payment_id === paymentId) {
              licenses.set(id, { ...lic, status: 'revoked' });
            }
          }
        },
        async recordRevocation(entry) {
          revocations.set(entry.jti, entry);
        },
        async recordAudit(entry) {
          audits.push({
            action: entry.action,
            event_type: entry.event_type,
            new_status: entry.new_status,
            jti: entry.jti
          });
        },
        async recordPayment() {
          /* noop */
        }
      };

      return { adapter, events, licenses, revocations, audits };
    }

    it('rejects oversized webhook payloads (>256 KB) with HTTP 413 before parsing', async () => {
      const mock = createHardenedMockDb();
      const oversized = 'x'.repeat(MAX_WEBHOOK_BODY_BYTES + 10);
      const res = await processRazorpayWebhook(oversized, 'sig', secret, mock.adapter);
      expect(res.ok).toBe(false);
      expect(res.status).toBe(413);
      expect(mock.events.size).toBe(0);
    });

    it('validates canonical integer-paise prices and INR currency strictly', () => {
      expect(validatePlanPayment('starter', CANONICAL_PLAN_PRICES_PAISE.starter.monthly, 'INR').ok).toBe(true);
      expect(validatePlanPayment('claimradar', CANONICAL_PLAN_PRICES_PAISE.claimradar.annual, 'INR').ok).toBe(true);
      expect(validatePlanPayment('claimradar', 100, 'INR').ok).toBe(false); // underpaid
      expect(validatePlanPayment('claimradar', 449900, 'USD').ok).toBe(false); // wrong currency
      expect(validatePlanPayment('claimradar', 4499.5, 'INR').ok).toBe(false); // non-integer paise
    });

    it('rejects underpaid payment.captured and logs an alert in cp_webhook_events', async () => {
      const mock = createHardenedMockDb();
      const body = JSON.stringify({
        event: 'payment.captured',
        created_at: 1775000000,
        payload: {
          payment: {
            entity: {
              id: 'pay_underpaid_1',
              amount: 100, // ₹1 instead of ₹599/₹4,499
              currency: 'INR',
              status: 'captured',
              notes: { plan: 'claimradar', fingerprint: 'fp_test_1234' }
            }
          }
        }
      });
      const sig = await computeSig(body);
      const res = await processRazorpayWebhook(body, sig, secret, mock.adapter, {
        eventIdHeader: 'evt_underpaid_1'
      });

      expect(res.ok).toBe(false);
      expect(res.status).toBe(422);
      expect(mock.licenses.size).toBe(0);
      expect(mock.events.get('evt_underpaid_1')?.alertReason).toContain('Amount mismatch');
      expect(mock.audits.some((a) => a.action === 'security_alert')).toBe(true);
    });

    it('rejects non-INR currency payment.captured and logs an alert', async () => {
      const mock = createHardenedMockDb();
      const body = JSON.stringify({
        event: 'payment.captured',
        created_at: 1775000010,
        payload: {
          payment: {
            entity: {
              id: 'pay_usd_1',
              amount: 449900,
              currency: 'USD',
              status: 'captured',
              notes: { plan: 'claimradar', fingerprint: 'fp_test_5678' }
            }
          }
        }
      });
      const sig = await computeSig(body);
      const res = await processRazorpayWebhook(body, sig, secret, mock.adapter, {
        eventIdHeader: 'evt_usd_1'
      });

      expect(res.ok).toBe(false);
      expect(res.status).toBe(422);
      expect(mock.licenses.size).toBe(0);
      expect(mock.events.get('evt_usd_1')?.alertReason).toContain('Unsupported payment currency');
    });

    it('enforces state precedence: late payment.captured NEVER reactivates a refunded/revoked license', async () => {
      expect(canTransitionStatus('revoked', 'active', 200, 300)).toBe(false);
      expect(canTransitionStatus('refunded', 'active', 200, 300)).toBe(false);
      expect(canTransitionStatus('active', 'revoked', 200, 199)).toBe(true);

      const mock = createHardenedMockDb();
      await mock.adapter.upsertLicense({
        id: 'lic_ooo_1',
        plan: 'claimradar',
        seats: 1,
        status: 'revoked',
        razorpay_payment_id: 'pay_ooo_1',
        jti: 'jti_ooo_1',
        expires_at: new Date().toISOString(),
        last_event_at: 1775000500
      });

      const lateCapture = JSON.stringify({
        event: 'payment.captured',
        created_at: 1775000900, // even a newer retry timestamp must NOT revive revoked
        payload: {
          payment: {
            entity: {
              id: 'pay_ooo_1',
              amount: 449900,
              currency: 'INR',
              status: 'captured',
              notes: { plan: 'claimradar', fingerprint: 'fp_test_ooo' }
            }
          }
        }
      });
      const sig = await computeSig(lateCapture);
      const res = await processRazorpayWebhook(lateCapture, sig, secret, mock.adapter, {
        eventIdHeader: 'evt_late_capture_1'
      });

      expect(res.ok).toBe(true);
      expect(res.status).toBe(200);
      expect(res.ignoredOutOfOrder).toBe(true);
      expect(mock.licenses.get('lic_ooo_1')?.status).toBe('revoked');
      expect(mock.audits.some((a) => a.action === 'out_of_order_ignored')).toBe(true);
    });

    it('handles all 4 official Razorpay dispute webhook transitions deterministically', async () => {
      const mock = createHardenedMockDb();
      await mock.adapter.upsertLicense({
        id: 'lic_disp_1',
        plan: 'claimradar',
        seats: 1,
        status: 'active',
        razorpay_payment_id: 'pay_disp_1',
        jti: 'jti_disp_1',
        expires_at: new Date(Date.now() + 86400000).toISOString(),
        last_event_at: 1775000000
      });

      // 1. payment.dispute.created: flags abuse_flagged = true & logs high-priority alert WITHOUT revoking
      const createdBody = JSON.stringify({
        event: 'payment.dispute.created',
        created_at: 1775000500,
        payload: {
          dispute: { entity: { id: 'disp_001', payment_id: 'pay_disp_1' } }
        }
      });
      const createdRes = await processRazorpayWebhook(
        createdBody,
        await computeSig(createdBody),
        secret,
        mock.adapter,
        { eventIdHeader: 'evt_dispute_created_1' }
      );
      expect(createdRes.ok).toBe(true);
      expect(createdRes.revoked).toBe(false);
      expect(createdRes.disputeStatus).toBe('created');
      expect(createdRes.abuseFlagged).toBe(true);
      const afterCreated = mock.licenses.get('lic_disp_1') as Record<string, unknown>;
      expect(afterCreated.status).toBe('active');
      expect(afterCreated.abuse_flagged).toBe(true);
      expect(afterCreated.abuse_reason).toBe('Payment dispute opened');
      expect(mock.revocations.size).toBe(0);
      expect(mock.events.get('evt_dispute_created_1')?.alertReason).toBe('Payment dispute opened');
      expect(mock.audits.some((a) => a.action === 'security_alert')).toBe(true);

      // 2. payment.dispute.won: clears dispute flag & keeps license active (NEVER revokes)
      const wonBody = JSON.stringify({
        event: 'payment.dispute.won',
        created_at: 1775000700,
        payload: {
          dispute: { entity: { id: 'disp_001', payment_id: 'pay_disp_1' } }
        }
      });
      const wonRes = await processRazorpayWebhook(
        wonBody,
        await computeSig(wonBody),
        secret,
        mock.adapter,
        { eventIdHeader: 'evt_dispute_won_1' }
      );
      expect(wonRes.ok).toBe(true);
      expect(wonRes.revoked).toBe(false);
      expect(wonRes.disputeStatus).toBe('won');
      expect(wonRes.abuseFlagged).toBe(false);
      const afterWon = mock.licenses.get('lic_disp_1') as Record<string, unknown>;
      expect(afterWon.status).toBe('active');
      expect(afterWon.abuse_flagged).toBe(false);
      expect(afterWon.abuse_reason).toBeNull();
      expect(mock.revocations.size).toBe(0);
      expect(mock.audits.some((a) => a.action === 'dispute_won_cleared')).toBe(true);

      // 3. payment.dispute.lost: immediately revokes license & records jti in cp_revocations
      const lostBody = JSON.stringify({
        event: 'payment.dispute.lost',
        created_at: 1775001000,
        payload: {
          dispute: { entity: { id: 'disp_002', payment_id: 'pay_disp_1' } }
        }
      });
      const lostRes = await processRazorpayWebhook(
        lostBody,
        await computeSig(lostBody),
        secret,
        mock.adapter,
        { eventIdHeader: 'evt_dispute_lost_1' }
      );
      expect(lostRes.ok).toBe(true);
      expect(lostRes.revoked).toBe(true);
      expect(lostRes.disputeStatus).toBe('lost');
      expect(mock.licenses.get('lic_disp_1')?.status).toBe('revoked');
      expect(mock.revocations.get('jti_disp_1')?.source_event).toBe('payment.dispute.lost');
      expect(mock.audits.some((a) => a.action === 'license_revoked' && a.jti === 'jti_disp_1')).toBe(true);

      // 4. payment.dispute.closed: logs audit entry without altering revoked status
      const closedBody = JSON.stringify({
        event: 'payment.dispute.closed',
        created_at: 1775001200,
        payload: {
          dispute: { entity: { id: 'disp_002', payment_id: 'pay_disp_1' } }
        }
      });
      const closedRes = await processRazorpayWebhook(
        closedBody,
        await computeSig(closedBody),
        secret,
        mock.adapter,
        { eventIdHeader: 'evt_dispute_closed_1' }
      );
      expect(closedRes.ok).toBe(true);
      expect(closedRes.disputeStatus).toBe('closed');
      expect(mock.licenses.get('lic_disp_1')?.status).toBe('revoked');
      expect(mock.audits.some((a) => a.action === 'dispute_closed' && a.jti === 'jti_disp_1')).toBe(true);

      // Guard: late payment.dispute.won must NEVER revive an already-revoked license
      const lateWonBody = JSON.stringify({
        event: 'payment.dispute.won',
        created_at: 1775001500,
        payload: {
          dispute: { entity: { id: 'disp_002', payment_id: 'pay_disp_1' } }
        }
      });
      const lateWonRes = await processRazorpayWebhook(
        lateWonBody,
        await computeSig(lateWonBody),
        secret,
        mock.adapter,
        { eventIdHeader: 'evt_dispute_won_late' }
      );
      expect(lateWonRes.ok).toBe(true);
      expect(mock.licenses.get('lic_disp_1')?.status).toBe('revoked');
    });

    it('rejects duplicate UTR reference and duplicate active razorpay_payment_id with HTTP 409', async () => {
      const usedUtrs = new Set<string>(['UTR9988776655']);
      const mock = createHardenedMockDb();
      const adapterWithUtr: WebhookDatabaseAdapter = {
        ...mock.adapter,
        async isUtrProcessed(utr: string) {
          return usedUtrs.has(utr);
        }
      };

      const dupUtrBody = JSON.stringify({
        event: 'payment.captured',
        created_at: 1775002000,
        payload: {
          payment: {
            entity: {
              id: 'pay_utr_replay_2',
              amount: 449900,
              currency: 'INR',
              status: 'captured',
              acquirer_data: { rrn: 'utr9988776655' },
              notes: { plan: 'claimradar', fingerprint: 'fp_scammer_1' }
            }
          }
        }
      });
      const utrRes = await processRazorpayWebhook(
        dupUtrBody,
        await computeSig(dupUtrBody),
        secret,
        adapterWithUtr,
        { eventIdHeader: 'evt_dup_utr_1' }
      );
      expect(utrRes.ok).toBe(false);
      expect(utrRes.status).toBe(409);
      expect(mock.events.get('evt_dup_utr_1')?.alertReason).toContain('Duplicate UTR');

      // Also test duplicate active razorpay_payment_id replay
      await mock.adapter.upsertLicense({
        id: 'lic_existing_paid',
        plan: 'claimradar',
        seats: 1,
        status: 'active',
        razorpay_payment_id: 'pay_replay_active_1',
        jti: 'jti_paid_1',
        expires_at: new Date(Date.now() + 86400000).toISOString(),
        last_event_at: 1775000000
      });
      const dupPayBody = JSON.stringify({
        event: 'payment.captured',
        created_at: 1775002100,
        payload: {
          payment: {
            entity: {
              id: 'pay_replay_active_1',
              amount: 449900,
              currency: 'INR',
              status: 'captured',
              notes: { plan: 'claimradar', fingerprint: 'fp_scammer_2' }
            }
          }
        }
      });
      const payRes = await processRazorpayWebhook(
        dupPayBody,
        await computeSig(dupPayBody),
        secret,
        adapterWithUtr,
        { eventIdHeader: 'evt_dup_pay_1' }
      );
      expect(payRes.ok).toBe(false);
      expect(payRes.status).toBe(409);
      expect(mock.events.get('evt_dup_pay_1')?.alertReason).toContain('Duplicate razorpay_payment_id');
    });

    it('infers plan, creates cp_customers row, mints unbound ES256 key, and emails buyer on plain Payment Links', async () => {
      const pair = await crypto.subtle.generateKey(
        { name: 'ECDSA', namedCurve: 'P-256' },
        true,
        ['sign', 'verify']
      );
      const privJwk = await crypto.subtle.exportKey('jwk', pair.privateKey);

      const cases: Array<{
        amount: number;
        plan: 'starter' | 'claimradar' | 'warehouse';
        interval: 'monthly' | 'annual';
        seats: number;
      }> = [
        { amount: 34900, plan: 'starter', interval: 'monthly', seats: 1 },
        { amount: 249900, plan: 'starter', interval: 'annual', seats: 1 },
        { amount: 59900, plan: 'claimradar', interval: 'monthly', seats: 1 },
        { amount: 449900, plan: 'claimradar', interval: 'annual', seats: 1 },
        { amount: 119900, plan: 'warehouse', interval: 'monthly', seats: 3 },
        { amount: 899900, plan: 'warehouse', interval: 'annual', seats: 3 }
      ];

      for (const tc of cases) {
        const inferred = inferPlanFromAmount(tc.amount, 'INR');
        expect(inferred).toEqual({
          ok: true,
          plan: tc.plan,
          interval: tc.interval,
          amountPaise: tc.amount
        });
      }
      expect(inferPlanFromAmount(12345, 'INR').ok).toBe(false);

      const customers = new Map<string, { id: string; email: string; phone?: string | null }>();
      const events = new Map<string, { alertReason?: string }>();
      const licenses = new Map<string, Record<string, unknown>>();
      const audits: Array<{ action: string; details?: Record<string, unknown> }> = [];
      const sentEmails: Array<{ to: string; subject: string; html: string; text: string; token: string }> = [];

      const adapter: WebhookDatabaseAdapter = {
        async isEventProcessed(id) {
          return events.has(id);
        },
        async recordEvent(id) {
          events.set(id, {});
        },
        async flagEventAlert(id, reason) {
          const e = events.get(id);
          if (e) e.alertReason = reason;
        },
        async upsertCustomer({ email, phone }) {
          const id = `cust_${email}`;
          customers.set(email, { id, email, phone });
          return { id };
        },
        async upsertLicense(lic) {
          const id = `lic_${lic.razorpay_payment_id}`;
          licenses.set(id, { id, ...lic });
          return { id, jti: lic.jti, status: lic.status };
        },
        async getLicenseBySubscriptionId() {
          return null;
        },
        async getLicenseByPaymentId(paymentId) {
          for (const l of licenses.values()) {
            if (l.razorpay_payment_id === paymentId) {
              return l as unknown as {
                id: string;
                plan: string;
                seats: number;
                status: string;
              };
            }
          }
          return null;
        },
        async updateLicense(id, updates) {
          const existing = licenses.get(id);
          if (existing) licenses.set(id, { ...existing, ...updates });
        },
        async revokeLicenseByPaymentId() {
          /* noop */
        },
        async recordAudit(entry) {
          audits.push({ action: entry.action, details: entry.details });
        },
        async recordPayment() {
          /* noop */
        }
      };

      // Warehouse annual Payment Link with NO notes.plan and NO notes.fingerprint
      const whBody = JSON.stringify({
        event: 'payment.captured',
        created_at: 1775100000,
        payload: {
          payment: {
            entity: {
              id: 'pay_pl_warehouse_1',
              amount: 899900,
              currency: 'INR',
              status: 'captured',
              email: 'Buyer@Warehouse.IN',
              contact: '+919876543210',
              notes: {}
            }
          }
        }
      });

      const whRes = await processRazorpayWebhook(whBody, await computeSig(whBody), secret, adapter, {
        signingKey: privJwk,
        kid: 'cp-dev-1',
        eventIdHeader: 'evt_pl_wh_1',
        sendLicenseEmail: async (payload) => {
          sentEmails.push(payload);
          return { ok: true, id: 'email_123' };
        }
      });

      expect(whRes.ok).toBe(true);
      expect(whRes.status).toBe(200);
      expect(whRes.emailSent).toBe(true);
      expect(whRes.token).toBeDefined();

      // Customer row created & linked
      expect(customers.get('buyer@warehouse.in')?.phone).toBe('+919876543210');
      const storedLic = licenses.get('lic_pay_pl_warehouse_1')!;
      expect(storedLic.customer_id).toBe('cust_buyer@warehouse.in');
      expect(storedLic.plan).toBe('warehouse');
      expect(storedLic.seats).toBe(3);
      expect(storedLic.max_seats).toBe(3);
      expect(storedLic.fingerprint_sha).toBeNull();

      // Unbound ES256 JWT has NO fp, seats=3, maxDevices=3
      const payloadJson = JSON.parse(
        new TextDecoder().decode(base64UrlToBytes(whRes.token!.split('.')[1]))
      ) as Record<string, unknown>;
      expect(payloadJson.plan).toBe('warehouse');
      expect(payloadJson.seats).toBe(3);
      expect(payloadJson.maxDevices).toBe(3);
      expect(payloadJson.fp).toBeUndefined();

      // Email contains plan name, 3 PC workstations, IST expiry, key, and 3 steps
      expect(sentEmails).toHaveLength(1);
      expect(sentEmails[0].to).toBe('buyer@warehouse.in');
      expect(sentEmails[0].text).toContain('Warehouse');
      expect(sentEmails[0].text).toContain('3 PC workstations');
      expect(sentEmails[0].text).toContain('IST');
      expect(sentEmails[0].text).toContain(whRes.token!);
      expect(sentEmails[0].html).toContain('Activate in 3 steps');

      const emailAudit = audits.find((a) => a.action === 'email_sent');
      expect(emailAudit).toBeDefined();
      expect(emailAudit?.details?.resendId).toBe('email_123');
      // Never leak raw license token inside audit details
      expect(JSON.stringify(emailAudit?.details ?? {})).not.toContain(whRes.token!);

      // Unknown amount without notes.plan rejects with 422 and logs alert
      const badAmtBody = JSON.stringify({
        event: 'payment.captured',
        created_at: 1775100010,
        payload: {
          payment: {
            entity: {
              id: 'pay_pl_unknown_amt',
              amount: 12345,
              currency: 'INR',
              status: 'captured',
              email: 'buyer@example.in',
              notes: {}
            }
          }
        }
      });
      const badAmtRes = await processRazorpayWebhook(
        badAmtBody,
        await computeSig(badAmtBody),
        secret,
        adapter,
        { signingKey: privJwk, eventIdHeader: 'evt_pl_bad_amt' }
      );
      expect(badAmtRes.ok).toBe(false);
      expect(badAmtRes.status).toBe(422);
      expect(events.get('evt_pl_bad_amt')?.alertReason).toContain('Unrecognized payment amount');
    });

    it('keeps webhook 200 OK and logs email_failed when Resend fails', async () => {
      const pair = await crypto.subtle.generateKey(
        { name: 'ECDSA', namedCurve: 'P-256' },
        true,
        ['sign', 'verify']
      );
      const privJwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
      const mock = createHardenedMockDb();

      const body = JSON.stringify({
        event: 'payment.captured',
        created_at: 1775100500,
        payload: {
          payment: {
            entity: {
              id: 'pay_resend_fail_1',
              amount: 34900,
              currency: 'INR',
              status: 'captured',
              email: 'starter@seller.in',
              notes: {}
            }
          }
        }
      });

      const res = await processRazorpayWebhook(body, await computeSig(body), secret, mock.adapter, {
        signingKey: privJwk,
        kid: 'cp-dev-1',
        eventIdHeader: 'evt_resend_fail_1',
        sendLicenseEmail: (payload) =>
          sendLicenseEmailViaResend({
            apiKey: 're_test_key',
            fromEmail: 'licenses@saboot.in',
            payload,
            fetchImpl: async () => new Response('rate_limited', { status: 429 })
          })
      });

      expect(res.ok).toBe(true);
      expect(res.status).toBe(200);
      expect(res.emailSent).toBe(false);
      expect(res.token).toBeDefined();
      expect(mock.licenses.get('lic_pay_resend_fail_1')?.status).toBe('active');
      expect(mock.audits.some((a) => a.action === 'email_failed')).toBe(true);

      // Direct check on email content helper
      const preview = buildLicenseEmailContent({
        to: 'starter@seller.in',
        plan: 'starter',
        seats: 1,
        expiresAtIso: '2027-01-26T00:00:00.000Z',
        jti: 'cp_test_1',
        token: 'a.b.c'
      });
      expect(preview.text).toContain('1 PC workstation');
      expect(preview.text).toContain('IST');
    });

    it('releases event claim on missing signing key (requireSigningKey), milestoneBlocked, and transient error before mutation', async () => {
      const released: string[] = [];
      const events = new Set<string>();
      const audits: string[] = [];
      const adapter: WebhookDatabaseAdapter = {
        async isEventProcessed(id) {
          return events.has(id);
        },
        async recordEvent(id) {
          if (events.has(id)) return false;
          events.add(id);
          return true;
        },
        async releaseEvent(id) {
          events.delete(id);
          released.push(id);
        },
        async getManualSalesCount() {
          return 5;
        },
        async upsertLicense() {
          throw new Error('DB blip');
        },
        async getLicenseBySubscriptionId() {
          return null;
        },
        async getLicenseByPaymentId() {
          return null;
        },
        async updateLicense() {
          /* noop */
        },
        async revokeLicenseByPaymentId() {
          /* noop */
        },
        async recordAudit(entry) {
          audits.push(entry.action);
        },
        async recordPayment() {
          /* noop */
        }
      };

      const capBody = JSON.stringify({
        event: 'payment.captured',
        created_at: 1775200000,
        payload: {
          payment: {
            entity: {
              id: 'pay_nokey_1',
              amount: 34900,
              currency: 'INR',
              status: 'captured',
              notes: {}
            }
          }
        }
      });

      const noKeyRes = await processRazorpayWebhook(capBody, await computeSig(capBody), secret, adapter, {
        eventIdHeader: 'evt_nokey_1',
        requireSigningKey: true
      });
      expect(noKeyRes.ok).toBe(false);
      expect(noKeyRes.status).toBe(500);
      expect(released).toContain('evt_nokey_1');
      expect(events.has('evt_nokey_1')).toBe(false);
      expect(audits).toContain('signing_key_missing');

      const subBody = JSON.stringify({
        event: 'subscription.activated',
        created_at: 1775200010,
        payload: {
          subscription: { entity: { id: 'sub_gate_rel', notes: { plan: 'claimradar' } } }
        }
      });
      const gateRes = await processRazorpayWebhook(subBody, await computeSig(subBody), secret, adapter, {
        eventIdHeader: 'evt_gate_rel_1'
      });
      expect(gateRes.status).toBe(403);
      expect(released).toContain('evt_gate_rel_1');
      expect(events.has('evt_gate_rel_1')).toBe(false);

      // Concurrent duplicate claim returning false => 200 deduped
      events.add('evt_race_dup');
      const raceAdapter: WebhookDatabaseAdapter = {
        ...adapter,
        async isEventProcessed() {
          return false;
        }
      };
      const dupRes = await processRazorpayWebhook(capBody, await computeSig(capBody), secret, raceAdapter, {
        eventIdHeader: 'evt_race_dup'
      });
      expect(dupRes).toMatchObject({ ok: true, status: 200, deduped: true });
    });

    it('rejects invalid plan in subscription.activated and scrubs secrets in Resend errors', async () => {
      const mock = createHardenedMockDb();
      const badPlanSub = JSON.stringify({
        event: 'subscription.activated',
        created_at: 1775200100,
        payload: {
          subscription: { entity: { id: 'sub_bad_plan', notes: { plan: 'bogus_tier' } } }
        }
      });
      const res = await processRazorpayWebhook(badPlanSub, await computeSig(badPlanSub), secret, mock.adapter, {
        eventIdHeader: 'evt_bad_plan_1',
        manualSalesCount: 25
      });
      expect(res.ok).toBe(false);
      expect(res.status).toBe(422);
      expect(mock.events.get('evt_bad_plan_1')?.alertReason).toContain('Unknown plan');

      // Scrub API key & raw token from Resend error messages
      const emailErr = await sendLicenseEmailViaResend({
        apiKey: 're_super_secret_123',
        fromEmail: 'licenses@saboot.in',
        payload: buildLicenseEmailContent({
          to: 'seller@example.in',
          plan: 'starter',
          seats: 1,
          expiresAtIso: '2027-01-26T00:00:00.000Z',
          jti: 'cp_scrub_1',
          token: 'raw.jwt.secret_token_xyz'
        }),
        fetchImpl: async () =>
          new Response('bad key re_super_secret_123 token raw.jwt.secret_token_xyz', { status: 401 })
      });
      expect(emailErr.ok).toBe(false);
      expect(emailErr.error).not.toContain('re_super_secret_123');
      expect(emailErr.error).not.toContain('raw.jwt.secret_token_xyz');
      expect(emailErr.error).toContain('[REDACTED]');
    });

    it('uses Warehouse 3-Table Pack display name and delivers best-effort lifecycle & admin alert emails', async () => {
      const pair = await crypto.subtle.generateKey(
        { name: 'ECDSA', namedCurve: 'P-256' },
        true,
        ['sign', 'verify']
      );
      const privJwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
      const mock = createHardenedMockDb();
      const sent: Array<{ to: string; subject: string; text: string; redactValues?: string[] }> = [];

      const sendTransactionalEmail = async (payload: {
        to: string;
        subject: string;
        text: string;
        html: string;
        previewText: string;
        redactValues?: string[];
      }) => {
        sent.push(payload);
        return { ok: true, id: `tx_${sent.length}` };
      };

      const lookupCustomerEmail = async () => 'buyer@warehouse.in';

      // Verify Warehouse 3-Table Pack display name
      const deliveryPreview = buildLicenseEmailContent({
        to: 'buyer@warehouse.in',
        plan: 'warehouse',
        seats: 3,
        expiresAtIso: '2027-01-26T00:00:00.000Z',
        jti: 'cp_wh_name',
        token: 'a.b.c',
        paymentId: 'pay_wh_name',
        amountPaise: 899900,
        interval: 'annual',
        purchasedAt: 1775100000
      });
      expect(deliveryPreview.subject).toContain('Warehouse 3-Table Pack');
      expect(deliveryPreview.text).toContain('₹8,999');
      expect(deliveryPreview.text).toContain('pay_wh_name');

      // Seed existing subscription license
      await mock.adapter.upsertLicense({
        id: 'lic_sub_life_1',
        plan: 'claimradar',
        seats: 1,
        status: 'active',
        jti: 'jti_sub_life_1',
        razorpay_payment_id: 'pay_sub_life_1',
        expires_at: '2027-01-26T00:00:00.000Z',
        last_event_at: 1775000000
      });

      let subStatus = 'active';
      const subAdapter: WebhookDatabaseAdapter = {
        ...mock.adapter,
        async getManualSalesCount() {
          return 25;
        },
        async getLicenseBySubscriptionId(subId) {
          if (subId === 'sub_life_1') {
            return {
              id: 'lic_sub_life_1',
              plan: 'claimradar',
              seats: 1,
              status: subStatus,
              jti: 'jti_sub_life_1',
              expires_at: '2027-01-26T00:00:00.000Z',
              last_event_at: 1775000000
            };
          }
          return null;
        }
      };

      // 1. Renewal email on subscription.charged when existingSub IS present
      const chargedBody = JSON.stringify({
        event: 'subscription.charged',
        created_at: 1775100100,
        payload: {
          subscription: { entity: { id: 'sub_life_1', current_end: 1777700000, notes: { plan: 'claimradar' } } },
          payment: { entity: { id: 'pay_sub_ren_1', amount: 59900, currency: 'INR', status: 'captured' } }
        }
      });
      const chargedRes = await processRazorpayWebhook(
        chargedBody,
        await computeSig(chargedBody),
        secret,
        subAdapter,
        {
          signingKey: privJwk,
          eventIdHeader: 'evt_life_ren_1',
          lookupCustomerEmail,
          sendTransactionalEmail
        }
      );
      expect(chargedRes.ok).toBe(true);
      expect(chargedRes.emailSent).toBe(true);
      expect(sent.at(-1)?.subject).toContain('Renewal Receipt');
      expect(sent.at(-1)?.redactValues).toContain(chargedRes.token);

      // 2. subscription.halted -> grace period email (when transition is allowed)
      subStatus = 'payment_failed';
      const haltedBody = JSON.stringify({
        event: 'subscription.halted',
        created_at: 1775100200,
        payload: { subscription: { entity: { id: 'sub_life_1' } } }
      });
      const haltedRes = await processRazorpayWebhook(
        haltedBody,
        await computeSig(haltedBody),
        secret,
        subAdapter,
        { eventIdHeader: 'evt_life_halt_1', lookupCustomerEmail, sendTransactionalEmail }
      );
      expect(haltedRes.ok).toBe(true);
      expect(sent.at(-1)?.subject).toContain('3-day grace');

      // 3. subscription.cancelled -> cancellation email
      subStatus = 'halted';
      const cancelBody = JSON.stringify({
        event: 'subscription.cancelled',
        created_at: 1775100300,
        payload: { subscription: { entity: { id: 'sub_life_1', ended_at: 1777700000 } } }
      });
      const cancelRes = await processRazorpayWebhook(
        cancelBody,
        await computeSig(cancelBody),
        secret,
        subAdapter,
        { eventIdHeader: 'evt_life_cancel_1', lookupCustomerEmail, sendTransactionalEmail }
      );
      expect(cancelRes.ok).toBe(true);
      expect(sent.at(-1)?.subject).toContain('cancelled');

      // 4. payment.failed -> grace email when customer email exists
      const failBody = JSON.stringify({
        event: 'payment.failed',
        created_at: 1775100400,
        payload: {
          payment: {
            entity: {
              id: 'pay_life_fail_1',
              amount: 59900,
              currency: 'INR',
              error_description: 'Insufficient balance',
              email: 'direct@seller.in',
              notes: { plan: 'claimradar' }
            }
          }
        }
      });
      const failRes = await processRazorpayWebhook(
        failBody,
        await computeSig(failBody),
        secret,
        subAdapter,
        { eventIdHeader: 'evt_life_fail_1', sendTransactionalEmail }
      );
      expect(failRes.ok).toBe(true);
      expect(sent.at(-1)?.to).toBe('direct@seller.in');
      expect(sent.at(-1)?.subject).toContain('Payment failed');

      // 5. refund.processed -> refund email
      const refundBody = JSON.stringify({
        event: 'refund.processed',
        created_at: 1775100500,
        payload: {
          refund: { entity: { id: 'rfnd_life_1', payment_id: 'pay_sub_life_1', amount: 59900 } },
          payment: { entity: { id: 'pay_sub_life_1', email: 'buyer@warehouse.in', amount: 59900 } }
        }
      });
      const refundRes = await processRazorpayWebhook(
        refundBody,
        await computeSig(refundBody),
        secret,
        subAdapter,
        { eventIdHeader: 'evt_life_rfnd_1', sendTransactionalEmail }
      );
      expect(refundRes.ok).toBe(true);
      expect(sent.at(-1)?.subject).toContain('Refund processed');

      // 6. payment.dispute.created -> admin alert email
      const dispCreatedBody = JSON.stringify({
        event: 'payment.dispute.created',
        created_at: 1775100600,
        payload: { dispute: { entity: { id: 'disp_life_1', payment_id: 'pay_sub_life_1' } } }
      });
      const dispCreatedRes = await processRazorpayWebhook(
        dispCreatedBody,
        await computeSig(dispCreatedBody),
        secret,
        subAdapter,
        {
          eventIdHeader: 'evt_life_disp_created_1',
          adminAlertEmail: 'ops@saboot.in',
          sendTransactionalEmail
        }
      );
      expect(dispCreatedRes.ok).toBe(true);
      expect(sent.at(-1)?.to).toBe('ops@saboot.in');
      expect(sent.at(-1)?.subject).toContain('dispute_opened');

      // 7. payment.dispute.lost -> revoked email (resilient even when sender throws)
      const dispLostBody = JSON.stringify({
        event: 'payment.dispute.lost',
        created_at: 1775100700,
        payload: { dispute: { entity: { id: 'disp_life_1', payment_id: 'pay_sub_life_1' } } }
      });
      const dispLostRes = await processRazorpayWebhook(
        dispLostBody,
        await computeSig(dispLostBody),
        secret,
        subAdapter,
        {
          eventIdHeader: 'evt_life_disp_lost_1',
          lookupCustomerEmail,
          sendTransactionalEmail: async () => {
            throw new Error('Resend outage');
          }
        }
      );
      expect(dispLostRes.ok).toBe(true);
      expect(dispLostRes.status).toBe(200);
      expect(dispLostRes.revoked).toBe(true);
      expect(dispLostRes.emailSent).toBe(false);
    });
  });

  describe('billing_cycle persistence on payment.captured', () => {
    const secret = 'webhook_secret_billing_cycle_test';

    async function computeSig(body: string): Promise<string> {
      const key = await crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(secret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
      );
      const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body));
      return Array.from(new Uint8Array(mac))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }

    it('persists billing_cycle monthly for ₹349/₹599/₹1,199 and annual for ₹2,499/₹4,499/₹8,999', async () => {
      const cases: Array<{
        plan: 'starter' | 'claimradar' | 'warehouse';
        amount: number;
        expectedCycle: 'monthly' | 'annual';
      }> = [
        { plan: 'starter', amount: 34900, expectedCycle: 'monthly' },
        { plan: 'claimradar', amount: 59900, expectedCycle: 'monthly' },
        { plan: 'warehouse', amount: 119900, expectedCycle: 'monthly' },
        { plan: 'starter', amount: 249900, expectedCycle: 'annual' },
        { plan: 'claimradar', amount: 449900, expectedCycle: 'annual' },
        { plan: 'warehouse', amount: 899900, expectedCycle: 'annual' }
      ];

      for (const tc of cases) {
        const upserted: Array<{ plan: string; billing_cycle?: string }> = [];
        const events = new Set<string>();
        const adapter: WebhookDatabaseAdapter = {
          async isEventProcessed(eventId) {
            return events.has(eventId);
          },
          async recordEvent(eventId) {
            events.add(eventId);
          },
          async upsertLicense(lic) {
            upserted.push({ plan: lic.plan, billing_cycle: lic.billing_cycle });
            return { id: `lic_${tc.plan}_${tc.expectedCycle}`, jti: `cp_${tc.plan}_${tc.expectedCycle}` };
          },
          async getLicenseBySubscriptionId() {
            return null;
          },
          async getLicenseByPaymentId() {
            return null;
          },
          async updateLicense() {},
          async revokeLicenseByPaymentId() {},
          async recordPayment() {}
        };

        const body = JSON.stringify({
          event: 'payment.captured',
          created_at: 1775200000,
          payload: {
            payment: {
              entity: {
                id: `pay_${tc.plan}_${tc.expectedCycle}`,
                amount: tc.amount,
                currency: 'INR',
                status: 'captured',
                email: 'seller@saboot.in',
                notes: { plan: tc.plan }
              }
            }
          }
        });

        const res = await processRazorpayWebhook(body, await computeSig(body), secret, adapter, {
          eventIdHeader: `evt_${tc.plan}_${tc.expectedCycle}`
        });
        expect(res.ok).toBe(true);
        expect(res.status).toBe(200);
        expect(upserted).toEqual([{ plan: tc.plan, billing_cycle: tc.expectedCycle }]);
      }
    });
  });
});

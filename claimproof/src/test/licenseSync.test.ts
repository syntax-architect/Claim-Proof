import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../db/schema';
import { LICENSE_ISSUER, LICENSE_JWT_KID } from '../lib/licenseKeys';
import {
  getLicenseState,
  LICENSE_SYNC_INTERVAL_MS,
  syncLicenseIfDue
} from '../services/licenseService';

function b64url(obj: object): string {
  return btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function makeTestJwt(jti: string): string {
  const header = b64url({ alg: 'ES256', typ: 'JWT', kid: LICENSE_JWT_KID });
  const payload = b64url({
    iss: LICENSE_ISSUER,
    sub: 'cust_sync_test',
    cid: 'cust_sync_test',
    plan: 'claimradar',
    seats: 1,
    exp: Math.floor(Date.now() / 1000) + 30 * 24 * 3600,
    jti
  });
  return `${header}.${payload}.c2ln`;
}

describe('Client privacy-preserving licenseSync', () => {
  let validToken = '';

  const seedActiveLicense = async (overrides?: {
    lastSyncAttemptAt?: number;
    jti?: string;
  }) => {
    const jti = overrides?.jti ?? 'cp_sync_test_01';
    validToken = makeTestJwt(jti);
    const [h, p] = validToken.split('.');
    const validSigningBytes = new TextEncoder().encode(`${h}.${p}`);

    // Verify only our seeded test token's signing input; real forged tokens still fail.
    vi.spyOn(crypto.subtle, 'verify').mockImplementation(
      async (_alg, _key, _sig, data) => {
        const bytes = new Uint8Array(data as ArrayBuffer);
        if (bytes.length !== validSigningBytes.length) return false;
        return bytes.every((b, idx) => b === validSigningBytes[idx]);
      }
    );

    await db.license_state.put({
      key: 'active',
      value: {
        plan: 'claimradar',
        seats: 1,
        deviceFingerprint: 'b'.repeat(64),
        boundDevices: ['b'.repeat(64)],
        subscriptionStatus: 'active',
        expiresAt: Date.now() + 30 * 24 * 3600 * 1000,
        jti,
        token: validToken,
        lastSyncAttemptAt: overrides?.lastSyncAttemptAt
      }
    });
  };

  beforeEach(async () => {
    await db.license_state.clear();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sends strictly { jti, deviceFingerprintHash, appVersion } and throttles to once per 24h', async () => {
    await seedActiveLicense();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: 'valid' })
    });

    const t0 = Date.now();
    const first = await syncLicenseIfDue({
      now: t0,
      endpoint: 'https://example.supabase.co/functions/v1/license-sync',
      fetchImpl: fetchMock as unknown as typeof fetch
    });
    expect(first.checked).toBe(true);
    expect(first.status).toBe('valid');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const reqBody = JSON.parse(String(fetchMock.mock.calls[0][1].body)) as Record<string, unknown>;
    expect(Object.keys(reqBody).sort()).toEqual(['appVersion', 'deviceFingerprintHash', 'jti']);
    expect(reqBody.jti).toBe('cp_sync_test_01');
    expect(String(reqBody.deviceFingerprintHash)).toMatch(/^[0-9a-f]{64}$/);

    // Within 24h: skipped
    const skipped = await syncLicenseIfDue({
      now: t0 + LICENSE_SYNC_INTERVAL_MS - 1000,
      endpoint: 'https://example.supabase.co/functions/v1/license-sync',
      fetchImpl: fetchMock as unknown as typeof fetch
    });
    expect(skipped.status).toBe('skipped');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('preserves active license during offline/network failures (grace period)', async () => {
    await seedActiveLicense();
    const fetchMock = vi.fn().mockRejectedValue(new Error('Network offline'));

    const res = await syncLicenseIfDue({
      now: Date.now(),
      endpoint: 'https://example.supabase.co/functions/v1/license-sync',
      fetchImpl: fetchMock as unknown as typeof fetch
    });
    expect(res.status).toBe('offline_grace');
    const state = await getLicenseState();
    expect(state.plan).toBe('claimradar');
    expect(state.subscriptionStatus).toBe('active');
  });

  it('downgrades to free plan immediately when license-sync returns revoked', async () => {
    await seedActiveLicense();
    const onRevoked = vi.fn();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: 'revoked', reason: 'Refund issued' })
    });

    const res = await syncLicenseIfDue({
      now: Date.now(),
      endpoint: 'https://example.supabase.co/functions/v1/license-sync',
      fetchImpl: fetchMock as unknown as typeof fetch,
      onRevoked
    });
    expect(res.status).toBe('revoked');
    expect(onRevoked).toHaveBeenCalledWith('Refund issued');

    const state = await getLicenseState();
    expect(state.plan).toBe('free');
    expect(state.subscriptionStatus).toBe('revoked');
    expect(state.revocationReason).toBe('Refund issued');
  });

  it('rejects forged updatedToken responses whose ES256 signature is invalid', async () => {
    await seedActiveLicense();
    const forgedToken = makeTestJwt('cp_forged_99');
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: 'valid', updatedToken: forgedToken })
    });

    const res = await syncLicenseIfDue({
      now: Date.now(),
      endpoint: 'https://example.supabase.co/functions/v1/license-sync',
      fetchImpl: fetchMock as unknown as typeof fetch
    });
    expect(res.status).toBe('valid');
    const state = await getLicenseState();
    expect(state.token).toBe(validToken);
  });
});

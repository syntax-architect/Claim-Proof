import { describe, expect, it, vi } from 'vitest';
import {
  MAX_SYNC_BODY_BYTES,
  processLicenseSync,
  validateLicenseSyncPayload,
  type LicenseSyncDbAdapter
} from './pure.ts';

const VALID_FP = 'a'.repeat(64);

function makeAdapter(opts?: {
  revocation?: { reason: string } | null;
  license?: {
    id: string;
    plan?: string;
    status: string;
    seats?: number;
    max_seats?: number;
    token?: string | null;
    revocation_reason?: string | null;
  } | null;
  recentDevices?: string[];
  flagLicenseAbuse?: (jti: string, reason: string, flaggedAtIso: string) => Promise<void>;
}): LicenseSyncDbAdapter {
  return {
    async findRevocation() {
      return opts?.revocation ?? null;
    },
    async findLicenseByJti() {
      return opts?.license ?? null;
    },
    registerAndListRecentDevices: opts?.recentDevices
      ? async () => opts.recentDevices!
      : undefined,
    flagLicenseAbuse: opts?.flagLicenseAbuse
  };
}

describe('license-sync privacy-preserving endpoint logic', () => {
  it('accepts strictly { jti, deviceFingerprintHash, appVersion } and rejects forbidden fields', () => {
    const ok = validateLicenseSyncPayload({
      jti: 'cp_abc12345',
      deviceFingerprintHash: VALID_FP,
      appVersion: '1.0.0'
    });
    expect(ok.ok).toBe(true);

    const withAwb = validateLicenseSyncPayload({
      jti: 'cp_abc12345',
      deviceFingerprintHash: VALID_FP,
      appVersion: '1.0.0',
      awb: 'AWB123456'
    });
    expect(withAwb.ok).toBe(false);

    const withEmail = validateLicenseSyncPayload({
      jti: 'cp_abc12345',
      deviceFingerprintHash: VALID_FP,
      appVersion: '1.0.0',
      email: 'seller@example.com'
    });
    expect(withEmail.ok).toBe(false);
  });

  it('rejects oversized requests (>32 KB) and invalid identifiers', async () => {
    const adapter = makeAdapter();
    expect(MAX_SYNC_BODY_BYTES).toBe(32 * 1024);
    const big = await processLicenseSync('x'.repeat(MAX_SYNC_BODY_BYTES + 1), adapter);
    expect(big.httpStatus).toBe(413);

    const badFp = await processLicenseSync(
      JSON.stringify({ jti: 'cp_abc12345', deviceFingerprintHash: 'short', appVersion: '1.0.0' }),
      adapter
    );
    expect(badFp.httpStatus).toBe(400);
  });

  it('returns revoked status when jti exists in cp_revocations', async () => {
    const nowMs = 1_775_000_000_000;
    const res = await processLicenseSync(
      JSON.stringify({ jti: 'cp_revoked_1', deviceFingerprintHash: VALID_FP, appVersion: '1.0.0' }),
      makeAdapter({ revocation: { reason: 'Refund issued' } }),
      { nowMs }
    );
    expect(res.httpStatus).toBe(200);
    expect(res.body).toEqual({
      status: 'revoked',
      reason: 'Refund issued',
      checkedAt: Math.floor(nowMs / 1000)
    });
  });

  it('returns updatedToken when license is valid and admin pushed a new ES256 token', async () => {
    const nowMs = 1_775_000_000_000;
    const res = await processLicenseSync(
      JSON.stringify({ jti: 'cp_active_1', deviceFingerprintHash: VALID_FP, appVersion: '1.0.0' }),
      makeAdapter({
        license: { id: 'lic-1', status: 'active', token: 'eyJ.new.token' }
      }),
      { nowMs }
    );
    expect(res.httpStatus).toBe(200);
    expect(res.body).toEqual({
      status: 'valid',
      updatedToken: 'eyJ.new.token',
      checkedAt: Math.floor(nowMs / 1000)
    });
  });

  it('enforces max_seats strictly and auto-flags abuse when > max_seats + 2 devices appear in 7 days', async () => {
    const flagLicenseAbuse = vi.fn().mockResolvedValue(undefined);
    const nowMs = 1_775_000_000_000;

    // 2 devices on a 1-seat plan => seat_limit_exceeded (not yet abuse-flagged)
    const seatRes = await processLicenseSync(
      JSON.stringify({ jti: 'cp_shared_1', deviceFingerprintHash: VALID_FP, appVersion: '1.0.0' }),
      makeAdapter({
        license: { id: 'lic-s1', plan: 'claimradar', status: 'active', max_seats: 1 },
        recentDevices: ['a'.repeat(64), 'b'.repeat(64)],
        flagLicenseAbuse
      }),
      { nowMs }
    );
    expect(seatRes.httpStatus).toBe(200);
    expect(seatRes.body).toEqual({
      status: 'seat_limit_exceeded',
      maxSeats: 1,
      checkedAt: Math.floor(nowMs / 1000)
    });
    expect(flagLicenseAbuse).not.toHaveBeenCalled();

    // 4 distinct devices on a 1-seat plan (> 1 + 2 = 3) => auto-flag abuse_flagged = true
    const abuseRes = await processLicenseSync(
      JSON.stringify({ jti: 'cp_shared_1', deviceFingerprintHash: VALID_FP, appVersion: '1.0.0' }),
      makeAdapter({
        license: { id: 'lic-s1', plan: 'claimradar', status: 'active', max_seats: 1 },
        recentDevices: ['a'.repeat(64), 'b'.repeat(64), 'c'.repeat(64), 'd'.repeat(64)],
        flagLicenseAbuse
      }),
      { nowMs }
    );
    expect(abuseRes.httpStatus).toBe(200);
    expect(abuseRes.body).toEqual({
      status: 'seat_limit_exceeded',
      maxSeats: 1,
      abuseFlagged: true,
      checkedAt: Math.floor(nowMs / 1000)
    });
    expect(flagLicenseAbuse).toHaveBeenCalledTimes(1);
    expect(flagLicenseAbuse.mock.calls[0][0]).toBe('cp_shared_1');
  });

  it('keeps offline-issued unknown tokens valid when not revoked', async () => {
    const nowMs = 1_775_000_000_000;
    const res = await processLicenseSync(
      JSON.stringify({ jti: 'cp_manual_1', deviceFingerprintHash: VALID_FP, appVersion: '1.0.0' }),
      makeAdapter(),
      { nowMs }
    );
    expect(res.httpStatus).toBe(200);
    expect(res.body).toEqual({ status: 'valid', checkedAt: Math.floor(nowMs / 1000) });
  });
});

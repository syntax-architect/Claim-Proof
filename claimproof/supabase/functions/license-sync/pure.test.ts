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

  it('enforces max_seats strictly, protects legitimate seats from DoS, and flags overflow abuse', async () => {
    const flagLicenseAbuse = vi.fn().mockResolvedValue(undefined);
    const nowMs = 1_775_000_000_000;
    const fp1 = '1'.repeat(64);
    const fp2 = '2'.repeat(64);
    const fp3 = '3'.repeat(64);
    const fp4 = '4'.repeat(64);
    const fp5 = '5'.repeat(64);
    const fp6 = '6'.repeat(64);

    // Order-preserving device store (mirrors cp_devices ordered by created_at ASC)
    const boundByJti = new Map<string, string[]>();
    const adapter: LicenseSyncDbAdapter = {
      async findRevocation() {
        return null;
      },
      async findLicenseByJti() {
        return { id: 'lic-wh', plan: 'warehouse', status: 'active', max_seats: 3, token: 'eyJ.wh.ok' };
      },
      async listRecentDevices(jti) {
        return [...(boundByJti.get(jti) ?? [])];
      },
      async registerDevice(jti, fp) {
        const list = boundByJti.get(jti) ?? [];
        if (!list.includes(fp)) {
          list.push(fp);
          boundByJti.set(jti, list);
        }
      },
      flagLicenseAbuse
    };

    const sync = (fp: string) =>
      processLicenseSync(
        JSON.stringify({ jti: 'cp_wh_1', deviceFingerprintHash: fp, appVersion: '1.0.0' }),
        adapter,
        { nowMs }
      );

    // Register 3 legitimate Warehouse workstations (#1, #2, #3)
    for (const fp of [fp1, fp2, fp3]) {
      const ok = await sync(fp);
      expect(ok.httpStatus).toBe(200);
      expect(ok.body).toEqual({
        status: 'valid',
        updatedToken: 'eyJ.wh.ok',
        checkedAt: Math.floor(nowMs / 1000)
      });
    }

    // 4th unauthorized device is rejected with seat_limit_exceeded (not yet abuse-flagged)
    const overflow4 = await sync(fp4);
    expect(overflow4.body).toEqual({
      status: 'seat_limit_exceeded',
      maxSeats: 3,
      checkedAt: Math.floor(nowMs / 1000)
    });
    expect(flagLicenseAbuse).not.toHaveBeenCalled();

    // Legitimate seats #1, #2, #3 MUST STAY VALID even after 4th unauthorized device tried the key
    for (const fp of [fp1, fp2, fp3]) {
      const stillOk = await sync(fp);
      expect(stillOk.body).toEqual({
        status: 'valid',
        updatedToken: 'eyJ.wh.ok',
        checkedAt: Math.floor(nowMs / 1000)
      });
    }

    // 5th unauthorized device rejected; 6th (> 3 + 2 = 5) flags abuse_flagged = true
    const overflow5 = await sync(fp5);
    expect(overflow5.body).toMatchObject({ status: 'seat_limit_exceeded', maxSeats: 3 });
    expect(flagLicenseAbuse).not.toHaveBeenCalled();

    const overflow6 = await sync(fp6);
    expect(overflow6.body).toEqual({
      status: 'seat_limit_exceeded',
      maxSeats: 3,
      abuseFlagged: true,
      checkedAt: Math.floor(nowMs / 1000)
    });
    expect(flagLicenseAbuse).toHaveBeenCalledTimes(1);
    expect(flagLicenseAbuse.mock.calls[0][0]).toBe('cp_wh_1');

    // Even after abuse flag is raised by attackers, legitimate seats #1, #2, #3 still stay valid
    for (const fp of [fp1, fp2, fp3]) {
      const stillOkAfterAbuse = await sync(fp);
      expect(stillOkAfterAbuse.body).toMatchObject({ status: 'valid' });
    }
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

import { describe, expect, it } from 'vitest';
import {
  MAX_SYNC_BODY_BYTES,
  processLicenseSync,
  validateLicenseSyncPayload,
  type LicenseSyncDbAdapter
} from './pure.ts';

const VALID_FP = 'a'.repeat(64);

function makeAdapter(opts?: {
  revocation?: { reason: string } | null;
  license?: { id: string; status: string; token?: string | null; revocation_reason?: string | null } | null;
}): LicenseSyncDbAdapter {
  return {
    async findRevocation() {
      return opts?.revocation ?? null;
    },
    async findLicenseByJti() {
      return opts?.license ?? null;
    }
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

  it('rejects oversized requests (>4 KB) and invalid identifiers', async () => {
    const adapter = makeAdapter();
    const big = await processLicenseSync('x'.repeat(MAX_SYNC_BODY_BYTES + 1), adapter);
    expect(big.httpStatus).toBe(413);

    const badFp = await processLicenseSync(
      JSON.stringify({ jti: 'cp_abc12345', deviceFingerprintHash: 'short', appVersion: '1.0.0' }),
      adapter
    );
    expect(badFp.httpStatus).toBe(400);
  });

  it('returns revoked status when jti exists in cp_revocations', async () => {
    const res = await processLicenseSync(
      JSON.stringify({ jti: 'cp_revoked_1', deviceFingerprintHash: VALID_FP, appVersion: '1.0.0' }),
      makeAdapter({ revocation: { reason: 'Refund issued' } })
    );
    expect(res.httpStatus).toBe(200);
    expect(res.body).toEqual({ status: 'revoked', reason: 'Refund issued' });
  });

  it('returns updatedToken when license is valid and admin pushed a new ES256 token', async () => {
    const res = await processLicenseSync(
      JSON.stringify({ jti: 'cp_active_1', deviceFingerprintHash: VALID_FP, appVersion: '1.0.0' }),
      makeAdapter({
        license: { id: 'lic-1', status: 'active', token: 'eyJ.new.token' }
      })
    );
    expect(res.httpStatus).toBe(200);
    expect(res.body).toEqual({ status: 'valid', updatedToken: 'eyJ.new.token' });
  });

  it('keeps offline-issued unknown tokens valid when not revoked', async () => {
    const res = await processLicenseSync(
      JSON.stringify({ jti: 'cp_manual_1', deviceFingerprintHash: VALID_FP, appVersion: '1.0.0' }),
      makeAdapter()
    );
    expect(res.httpStatus).toBe(200);
    expect(res.body).toEqual({ status: 'valid' });
  });
});

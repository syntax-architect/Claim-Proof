// ═══════════════════════════════════════════════════════════════════════
// SABOOT.in — Privacy-Preserving License Sync (pure logic)
// Accepts ONLY { jti, deviceFingerprintHash, appVersion }.
// Strictly ZERO AWBs, orders, SKUs, videos, or seller PII allowed (Rule 4).
// ═══════════════════════════════════════════════════════════════════════

export const ALLOWED_SYNC_KEYS = new Set(['jti', 'deviceFingerprintHash', 'appVersion']);
export const MAX_SYNC_BODY_BYTES = 4 * 1024; // 4 KB strict ceiling

export interface LicenseSyncRequest {
  jti: string;
  deviceFingerprintHash: string;
  appVersion: string;
}

export type LicenseSyncResponse =
  | { status: 'valid'; updatedToken?: string }
  | { status: 'revoked'; reason: string };

export interface LicenseSyncDbAdapter {
  findRevocation(jti: string): Promise<{ reason: string } | null>;
  findLicenseByJti(jti: string): Promise<{
    id: string;
    status: string;
    token?: string | null;
    revocation_reason?: string | null;
  } | null>;
}

export interface ProcessLicenseSyncResult {
  httpStatus: number;
  body: LicenseSyncResponse | { error: string };
}

export function validateLicenseSyncPayload(
  raw: unknown
): { ok: true; data: LicenseSyncRequest } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Invalid request body' };
  }
  const obj = raw as Record<string, unknown>;
  const keys = Object.keys(obj);
  for (const key of keys) {
    if (!ALLOWED_SYNC_KEYS.has(key)) {
      return { ok: false, error: 'Unexpected field rejected for privacy compliance' };
    }
  }
  const jti = typeof obj.jti === 'string' ? obj.jti.trim() : '';
  const fp = typeof obj.deviceFingerprintHash === 'string' ? obj.deviceFingerprintHash.trim() : '';
  const appVersion = typeof obj.appVersion === 'string' ? obj.appVersion.trim() : '';

  if (!/^[a-zA-Z0-9_-]{6,128}$/.test(jti)) {
    return { ok: false, error: 'Invalid license identifier' };
  }
  if (!/^[a-fA-F0-9]{64}$/.test(fp)) {
    return { ok: false, error: 'Invalid device fingerprint hash' };
  }
  if (!/^[0-9a-zA-Z._-]{1,32}$/.test(appVersion)) {
    return { ok: false, error: 'Invalid app version' };
  }
  return {
    ok: true,
    data: { jti, deviceFingerprintHash: fp.toLowerCase(), appVersion }
  };
}

export async function processLicenseSync(
  rawBody: string,
  dbAdapter: LicenseSyncDbAdapter
): Promise<ProcessLicenseSyncResult> {
  if (new TextEncoder().encode(rawBody).byteLength > MAX_SYNC_BODY_BYTES) {
    return { httpStatus: 413, body: { error: 'Payload too large' } };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return { httpStatus: 400, body: { error: 'Invalid JSON' } };
  }

  const validation = validateLicenseSyncPayload(parsed);
  if (!validation.ok) {
    return { httpStatus: 400, body: { error: validation.error } };
  }

  const { jti } = validation.data;

  // 1. Explicit revocation check first
  const revocation = await dbAdapter.findRevocation(jti);
  if (revocation) {
    return {
      httpStatus: 200,
      body: { status: 'revoked', reason: revocation.reason || 'License revoked' }
    };
  }

  // 2. Check current license record for revocation or admin-updated JWT
  const license = await dbAdapter.findLicenseByJti(jti);
  if (!license) {
    // Offline-issued or legacy manual token not present in DB and not revoked
    return { httpStatus: 200, body: { status: 'valid' } };
  }

  if (license.status === 'revoked' || license.status === 'refunded') {
    return {
      httpStatus: 200,
      body: {
        status: 'revoked',
        reason: license.revocation_reason || 'License refunded or revoked'
      }
    };
  }

  const updatedToken =
    typeof license.token === 'string' && license.token.trim().length > 0
      ? license.token.trim()
      : undefined;

  return {
    httpStatus: 200,
    body: updatedToken ? { status: 'valid', updatedToken } : { status: 'valid' }
  };
}

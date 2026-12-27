// ═══════════════════════════════════════════════════════════════════════
// SABOOT.in — Privacy-Preserving License Sync (hardened anti-abuse logic)
// Accepts ONLY { jti, deviceFingerprintHash, appVersion }.
// Strictly ZERO AWBs, orders, SKUs, videos, or seller PII allowed (Rule 4).
//
// Protections:
//   - 32 KB body cap enforced before JSON parsing
//   - Strict max_seats enforcement (1 Starter/Pro, 3 Warehouse)
//   - 7-day distinct-device key-sharing / piracy radar (> max_seats + 2 => abuse_flagged)
//   - Response integrity metadata (checkedAt)
// ═══════════════════════════════════════════════════════════════════════

export const ALLOWED_SYNC_KEYS = new Set(['jti', 'deviceFingerprintHash', 'appVersion']);
export const MAX_SYNC_BODY_BYTES = 32 * 1024; // 32 KB strict ceiling
export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
export const ABUSE_DEVICE_OVERFLOW = 2; // > maxSeats + 2 distinct devices in 7d => flag

export interface LicenseSyncRequest {
  jti: string;
  deviceFingerprintHash: string;
  appVersion: string;
}

export type LicenseSyncResponse =
  | { status: 'valid'; updatedToken?: string; checkedAt: number }
  | { status: 'revoked'; reason: string; checkedAt: number }
  | { status: 'seat_limit_exceeded'; maxSeats: number; abuseFlagged?: boolean; checkedAt: number };

export interface LicenseSyncDbAdapter {
  findRevocation(jti: string): Promise<{ reason: string } | null>;
  findLicenseByJti(jti: string): Promise<{
    id: string;
    plan?: string | null;
    status: string;
    seats?: number | null;
    max_seats?: number | null;
    token?: string | null;
    revocation_reason?: string | null;
    abuse_flagged?: boolean | null;
  } | null>;
  /**
   * Lists distinct active device fingerprints seen for `jti` since `sinceIso`,
   * ordered oldest-first so legitimate earliest seats stay protected from
   * overflow seat-lock DoS attempts.
   */
  listRecentDevices?(jti: string, sinceIso: string): Promise<string[]>;
  /**
   * Registers or refreshes `last_seen_at` for a device fingerprint on `jti`.
   */
  registerDevice?(jti: string, deviceFingerprintHash: string, nowIso: string): Promise<void>;
  /**
   * Legacy combined helper: upserts the device fingerprint for this `jti` and returns the
   * list of distinct `fingerprint_hash` entries seen within the last 7 days.
   */
  registerAndListRecentDevices?(
    jti: string,
    deviceFingerprintHash: string,
    sinceIso: string
  ): Promise<string[]>;
  /** Optional: flags a license for key-sharing / piracy review in Admin Panel. */
  flagLicenseAbuse?(jti: string, reason: string, flaggedAtIso: string): Promise<void>;
}

export interface ProcessLicenseSyncResult {
  httpStatus: number;
  body: LicenseSyncResponse | { error: string };
}

export function resolveMaxSeats(license: {
  plan?: string | null;
  seats?: number | null;
  max_seats?: number | null;
}): number {
  const configured = Number(license.max_seats ?? license.seats ?? 0);
  if (Number.isFinite(configured) && configured >= 1) {
    return Math.floor(configured);
  }
  return license.plan === 'warehouse' ? 3 : 1;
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
  dbAdapter: LicenseSyncDbAdapter,
  options?: { nowMs?: number }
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

  const nowMs = options?.nowMs ?? Date.now();
  const checkedAt = Math.floor(nowMs / 1000);
  const { jti, deviceFingerprintHash } = validation.data;

  // 1. Explicit revocation check first
  const revocation = await dbAdapter.findRevocation(jti);
  if (revocation) {
    return {
      httpStatus: 200,
      body: { status: 'revoked', reason: revocation.reason || 'License revoked', checkedAt }
    };
  }

  // 2. Check current license record for revocation, seat abuse, or admin-updated JWT
  const license = await dbAdapter.findLicenseByJti(jti);
  if (!license) {
    // Offline-issued or legacy manual token not present in DB and not revoked
    return { httpStatus: 200, body: { status: 'valid', checkedAt } };
  }

  if (license.status === 'revoked' || license.status === 'refunded') {
    return {
      httpStatus: 200,
      body: {
        status: 'revoked',
        reason: license.revocation_reason || 'License refunded or revoked',
        checkedAt
      }
    };
  }

  // 3. Key-sharing / piracy radar & strict max_seats enforcement (7-day sliding window)
  // Check existing devices BEFORE registering a new fingerprint so unauthorized
  // overflow attempts can NEVER lock out legitimate seats #1..#maxSeats.
  if (dbAdapter.listRecentDevices) {
    const maxSeats = resolveMaxSeats(license);
    const nowIso = new Date(nowMs).toISOString();
    const sinceIso = new Date(nowMs - SEVEN_DAYS_MS).toISOString();
    const existingRaw = await dbAdapter.listRecentDevices(jti, sinceIso);
    const existing = Array.from(new Set(existingRaw.map((fp) => fp.toLowerCase())));
    const activeSlots = existing.slice(0, maxSeats);

    if (activeSlots.includes(deviceFingerprintHash)) {
      if (dbAdapter.registerDevice) {
        await dbAdapter.registerDevice(jti, deviceFingerprintHash, nowIso);
      }
      // Legitimate seat stays valid even if unauthorized devices attempted the key
    } else if (existing.length < maxSeats) {
      if (dbAdapter.registerDevice) {
        await dbAdapter.registerDevice(jti, deviceFingerprintHash, nowIso);
      }
    } else {
      // Unauthorized overflow attempt: record for abuse radar without displacing active slots
      const isNewOverflow = !existing.includes(deviceFingerprintHash);
      if (isNewOverflow && dbAdapter.registerDevice) {
        await dbAdapter.registerDevice(jti, deviceFingerprintHash, nowIso);
      }
      const totalDistinct = isNewOverflow ? existing.length + 1 : existing.length;
      if (totalDistinct > maxSeats + ABUSE_DEVICE_OVERFLOW) {
        const reason = `Detected ${totalDistinct} distinct devices in 7 days (limit: ${maxSeats})`;
        if (dbAdapter.flagLicenseAbuse) {
          await dbAdapter.flagLicenseAbuse(jti, reason, nowIso);
        }
        return {
          httpStatus: 200,
          body: {
            status: 'seat_limit_exceeded',
            maxSeats,
            abuseFlagged: true,
            checkedAt
          }
        };
      }
      return {
        httpStatus: 200,
        body: {
          status: 'seat_limit_exceeded',
          maxSeats,
          checkedAt
        }
      };
    }
  } else if (dbAdapter.registerAndListRecentDevices) {
    const maxSeats = resolveMaxSeats(license);
    const sinceIso = new Date(nowMs - SEVEN_DAYS_MS).toISOString();
    const recentRaw = await dbAdapter.registerAndListRecentDevices(
      jti,
      deviceFingerprintHash,
      sinceIso
    );
    const uniqueRecent = Array.from(new Set(recentRaw.map((fp) => fp.toLowerCase())));
    const activeSlots = uniqueRecent.slice(0, maxSeats);

    if (!activeSlots.includes(deviceFingerprintHash)) {
      if (uniqueRecent.length > maxSeats + ABUSE_DEVICE_OVERFLOW) {
        const reason = `Detected ${uniqueRecent.length} distinct devices in 7 days (limit: ${maxSeats})`;
        if (dbAdapter.flagLicenseAbuse) {
          await dbAdapter.flagLicenseAbuse(jti, reason, new Date(nowMs).toISOString());
        }
        return {
          httpStatus: 200,
          body: {
            status: 'seat_limit_exceeded',
            maxSeats,
            abuseFlagged: true,
            checkedAt
          }
        };
      }

      if (uniqueRecent.length > maxSeats) {
        return {
          httpStatus: 200,
          body: {
            status: 'seat_limit_exceeded',
            maxSeats,
            checkedAt
          }
        };
      }
    }
  }

  const updatedToken =
    typeof license.token === 'string' && license.token.trim().length > 0
      ? license.token.trim()
      : undefined;

  return {
    httpStatus: 200,
    body: updatedToken
      ? { status: 'valid', updatedToken, checkedAt }
      : { status: 'valid', checkedAt }
  };
}

// ═══════════════════════════════════════════════════════════════════════
// SABOOT.in — Authenticated Customer Account & Self-Serve Seat Management
// Pure request handler (Deno + Node/Vitest compatible, zero external deps).
//
// Privacy Model (Rule 4):
//   * Accepts/returns ONLY account email, license JWT metadata, and hashed
//     device seat records. ZERO videos, labels, AWBs, orders, or buyer PII.
//   * Strict anti-IDOR ownership checks on every device read/unbind.
// ═══════════════════════════════════════════════════════════════════════

import {
  BASE_SECURITY_HEADERS,
  BoundedSlidingWindowRateLimiter,
  buildRateLimitHeaders,
  resolveAllowedOrigin,
  type RateLimitResult
} from '../_shared/security.ts';

export const MAX_ACCOUNT_BODY_BYTES = 16 * 1024; // 16 KB strict ceiling

export interface AuthUserLike {
  id: string;
  email?: string | null;
  email_confirmed_at?: string | null;
}

export interface CustomerRow {
  id: string;
  email: string;
  auth_user_id?: string | null;
  status?: string;
}

export interface AccountLicenseRow {
  id: string;
  customer_id?: string | null;
  owner?: string | null;
  jti: string;
  plan: string;
  status: string;
  seats?: number | null;
  max_seats?: number | null;
  expires_at: string | null;
  token?: string | null;
  issued_at?: string;
}

export interface AccountDeviceRow {
  id: string;
  license_jti?: string | null;
  owner?: string | null;
  fingerprint_sha?: string | null;
  fingerprint_hash?: string | null;
  label?: string | null;
  created_at?: string;
  last_seen_at?: string;
  revoked_at?: string | null;
}

export interface AccountLicenseDbAdapter {
  findCustomerByAuthUserId(authUserId: string): Promise<CustomerRow | null>;
  findCustomerByEmail(email: string): Promise<CustomerRow | null>;
  linkCustomerAuthUser(customerId: string, authUserId: string): Promise<void>;
  listCustomerLicenses(params: { customerId: string; ownerId: string }): Promise<AccountLicenseRow[]>;
  isJtiRevoked(jti: string): Promise<boolean>;
  listActiveDevicesByJti(jti: string): Promise<AccountDeviceRow[]>;
  upsertDevice(params: {
    jti: string;
    owner: string;
    fingerprintHash: string;
    label: string | null;
    nowIso: string;
    allowedJtis?: string[];
  }): Promise<AccountDeviceRow>;
  getDeviceById(deviceId: string): Promise<AccountDeviceRow | null>;
  revokeDeviceById(deviceId: string, nowIso: string): Promise<void>;
  insertAuditLog(entry: {
    license_id?: string;
    jti?: string;
    event_type: string;
    action: string;
    details?: Record<string, unknown>;
  }): Promise<void>;
}

/**
 * Determines whether an existing `cp_devices` row may be rebound to `(targetJti, targetOwner)`.
 * Blocks ONLY when actively bound (`!revoked_at`) to a different owner or another customer's active license.
 */
export function canRebindDeviceRow(params: {
  existing: { license_jti?: string | null; owner?: string | null; revoked_at?: string | null } | null;
  targetJti: string;
  targetOwner: string;
  ownedJtis: Iterable<string>;
  existingLicenseIsInactive?: boolean;
}): boolean {
  const { existing, targetJti, targetOwner, ownedJtis, existingLicenseIsInactive } = params;
  if (!existing || existing.revoked_at) return true;
  if (existing.owner) {
    return existing.owner === targetOwner;
  }
  if (!existing.license_jti || existing.license_jti === targetJti) return true;
  const ownedSet = ownedJtis instanceof Set ? ownedJtis : new Set(ownedJtis);
  if (ownedSet.has(existing.license_jti)) return true;
  return Boolean(existingLicenseIsInactive);
}

export interface AccountLicenseHandlerOptions {
  allowedOriginsCsv: string;
  allowLocalhost?: boolean;
  verifyAuthUser: (bearerToken: string) => Promise<AuthUserLike | null>;
  db: AccountLicenseDbAdapter;
  checkRateLimit?: (userId: string, nowMs: number) => Promise<RateLimitResult>;
  fallbackLimiter?: BoundedSlidingWindowRateLimiter;
  nowMs?: () => number;
}

const DEFAULT_LIMITER = new BoundedSlidingWindowRateLimiter(60, 60_000);

export function resolveAccountMaxSeats(license: {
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

function makeJson(
  body: unknown,
  status: number,
  corsHeaders: Record<string, string>,
  extraHeaders: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...BASE_SECURITY_HEADERS,
      ...corsHeaders,
      ...extraHeaders,
      'Content-Type': 'application/json'
    }
  });
}

function sanitizeLabel(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  const clean = raw.replace(/[\x00-\x1F\x7F]/g, '').trim().slice(0, 80);
  return clean || null;
}

function sanitizeDeviceDto(d: AccountDeviceRow) {
  const fp = String(d.fingerprint_hash || d.fingerprint_sha || '');
  return {
    id: d.id,
    fingerprintPrefix: fp ? `${fp.slice(0, 12)}…` : '—',
    label: d.label || 'Packing PC',
    lastSeenAt: d.last_seen_at ?? d.created_at ?? null,
    createdAt: d.created_at ?? null
  };
}

export async function handleAccountLicenseRequest(
  req: Request,
  options: AccountLicenseHandlerOptions
): Promise<Response> {
  const cors = resolveAllowedOrigin(
    req.headers.get('origin'),
    options.allowedOriginsCsv,
    'authorization, content-type, x-client-info, apikey',
    'GET, POST, DELETE, OPTIONS',
    { allowLocalhost: options.allowLocalhost }
  );

  if (!cors.allowed) {
    return makeJson({ ok: false, error: 'Origin not allowed' }, 403, {});
  }
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: { ...BASE_SECURITY_HEADERS, ...cors.headers }
    });
  }

  // 1. Strict Bearer JWT authentication
  const authHeader = req.headers.get('authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    return makeJson({ ok: false, error: 'Missing Authorization header' }, 401, cors.headers);
  }
  const bearerToken = authHeader.slice('Bearer '.length).trim();
  if (!bearerToken) {
    return makeJson({ ok: false, error: 'Empty bearer token' }, 401, cors.headers);
  }

  const user = await options.verifyAuthUser(bearerToken);
  if (!user || !user.id) {
    return makeJson({ ok: false, error: 'Invalid or expired session' }, 401, cors.headers);
  }

  const verifiedEmail = (user.email ?? '').trim().toLowerCase();
  if (!verifiedEmail) {
    return makeJson({ ok: false, error: 'Account email is required' }, 401, cors.headers);
  }
  if (!user.email_confirmed_at) {
    return makeJson(
      { ok: false, error: 'Please verify your email address before accessing your license.' },
      403,
      cors.headers
    );
  }

  // 2. Per-user rate limit
  const nowMs = options.nowMs ? options.nowMs() : Date.now();
  const rl = options.checkRateLimit
    ? await options.checkRateLimit(user.id, nowMs)
    : (options.fallbackLimiter ?? DEFAULT_LIMITER).check(user.id, nowMs);
  const rlHeaders = buildRateLimitHeaders(rl);
  if (!rl.allowed) {
    return makeJson(
      { ok: false, error: 'Too many requests. Please wait before retrying.' },
      429,
      cors.headers,
      rlHeaders
    );
  }

  const url = new URL(req.url);
  const path =
    url.pathname
      .replace(/^\/functions\/v1\/account-license/, '')
      .replace(/^\/account-license/, '')
      .replace(/\/+$/, '') || '/';
  const method = req.method.toUpperCase();

  // Resolve customer record by auth_user_id or verified email (link on first match)
  let customer = await options.db.findCustomerByAuthUserId(user.id);
  if (!customer) {
    const byEmail = await options.db.findCustomerByEmail(verifiedEmail);
    if (
      byEmail &&
      byEmail.email.trim().toLowerCase() === verifiedEmail &&
      (!byEmail.auth_user_id || byEmail.auth_user_id === user.id)
    ) {
      if (!byEmail.auth_user_id) {
        await options.db.linkCustomerAuthUser(byEmail.id, user.id);
      }
      customer = { ...byEmail, auth_user_id: user.id };
    }
  }

  if (customer && customer.status === 'suspended') {
    return makeJson(
      { ok: false, error: 'Your account is suspended. Please contact SABOOT support.' },
      403,
      cors.headers,
      rlHeaders
    );
  }

  // ── GET /me or POST /claim ──────────────────────────────────────────────
  if ((method === 'GET' && path === '/me') || (method === 'POST' && path === '/claim')) {
    let deviceFingerprintHash = '';
    let deviceLabel: string | null = null;

    if (method === 'POST') {
      const declaredLen = Number(req.headers.get('content-length') ?? '0');
      if (Number.isFinite(declaredLen) && declaredLen > MAX_ACCOUNT_BODY_BYTES) {
        return makeJson({ ok: false, error: 'Payload too large' }, 413, cors.headers, rlHeaders);
      }
      const raw = await req.text();
      if (new TextEncoder().encode(raw).byteLength > MAX_ACCOUNT_BODY_BYTES) {
        return makeJson({ ok: false, error: 'Payload too large' }, 413, cors.headers, rlHeaders);
      }
      let parsed: Record<string, unknown> = {};
      if (raw.trim()) {
        try {
          const j = JSON.parse(raw);
          if (!j || typeof j !== 'object' || Array.isArray(j)) {
            return makeJson({ ok: false, error: 'Invalid JSON body' }, 400, cors.headers, rlHeaders);
          }
          parsed = j as Record<string, unknown>;
        } catch {
          return makeJson({ ok: false, error: 'Invalid JSON body' }, 400, cors.headers, rlHeaders);
        }
      }
      const rawFp =
        typeof parsed.deviceFingerprintHash === 'string'
          ? parsed.deviceFingerprintHash.trim().toLowerCase()
          : '';
      if (!rawFp || !/^[a-f0-9]{64}$/.test(rawFp)) {
        return makeJson(
          { ok: false, error: 'Invalid deviceFingerprintHash (expected 64 hex chars)' },
          400,
          cors.headers,
          rlHeaders
        );
      }
      deviceFingerprintHash = rawFp;
      deviceLabel = sanitizeLabel(parsed.deviceLabel);
    }

    if (!customer) {
      return makeJson(
        {
          ok: true,
          status: 'no_license',
          account: {
            email: verifiedEmail,
            plan: 'free',
            status: 'none',
            expiresAt: null,
            seatsUsed: 0,
            seatsTotal: 0
          },
          token: null,
          devices: []
        },
        200,
        cors.headers,
        rlHeaders
      );
    }

    const candidates = await options.db.listCustomerLicenses({
      customerId: customer.id,
      ownerId: user.id
    });

    let activeLicense: AccountLicenseRow | null = null;
    for (const lic of candidates) {
      if (lic.status !== 'active') continue;
      if (lic.expires_at && Date.parse(lic.expires_at) <= nowMs) continue;
      const revoked = await options.db.isJtiRevoked(lic.jti);
      if (revoked) continue;
      activeLicense = lic;
      break;
    }

    if (!activeLicense) {
      return makeJson(
        {
          ok: true,
          status: 'no_license',
          account: {
            email: verifiedEmail,
            plan: 'free',
            status: 'none',
            expiresAt: null,
            seatsUsed: 0,
            seatsTotal: 0
          },
          token: null,
          devices: []
        },
        200,
        cors.headers,
        rlHeaders
      );
    }

    const maxSeats = resolveAccountMaxSeats(activeLicense);
    let devices = await options.db.listActiveDevicesByJti(activeLicense.jti);
    const nowIso = new Date(nowMs).toISOString();

    if (deviceFingerprintHash) {
      const existingMatch = devices.find(
        (d) =>
          String(d.fingerprint_hash || d.fingerprint_sha || '').toLowerCase() ===
          deviceFingerprintHash
      );

      const allowedJtis = candidates.map((l) => l.jti);
      if (existingMatch) {
        await options.db.upsertDevice({
          jti: activeLicense.jti,
          owner: user.id,
          fingerprintHash: deviceFingerprintHash,
          label: deviceLabel ?? existingMatch.label ?? null,
          nowIso,
          allowedJtis
        });
        devices = await options.db.listActiveDevicesByJti(activeLicense.jti);
      } else if (devices.length < maxSeats) {
        let upserted: AccountDeviceRow;
        try {
          upserted = await options.db.upsertDevice({
            jti: activeLicense.jti,
            owner: user.id,
            fingerprintHash: deviceFingerprintHash,
            label: deviceLabel,
            nowIso,
            allowedJtis
          });
        } catch (err) {
          if ((err as { code?: string })?.code === 'DEVICE_BOUND_OTHER_ACCOUNT') {
            return makeJson(
              {
                ok: false,
                error:
                  'This workstation fingerprint is already bound to another active SABOOT account. Unbind it from the previous account first or contact support.'
              },
              409,
              cors.headers,
              rlHeaders
            );
          }
          throw err;
        }
        devices = await options.db.listActiveDevicesByJti(activeLicense.jti);
        // Post-insert race check: if concurrent claims exceeded maxSeats, revoke overflow seat
        if (devices.length > maxSeats) {
          const allowedSlots = devices.slice(0, maxSeats);
          if (!allowedSlots.some((d) => d.id === upserted.id)) {
            await options.db.revokeDeviceById(upserted.id, nowIso);
            devices = await options.db.listActiveDevicesByJti(activeLicense.jti);
            return makeJson(
              {
                ok: true,
                status: 'seat_limit_exceeded',
                maxSeats,
                account: {
                  email: verifiedEmail,
                  plan: activeLicense.plan,
                  status: activeLicense.status,
                  expiresAt: activeLicense.expires_at,
                  seatsUsed: devices.length,
                  seatsTotal: maxSeats
                },
                token: null,
                devices: devices.map(sanitizeDeviceDto)
              },
              200,
              cors.headers,
              rlHeaders
            );
          }
        }
      } else {
        // Seats full: do NOT register overflow device and do NOT leak signed JWT
        return makeJson(
          {
            ok: true,
            status: 'seat_limit_exceeded',
            maxSeats,
            account: {
              email: verifiedEmail,
              plan: activeLicense.plan,
              status: activeLicense.status,
              expiresAt: activeLicense.expires_at,
              seatsUsed: devices.length,
              seatsTotal: maxSeats
            },
            token: null,
            devices: devices.map(sanitizeDeviceDto)
          },
          200,
          cors.headers,
          rlHeaders
        );
      }
    }

    return makeJson(
      {
        ok: true,
        status: 'valid',
        account: {
          email: verifiedEmail,
          plan: activeLicense.plan,
          status: activeLicense.status,
          expiresAt: activeLicense.expires_at,
          seatsUsed: devices.length,
          seatsTotal: maxSeats
        },
        // SECURITY: Never return signed JWT on GET /me; only return on POST /claim after seat verification.
        token: method === 'POST' ? (activeLicense.token ?? null) : null,
        devices: devices.map(sanitizeDeviceDto)
      },
      200,
      cors.headers,
      rlHeaders
    );
  }

  // ── DELETE /devices/:id ─────────────────────────────────────────────────
  const deleteMatch = path.match(/^\/devices\/([^/]+)$/);
  if (method === 'DELETE' && deleteMatch) {
    let deviceId: string;
    try {
      deviceId = decodeURIComponent(deleteMatch[1]).trim();
    } catch {
      return makeJson({ ok: false, error: 'Invalid device identifier' }, 400, cors.headers, rlHeaders);
    }
    if (!deviceId || deviceId.length > 128 || !/^[a-zA-Z0-9_-]+$/.test(deviceId)) {
      return makeJson({ ok: false, error: 'Invalid device identifier' }, 400, cors.headers, rlHeaders);
    }

    const device = await options.db.getDeviceById(deviceId);
    if (!device || device.revoked_at) {
      return makeJson({ ok: false, error: 'Device not found' }, 404, cors.headers, rlHeaders);
    }

    if (!customer) {
      return makeJson({ ok: false, error: 'Forbidden: device does not belong to your account' }, 403, cors.headers, rlHeaders);
    }

    const ownLicenses = await options.db.listCustomerLicenses({
      customerId: customer.id,
      ownerId: user.id
    });
    const owningLicense = ownLicenses.find(
      (lic) => device.license_jti && lic.jti === device.license_jti
    );
    if (!owningLicense) {
      return makeJson(
        { ok: false, error: 'Forbidden: device does not belong to your account' },
        403,
        cors.headers,
        rlHeaders
      );
    }

    await options.db.revokeDeviceById(deviceId, new Date(nowMs).toISOString());
    await options.db.insertAuditLog({
      license_id: owningLicense.id,
      jti: owningLicense.jti,
      event_type: 'account_license',
      action: 'self_service_device_unbind',
      details: {
        deviceId,
        label: device.label ?? null,
        actorAuthUserId: user.id
      }
    });

    return makeJson({ ok: true, unboundDeviceId: deviceId }, 200, cors.headers, rlHeaders);
  }

  return makeJson({ ok: false, error: 'Route not found' }, 404, cors.headers, rlHeaders);
}

/* SABOOT licensing engine — offline-verifiable ES256 license JWTs.
 *
 * Verification is strictly on-device: the payment webhook or admin script
 * signs a compact JWT with the issuer's P-256 private key; the app only ships
 * the PUBLIC JWK (src/lib/licenseKeys.ts) and validates locally. No account,
 * no server round-trip at activation time.
 *
 * Stable export contract (consumed by quota engine, paywall, settings):
 *   getLicenseState / useLicense / planHasFeature / getDeviceFingerprint /
 *   verifyAndActivateToken / deactivateLicense
 */

import { useLiveQuery } from 'dexie-react-hooks';
import { BRAND } from '../config/brand';
import { isFeatureEnabled } from '../config/featureFlags';
import {
  FEATURE_LABELS,
  FEATURE_REQUIRED_PLAN,
  PLAN_DISPLAY_NAMES,
  planMeetsFeatureTier
} from '../config/plans';
import { db } from '../db/schema';
import { getLicensePublicKey, LICENSE_ISSUER } from '../lib/licenseKeys';
import type {
  ActivationResult,
  LicensePlan,
  LicenseState,
  PlanFeature,
  PlanId,
  ProFeature,
  SubscriptionStatus
} from '../types';

export type { ActivationResult };

/** Thrown by service-layer guards when a caller invokes a feature above the active license tier. */
export class FeatureLockedError extends Error {
  readonly feature: PlanFeature;
  readonly requiredPlan: PlanId;

  constructor(feature: PlanFeature, requiredPlan: PlanId = FEATURE_REQUIRED_PLAN[feature]) {
    const label = FEATURE_LABELS[feature] ?? feature;
    const planName = PLAN_DISPLAY_NAMES[requiredPlan] ?? requiredPlan;
    super(`${label} requires ${planName}. Upgrade your plan to unlock this feature.`);
    this.name = 'FeatureLockedError';
    this.feature = feature;
    this.requiredPlan = requiredPlan;
  }
}

const FALLBACK: LicenseState = {
  plan: 'free',
  seats: 1,
  deviceFingerprint: '',
  boundDevices: []
};

export const CLOCK_ROLLBACK_CODE = 'CLOCK_ROLLBACK_DETECTED' as const;
const MONOTONIC_TS_KEY = 'saboot_monotonic_ts';
const CLOCK_DRIFT_TOLERANCE_MS = 15 * 60 * 1000;

/* In-memory cache ONLY — never trust localStorage['saboot_last_plan'] for unlocks. */
const PLAN_CACHE_KEY = BRAND.storageKeys.lastPlan;
const LEGACY_PLAN_CACHE_KEY = BRAND.storageKeys.legacyLastPlan;
let lastKnown: LicenseState | null = null;

function remember(state: LicenseState): void {
  lastKnown = state;
}

function clearStoredLicenseCache(): void {
  lastKnown = FALLBACK;
  try {
    localStorage.removeItem(PLAN_CACHE_KEY);
    localStorage.removeItem(LEGACY_PLAN_CACHE_KEY);
  } catch {
    /* private mode etc. */
  }
}

export function checkMonotonicClock(storedLastSeenAt?: number): {
  now: number;
  effectiveNow: number;
  rolledBack: boolean;
  highWater: number;
} {
  const now = Date.now();
  let lsTs = 0;
  try {
    const raw = localStorage.getItem(MONOTONIC_TS_KEY);
    const parsed = raw ? Number(raw) : 0;
    if (Number.isFinite(parsed) && parsed > 0) lsTs = parsed;
  } catch {
    /* private mode etc. */
  }
  const dbTs =
    typeof storedLastSeenAt === 'number' && Number.isFinite(storedLastSeenAt) && storedLastSeenAt > 0
      ? storedLastSeenAt
      : 0;
  const highWater = Math.max(lsTs, dbTs);
  const rolledBack = highWater > 0 && now + CLOCK_DRIFT_TOLERANCE_MS < highWater;
  const effectiveNow = rolledBack ? highWater : Math.max(now, highWater);
  if (!rolledBack && effectiveNow > lsTs) {
    try {
      localStorage.setItem(MONOTONIC_TS_KEY, String(effectiveNow));
    } catch {
      /* private mode etc. */
    }
  }
  return { now, effectiveNow, rolledBack, highWater: effectiveNow };
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

/* ── Device fingerprint ──────────────────────────────────────────────── */

/** Reads the GPU renderer/vendor strings via the (vendor-prefixed) debug extension. */
function readWebglInfo(): { renderer: string; vendor: string } {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl');
    if (!gl) return { renderer: 'no-webgl', vendor: 'no-webgl' };
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = dbg
      ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL))
      : String(gl.getParameter(gl.RENDERER));
    const vendor = dbg
      ? String(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL))
      : String(gl.getParameter(gl.VENDOR));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return { renderer, vendor };
  } catch {
    return { renderer: 'no-webgl', vendor: 'no-webgl' };
  }
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(input));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Deterministic non-crypto digest for insecure contexts (http:// LAN deploys). */
function fnv1aHex(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `fnv-${h.toString(16).padStart(8, '0')}-${input.length.toString(16)}`;
}

/** Stable per-workstation identity — same machine, same value across sessions. */
async function computeDeviceFingerprint(): Promise<string> {
  const gl = readWebglInfo();
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC';
  const parts = [
    gl.renderer,
    gl.vendor,
    String(navigator.hardwareConcurrency ?? 'unknown'),
    `${screen.width}x${screen.height}x${screen.colorDepth}`,
    navigator.platform || 'unknown-platform',
    tz
  ];
  const raw = parts.join('|');
  if (crypto?.subtle) return sha256Hex(raw);
  return fnv1aHex(raw); // last-resort fallback, still stable per workstation
}

let fingerprintCache: string | null = null;
let fingerprintPromise: Promise<string> | null = null;

export async function getDeviceFingerprint(): Promise<string> {
  if (fingerprintCache !== null) return fingerprintCache;
  fingerprintPromise ??= computeDeviceFingerprint()
    .then((fp) => {
      fingerprintCache = fp;
      return fp;
    })
    .catch((err) => {
      fingerprintPromise = null;
      throw err;
    });
  return fingerprintPromise;
}

/* ── JWT primitives ──────────────────────────────────────────────────── */

interface LicenseJwtHeader {
  alg?: unknown;
  kid?: unknown;
  typ?: unknown;
}

interface LicenseJwtPayload {
  iss?: unknown;
  sub?: unknown;
  cid?: unknown;
  plan?: unknown;
  seats?: unknown;
  fp?: unknown;
  devices?: unknown;
  maxDevices?: unknown;
  name?: unknown;
  iat?: unknown;
  exp?: unknown;
  jti?: unknown;
  subscriptionId?: unknown;
  sub_id?: unknown;
  subscriptionStatus?: unknown;
  renewsAt?: unknown;
  current_end?: unknown;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Base64URL → bytes (accepts missing padding and URL-safe alphabet). */
function base64UrlToBytes(s: string): Uint8Array<ArrayBuffer> {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

const FORBIDDEN_PROTO_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function parseJsonSegment(s: string, what: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(textDecoder.decode(base64UrlToBytes(s)));
  } catch {
    throw new Error(`Malformed license token ${what}`);
  }
  if (!isRecord(parsed)) throw new Error('Malformed license token');
  for (const key of Object.keys(parsed)) {
    if (FORBIDDEN_PROTO_KEYS.has(key)) throw new Error('Malformed license token');
  }
  return parsed;
}

const VALID_SUBSCRIPTION_STATUSES = new Set<SubscriptionStatus>([
  'active',
  'halted',
  'cancelled',
  'payment_failed',
  'expired',
  'revoked'
]);

/* ── Token verification + activation ─────────────────────────────────── */

const VALID_PLANS: PlanId[] = ['starter', 'claimradar', 'warehouse'];
export const MAX_IAT_FUTURE_SKEW_SEC = 5 * 60; // Reject tokens issued >5 min in the future

export interface ActivationOptions {
  /** If true, soft device binding allows moving an active license to this device. */
  moveDevice?: boolean;
}

/**
 * Verifies a compact ES256 license JWT entirely on-device and, when valid,
 * persists it as the active license in IndexedDB.
 *
 * Requirements:
 * - Offline ES256 verification using public JWK
 * - Token must contain valid plan, expiry, and customer ID
 * - Soft device binding allowing up to 2 devices per license with move option
 */
export async function verifyAndActivateToken(
  token: string,
  options?: ActivationOptions
): Promise<ActivationResult> {
  try {
    const parts = token.trim().split('.');
    if (parts.length !== 3 || parts.some((p) => p.length === 0)) {
      return { ok: false, error: 'Invalid license token', code: 'INVALID_TOKEN' };
    }
    const [h, p, s] = parts;

    let header: LicenseJwtHeader;
    let payload: LicenseJwtPayload;
    try {
      header = parseJsonSegment(h, 'header') as LicenseJwtHeader;
      payload = parseJsonSegment(p, 'payload') as LicenseJwtPayload;
    } catch {
      return { ok: false, error: 'Invalid license token', code: 'INVALID_TOKEN' };
    }

    // Header must come from our issuer keyring (strict alg + known kid lookup)
    const publicJwk = header.alg === 'ES256' ? getLicensePublicKey(header.kid) : null;
    if (!publicJwk) {
      return { ok: false, error: 'Invalid license token', code: 'INVALID_TOKEN' };
    }
    if (payload.iat !== undefined) {
      if (typeof payload.iat !== 'number' || !Number.isFinite(payload.iat)) {
        return { ok: false, error: 'Invalid license token', code: 'INVALID_TOKEN' };
      }
      if (payload.iat > Date.now() / 1000 + MAX_IAT_FUTURE_SKEW_SEC) {
        return { ok: false, error: 'Invalid license token: issue time in future', code: 'INVALID_TOKEN' };
      }
    }
    if (payload.iss !== LICENSE_ISSUER && payload.iss !== BRAND.legacyLicenseIssuer) {
      return {
        ok: false,
        error: 'Invalid license token: wrong issuer',
        code: 'WRONG_ISSUER'
      };
    }
    if (typeof payload.plan !== 'string' || !VALID_PLANS.includes(payload.plan as PlanId)) {
      return {
        ok: false,
        error: 'Invalid license token: unknown plan',
        code: 'WRONG_PLAN'
      };
    }
    const plan = payload.plan as PlanId;

    // Customer ID requirement (cid or sub)
    const customerId =
      (typeof payload.cid === 'string' && payload.cid.trim()) ||
      (typeof payload.sub === 'string' && payload.sub.trim());
    if (!customerId) {
      return {
        ok: false,
        error: 'Invalid license token: missing customer id',
        code: 'MISSING_CUSTOMER_ID'
      };
    }

    // Expiry (seconds → must still be in the future)
    if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) {
      return { ok: false, error: 'Invalid license token', code: 'INVALID_TOKEN' };
    }
    if (payload.exp <= Date.now() / 1000) {
      return { ok: false, error: 'Expired license token', code: 'EXPIRED' };
    }

    // Cryptographic proof — raw r||s WebCrypto signature over `header.payload`
    const key = await crypto.subtle.importKey(
      'jwk',
      publicJwk,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify']
    );
    const valid = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      key,
      base64UrlToBytes(s),
      textEncoder.encode(`${h}.${p}`)
    );
    if (!valid) {
      return { ok: false, error: 'Invalid signature', code: 'INVALID_SIGNATURE' };
    }

    const deviceFingerprint = await getDeviceFingerprint();

    // Check token-embedded device binding (if present)
    let tokenDevices: string[] = [];
    if (Array.isArray(payload.devices)) {
      tokenDevices = payload.devices.filter(
        (d): d is string => typeof d === 'string' && d.length > 0
      );
    } else if (typeof payload.fp === 'string' && payload.fp.length > 0) {
      tokenDevices = [payload.fp];
    }

    if (tokenDevices.length > 0 && !tokenDevices.includes(deviceFingerprint)) {
      if (!options?.moveDevice) {
        return {
          ok: false,
          error: 'This token is bound to a different workstation',
          code: 'DEVICE_MISMATCH',
          canMove: true
        };
      }
    }

    // Soft device binding: allow up to maxDevices (default 2)
    const maxDevices =
      typeof payload.maxDevices === 'number' && payload.maxDevices >= 1
        ? Math.floor(payload.maxDevices)
        : 2;

    const existing = await getLicenseState();
    let boundDevices: string[] = [];
    if (existing.token === token || existing.customerId === customerId) {
      boundDevices = Array.isArray(existing.boundDevices)
        ? [...existing.boundDevices]
        : existing.deviceFingerprint
          ? [existing.deviceFingerprint]
          : [];
    }

    if (!boundDevices.includes(deviceFingerprint)) {
      if (boundDevices.length >= maxDevices) {
        if (!options?.moveDevice) {
          return {
            ok: false,
            error: `License device limit reached (max ${maxDevices} devices)`,
            code: 'DEVICE_MISMATCH',
            canMove: true
          };
        }
        // Move license: replace the oldest device entry with the current device
        boundDevices = [
          ...boundDevices.slice(boundDevices.length - (maxDevices - 1)),
          deviceFingerprint
        ];
      } else {
        boundDevices.push(deviceFingerprint);
      }
    }

    const seats =
      typeof payload.seats === 'number' && Number.isFinite(payload.seats) && payload.seats >= 1
        ? Math.floor(payload.seats)
        : plan === 'warehouse'
          ? 3
          : 1;
    const licenseeName = typeof payload.name === 'string' ? payload.name : undefined;

    const subscriptionId =
      typeof payload.subscriptionId === 'string'
        ? payload.subscriptionId
        : typeof payload.sub_id === 'string'
          ? payload.sub_id
          : undefined;

    const renewsAt =
      typeof payload.renewsAt === 'number'
        ? payload.renewsAt * 1000
        : typeof payload.current_end === 'number'
          ? payload.current_end * 1000
          : null;

    let subscriptionStatus: SubscriptionStatus | undefined =
      typeof payload.subscriptionStatus === 'string' &&
      VALID_SUBSCRIPTION_STATUSES.has(payload.subscriptionStatus as SubscriptionStatus)
        ? (payload.subscriptionStatus as SubscriptionStatus)
        : undefined;
    if (!subscriptionStatus) {
      subscriptionStatus = payload.exp * 1000 > Date.now() ? 'active' : 'expired';
    }

    const state: LicenseState = {
      plan,
      seats,
      deviceFingerprint,
      boundDevices,
      customerId,
      subscriptionId,
      subscriptionStatus,
      renewsAt,
      activatedAt: Date.now(),
      lastSeenAt: Date.now(),
      expiresAt: payload.exp * 1000,
      token,
      jti: typeof payload.jti === 'string' ? payload.jti.trim() : undefined,
      lastSyncedAt: Date.now(),
      revocationReason: undefined,
      licenseeName
    };
    await db.license_state.put({ key: 'active', value: state });
    remember(state);
    return { ok: true };
  } catch {
    return { ok: false, error: 'Invalid license token', code: 'INVALID_TOKEN' };
  }
}

/* ── Plan / state helpers (unchanged contract) ───────────────────────── */

export async function getLicenseState(): Promise<LicenseState> {
  const row = await db.license_state.get('active');
  const raw = row?.value;
  if (!raw) {
    clearStoredLicenseCache();
    return FALLBACK;
  }

  const clock = checkMonotonicClock(raw.lastSeenAt);

  if (import.meta.env.DEV && raw.demo && !raw.token) {
    const expired = Boolean(raw.expiresAt && clock.effectiveNow > raw.expiresAt);
    const demoState: LicenseState = expired
      ? { ...FALLBACK, subscriptionStatus: 'expired', lastSeenAt: clock.highWater, clockRollbackDetected: clock.rolledBack }
      : { ...raw, lastSeenAt: clock.highWater, clockRollbackDetected: clock.rolledBack };
    remember(demoState);
    return demoState;
  }

  if (raw.plan === 'free' && !raw.token) {
    if (raw.subscriptionStatus === 'revoked') {
      const revokedState: LicenseState = {
        ...FALLBACK,
        deviceFingerprint: raw.deviceFingerprint ?? '',
        boundDevices: raw.boundDevices ?? [],
        subscriptionStatus: 'revoked',
        revocationReason: raw.revocationReason,
        lastSyncedAt: raw.lastSyncedAt,
        lastSyncAttemptAt: raw.lastSyncAttemptAt
      };
      remember(revokedState);
      return revokedState;
    }
    clearStoredLicenseCache();
    return FALLBACK;
  }

  if (clock.rolledBack) {
    const blocked: LicenseState = {
      ...FALLBACK,
      expiresAt: raw.expiresAt ?? null,
      subscriptionStatus: 'expired',
      lastSeenAt: clock.highWater,
      clockRollbackDetected: true
    };
    remember(blocked);
    return blocked;
  }

  const isExpired = Boolean(raw.expiresAt && clock.effectiveNow > raw.expiresAt);
  if (isExpired) {
    const expiredState: LicenseState = {
      ...FALLBACK,
      expiresAt: raw.expiresAt ?? null,
      subscriptionStatus: 'expired',
      lastSeenAt: clock.highWater,
      clockRollbackDetected: false
    };
    remember(expiredState);
    return expiredState;
  }

  const valid = await verifyStoredTokenSignature(raw, clock.effectiveNow);
  if (!valid) {
    // Tampered IndexedDB row without valid ES256 signature — fail closed and purge.
    await db.license_state.delete('active');
    clearStoredLicenseCache();
    return FALLBACK;
  }

  const verifiedState: LicenseState = {
    ...raw,
    lastSeenAt: clock.highWater,
    clockRollbackDetected: false
  };
  remember(verifiedState);
  return verifiedState;
}

export function useLicense(): LicenseState {
  return useLiveQuery(async () => getLicenseState(), [], lastKnown ?? FALLBACK) ?? FALLBACK;
}

export function planHasFeature(plan: LicensePlan, feature: ProFeature): boolean {
  if (lastKnown?.clockRollbackDetected) {
    return false;
  }
  if (lastKnown?.expiresAt && Date.now() > lastKnown.expiresAt) {
    return false; // Expired, features limited!
  }
  if (lastKnown?.subscriptionStatus === 'revoked' || lastKnown?.subscriptionStatus === 'expired') {
    return false; // Expired, features limited!
  }
  return planMeetsFeatureTier(plan, feature);
}

/**
 * Re-verifies an active ES256 license JWT directly against the embedded public JWK.
 * Fails closed (`false`) if missing, malformed, expired, wrong plan/issuer, or tampered.
 */
async function verifyStoredTokenSignature(
  state: LicenseState,
  effectiveNowMs: number = Date.now()
): Promise<boolean> {
  if (state.plan === 'free') return false;
  if (!state.token || typeof state.token !== 'string') return false;
  try {
    const parts = state.token.trim().split('.');
    if (parts.length !== 3 || parts.some((p) => p.length === 0)) return false;
    const [h, p, s] = parts;
    const header = parseJsonSegment(h, 'header') as LicenseJwtHeader;
    const payload = parseJsonSegment(p, 'payload') as LicenseJwtPayload;
    const publicJwk = header.alg === 'ES256' ? getLicensePublicKey(header.kid) : null;
    if (!publicJwk) {
      return false;
    }
    if (payload.iss !== LICENSE_ISSUER && payload.iss !== BRAND.legacyLicenseIssuer) return false;
    if (payload.plan !== state.plan) return false;
    if (payload.iat !== undefined) {
      if (typeof payload.iat !== 'number' || !Number.isFinite(payload.iat)) return false;
      if (payload.iat > effectiveNowMs / 1000 + MAX_IAT_FUTURE_SKEW_SEC) return false;
    }
    if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) return false;
    if (payload.exp <= effectiveNowMs / 1000) return false;
    const key = await crypto.subtle.importKey(
      'jwk',
      publicJwk,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify']
    );
    return await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      key,
      base64UrlToBytes(s),
      textEncoder.encode(`${h}.${p}`)
    );
  } catch {
    return false;
  }
}

/**
 * Service-layer entitlement guard. Cryptographically verifies the active ES256
 * license token and throws `FeatureLockedError` (failing closed) when the active
 * license does not unlock `feature`.
 */
export async function assertPlanFeature(
  feature: PlanFeature,
  opts?: { onLocked?: (err: FeatureLockedError) => void }
): Promise<void> {
  const requiredPlan = FEATURE_REQUIRED_PLAN[feature];
  const state = await getLicenseState();

  const expired =
    Boolean(state.clockRollbackDetected) ||
    Boolean(state.expiresAt && Date.now() > state.expiresAt) ||
    state.subscriptionStatus === 'expired' ||
    state.subscriptionStatus === 'revoked';

  let effectivePlan: LicensePlan = 'free';
  if (!expired && state.plan !== 'free') {
    const isValid =
      state.demo && import.meta.env.DEV
        ? true
        : await verifyStoredTokenSignature(state);
    if (isValid) effectivePlan = state.plan;
  }

  if (!planMeetsFeatureTier(effectivePlan, feature)) {
    const err = new FeatureLockedError(feature, requiredPlan);
    opts?.onLocked?.(err);
    throw err;
  }
}

// Re-verify license state whenever the browser tab regains focus.
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('focus', () => {
    void getLicenseState();
  });
}

/** Testing path — activates a plan locally with no payment and no signature. DEV ONLY. */
export const activateDemoPlan = import.meta.env.DEV
  ? async (plan: PlanId): Promise<void> => {
      const fp = await getDeviceFingerprint();
      const state: LicenseState = {
        plan,
        seats: plan === 'warehouse' ? 3 : 1,
        deviceFingerprint: fp,
        boundDevices: [fp],
        activatedAt: Date.now(),
        demo: true
      };
      await db.license_state.put({
        key: 'active',
        value: state
      });
      remember(state);
    }
  : undefined;

export async function deactivateLicense(): Promise<void> {
  await db.license_state.delete('active');
  remember(FALLBACK);
}

/* ── Privacy-preserving background license sync ──────────────────────── */

export const LICENSE_SYNC_INTERVAL_MS = 24 * 60 * 60 * 1000; // Check at most once per 24h
export const LICENSE_SYNC_OFFLINE_GRACE_MS = 7 * 24 * 60 * 60 * 1000; // 7-day offline grace period
export const APP_VERSION = '1.0.0';

export function resolveLicenseSyncEndpoint(
  env: Record<string, string | undefined> = (typeof import.meta !== 'undefined' &&
    (import.meta.env as unknown as Record<string, string | undefined>)) ||
    {}
): string | null {
  const explicit = env.VITE_LICENSE_SYNC_URL?.trim();
  if (
    explicit &&
    (explicit.startsWith('https://') || (explicit.startsWith('/') && !explicit.startsWith('//')))
  ) {
    return explicit;
  }
  const supaUrl = env.VITE_SUPABASE_URL?.trim().replace(/\/$/, '');
  if (supaUrl && supaUrl.startsWith('https://') && !supaUrl.includes('your-project-id')) {
    return `${supaUrl}/functions/v1/license-sync`;
  }
  return null;
}

export interface LicenseSyncResult {
  checked: boolean;
  status?: 'valid' | 'revoked' | 'updated' | 'seat_limit_exceeded' | 'offline_grace' | 'skipped';
  reason?: string;
  maxSeats?: number;
  abuseFlagged?: boolean;
}

function extractJtiFromToken(token?: string): string | undefined {
  if (!token) return undefined;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return undefined;
    const payload = parseJsonSegment(parts[1], 'payload');
    return typeof payload.jti === 'string' && payload.jti.trim() ? payload.jti.trim() : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Silently checks license revocation or admin-issued plan updates at most once
 * every 24h when online.
 *
 * Strictly zero seller data (Rule 4): sends ONLY
 * `{ jti, deviceFingerprintHash, appVersion }`.
 *
 * Offline resilience: preserves a 7-day offline grace period if unreachable.
 */
export async function syncLicenseIfDue(options?: {
  now?: number;
  force?: boolean;
  endpoint?: string | null;
  fetchImpl?: typeof fetch;
  onRevoked?: (reason: string) => void;
}): Promise<LicenseSyncResult> {
  if (!isFeatureEnabled('licenseSync')) {
    return { checked: false, status: 'skipped' };
  }
  const state = await getLicenseState();
  if (state.plan === 'free' || state.demo) {
    return { checked: false, status: 'skipped' };
  }
  const jti = state.jti || extractJtiFromToken(state.token);
  if (!jti) {
    return { checked: false, status: 'skipped' };
  }

  const now = options?.now ?? Date.now();
  if (
    !options?.force &&
    state.lastSyncAttemptAt &&
    now - state.lastSyncAttemptAt < LICENSE_SYNC_INTERVAL_MS
  ) {
    return { checked: false, status: 'skipped' };
  }

  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
  const endpoint = options?.endpoint !== undefined ? options.endpoint : resolveLicenseSyncEndpoint();
  if (!isOnline || !endpoint) {
    // Offline grace: never interrupt warehouse operations during outages
    return { checked: false, status: 'offline_grace' };
  }

  const rawFp = state.deviceFingerprint || (await getDeviceFingerprint());
  const deviceFingerprintHash = /^[a-fA-F0-9]{64}$/.test(rawFp)
    ? rawFp.toLowerCase()
    : await sha256Hex(rawFp);

  const fetchFn = options?.fetchImpl ?? globalThis.fetch;
  if (typeof fetchFn !== 'function') {
    return { checked: false, status: 'offline_grace' };
  }

  const attemptState: LicenseState = { ...state, jti, lastSyncAttemptAt: now };
  await db.license_state.put({ key: 'active', value: attemptState });
  remember(attemptState);

  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
    const timer = controller ? setTimeout(() => controller.abort(), 5000) : undefined;
    let res: Response;
    try {
      res = await fetchFn(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jti,
          deviceFingerprintHash,
          appVersion: APP_VERSION
        }),
        signal: controller?.signal
      });
    } finally {
      if (timer) clearTimeout(timer);
    }

    if (!res.ok) {
      return { checked: false, status: 'offline_grace' };
    }

    const parsed = await res.json();
    if (!isRecord(parsed)) {
      return { checked: false, status: 'offline_grace' };
    }
    const body = parsed as {
      status?: unknown;
      reason?: unknown;
      updatedToken?: unknown;
      maxSeats?: unknown;
      abuseFlagged?: unknown;
      checkedAt?: unknown;
    };

    // Sanity-check integrity metadata when provided by the server
    if (body.checkedAt !== undefined) {
      if (
        typeof body.checkedAt !== 'number' ||
        !Number.isFinite(body.checkedAt) ||
        body.checkedAt > now / 1000 + MAX_IAT_FUTURE_SKEW_SEC
      ) {
        return { checked: false, status: 'offline_grace' };
      }
    }

    if (body.status === 'seat_limit_exceeded') {
      const maxSeats =
        typeof body.maxSeats === 'number' && Number.isFinite(body.maxSeats) && body.maxSeats >= 1
          ? Math.floor(body.maxSeats)
          : state.seats;
      const abuseFlagged = body.abuseFlagged === true;
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(
          new CustomEvent('cp-license-seat-limit', { detail: { maxSeats, abuseFlagged } })
        );
      }
      return { checked: true, status: 'seat_limit_exceeded', maxSeats, abuseFlagged };
    }

    if (body.status === 'revoked') {
      const reason =
        typeof body.reason === 'string' && body.reason.trim()
          ? body.reason.trim()
          : 'License revoked or refunded';
      const downgraded: LicenseState = {
        plan: 'free',
        seats: 1,
        deviceFingerprint: state.deviceFingerprint,
        boundDevices: state.boundDevices ?? [],
        subscriptionStatus: 'revoked',
        revocationReason: reason,
        lastSyncedAt: now,
        lastSyncAttemptAt: now
      };
      await db.license_state.put({ key: 'active', value: downgraded });
      remember(downgraded);
      options?.onRevoked?.(reason);
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new CustomEvent('cp-license-revoked', { detail: { reason } }));
      }
      return { checked: true, status: 'revoked', reason };
    }

    if (body.status === 'valid') {
      if (
        typeof body.updatedToken === 'string' &&
        body.updatedToken.trim() &&
        body.updatedToken.trim() !== state.token
      ) {
        const activation = await verifyAndActivateToken(body.updatedToken.trim(), {
          moveDevice: true
        });
        if (activation.ok) {
          return { checked: true, status: 'updated' };
        }
      }
      const serverCheckedMs =
        typeof body.checkedAt === 'number' && Number.isFinite(body.checkedAt) && body.checkedAt > 0
          ? Math.floor(body.checkedAt * 1000)
          : null;
      if (serverCheckedMs !== null) {
        try {
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem(MONOTONIC_TS_KEY, String(serverCheckedMs));
          }
        } catch {
          /* ignore */
        }
      }
      const syncedState: LicenseState = {
        ...attemptState,
        lastSyncedAt: serverCheckedMs ?? now,
        ...(serverCheckedMs !== null ? { lastSeenAt: serverCheckedMs } : {})
      };
      await db.license_state.put({ key: 'active', value: syncedState });
      remember(syncedState);
      return { checked: true, status: 'valid' };
    }

    return { checked: false, status: 'offline_grace' };
  } catch {
    return { checked: false, status: 'offline_grace' };
  }
}

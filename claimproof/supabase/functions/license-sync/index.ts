// ═══════════════════════════════════════════════════════════════════════
// SABOOT.in — Privacy-Preserving License Sync Edge Function
// Accepts ONLY { jti, deviceFingerprintHash, appVersion }.
// Strictly ZERO AWBs, orders, SKUs, videos, or seller PII (Rule 4).
// ═══════════════════════════════════════════════════════════════════════

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  BASE_SECURITY_HEADERS,
  BoundedSlidingWindowRateLimiter,
  buildRateLimitHeaders,
  checkDistributedRateLimit,
  extractClientIp,
  hashRateLimitKey,
  resolveAllowedOrigin
} from '../_shared/security.ts';
import {
  MAX_SYNC_BODY_BYTES,
  processLicenseSync,
  validateLicenseSyncPayload,
  type LicenseSyncDbAdapter
} from './pure.ts';

// 10 req/hr per device + 30 req/hr per IP (persistent sliding window in cp_rate_limits)
const IP_RATE_LIMIT_MAX = 30;
const DEVICE_RATE_LIMIT_MAX = 10;
const RATE_LIMIT_WINDOW_SEC = 3600;

const ipFallbackLimiter = new BoundedSlidingWindowRateLimiter(
  IP_RATE_LIMIT_MAX,
  RATE_LIMIT_WINDOW_SEC * 1000
);
const deviceFallbackLimiter = new BoundedSlidingWindowRateLimiter(
  DEVICE_RATE_LIMIT_MAX,
  RATE_LIMIT_WINDOW_SEC * 1000
);

const json = (
  body: unknown,
  status = 200,
  corsHeaders: Record<string, string> = {},
  extraHeaders: Record<string, string> = {}
) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...BASE_SECURITY_HEADERS,
      ...corsHeaders,
      ...extraHeaders,
      'Content-Type': 'application/json'
    }
  });

Deno.serve(async (req: Request): Promise<Response> => {
  const cors = resolveAllowedOrigin(
    req.headers.get('origin'),
    Deno.env.get('APP_ALLOWED_ORIGINS') ?? '',
    'content-type',
    'POST, OPTIONS'
  );
  if (!cors.allowed) {
    return json({ error: 'Origin not allowed' }, 403);
  }
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { ...BASE_SECURITY_HEADERS, ...cors.headers } });
  }
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, cors.headers);

  const declaredLength = Number(req.headers.get('content-length') ?? '0');
  if (Number.isFinite(declaredLength) && declaredLength > MAX_SYNC_BODY_BYTES) {
    return json({ error: 'Payload too large' }, 413, cors.headers);
  }

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    // 1. Per-IP distributed hourly rate limit BEFORE reading body / querying license rows
    const ipKey = await hashRateLimitKey('sync_ip_hr', extractClientIp(req));
    const ipLimit = await checkDistributedRateLimit(supabase, {
      hashedKey: ipKey,
      maxRequests: IP_RATE_LIMIT_MAX,
      windowSeconds: RATE_LIMIT_WINDOW_SEC,
      fallbackLimiter: ipFallbackLimiter
    });
    const ipHeaders = buildRateLimitHeaders(ipLimit);
    if (!ipLimit.allowed) {
      return json(
        { error: 'Too many requests. Please wait before retrying.' },
        429,
        cors.headers,
        ipHeaders
      );
    }

    const raw = await req.text();
    if (new TextEncoder().encode(raw).byteLength > MAX_SYNC_BODY_BYTES) {
      return json({ error: 'Payload too large' }, 413, cors.headers, ipHeaders);
    }

    // 2. Per-device (jti + fingerprint) distributed hourly rate limit (10 req/hr)
    try {
      const parsed = validateLicenseSyncPayload(JSON.parse(raw));
      if (parsed.ok) {
        const deviceKey = await hashRateLimitKey(
          'sync_dev_hr',
          `${parsed.data.jti}:${parsed.data.deviceFingerprintHash}`
        );
        const deviceLimit = await checkDistributedRateLimit(supabase, {
          hashedKey: deviceKey,
          maxRequests: DEVICE_RATE_LIMIT_MAX,
          windowSeconds: RATE_LIMIT_WINDOW_SEC,
          fallbackLimiter: deviceFallbackLimiter
        });
        if (!deviceLimit.allowed) {
          return json(
            { error: 'Too many license checks. Please wait before retrying.' },
            429,
            cors.headers,
            buildRateLimitHeaders(deviceLimit)
          );
        }
      }
    } catch {
      // Malformed JSON handled cleanly by processLicenseSync below
    }

    const dbAdapter: LicenseSyncDbAdapter = {
      async findRevocation(jti: string) {
        const { data, error } = await supabase
          .from('cp_revocations')
          .select('reason')
          .eq('jti', jti)
          .maybeSingle();
        if (error) throw error;
        return data;
      },
      async findLicenseByJti(jti: string) {
        const { data, error } = await supabase
          .from('cp_licenses')
          .select('id, plan, status, seats, max_seats, token, revocation_reason, abuse_flagged')
          .eq('jti', jti)
          .maybeSingle();
        if (error) throw error;
        return data;
      },
      async registerAndListRecentDevices(jti, deviceFingerprintHash, sinceIso) {
        const nowIso = new Date().toISOString();
        const { error: upsertErr } = await supabase.from('cp_devices').upsert(
          {
            fingerprint_sha: deviceFingerprintHash,
            fingerprint_hash: deviceFingerprintHash,
            license_jti: jti,
            last_seen_at: nowIso
          },
          { onConflict: 'fingerprint_sha' }
        );
        if (upsertErr) throw upsertErr;

        const { data, error } = await supabase
          .from('cp_devices')
          .select('fingerprint_hash, fingerprint_sha')
          .eq('license_jti', jti)
          .gte('last_seen_at', sinceIso);
        if (error) throw error;
        return (data ?? [])
          .map((row) => String(row.fingerprint_hash || row.fingerprint_sha || ''))
          .filter(Boolean);
      },
      async flagLicenseAbuse(jti, reason, flaggedAtIso) {
        await supabase
          .from('cp_licenses')
          .update({
            abuse_flagged: true,
            abuse_reason: reason,
            abuse_flagged_at: flaggedAtIso
          })
          .eq('jti', jti);
        await supabase.from('cp_license_audit_log').insert({
          jti,
          event_type: 'license_sync',
          action: 'abuse_flagged',
          details: { reason }
        });
      }
    };

    const result = await processLicenseSync(raw, dbAdapter);
    return json(result.body, result.httpStatus, cors.headers, ipHeaders);
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Unknown error';
    console.error(`[license-sync] Error: ${message}`);
    return json({ error: 'Internal server error' }, 500, cors.headers);
  }
});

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

const IP_RATE_LIMIT_MAX = 30;
const JTI_RATE_LIMIT_MAX = 15;
const RATE_LIMIT_WINDOW_SEC = 60;

const ipFallbackLimiter = new BoundedSlidingWindowRateLimiter(
  IP_RATE_LIMIT_MAX,
  RATE_LIMIT_WINDOW_SEC * 1000
);
const jtiFallbackLimiter = new BoundedSlidingWindowRateLimiter(
  JTI_RATE_LIMIT_MAX,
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

    // 1. Per-IP distributed rate limit BEFORE reading full payload / querying tables
    const ipKey = await hashRateLimitKey('sync_ip', extractClientIp(req));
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

    // 2. Per-JTI distributed rate limit (prevents hammering a single license key)
    try {
      const parsed = validateLicenseSyncPayload(JSON.parse(raw));
      if (parsed.ok) {
        const jtiKey = await hashRateLimitKey('sync_jti', parsed.data.jti);
        const jtiLimit = await checkDistributedRateLimit(supabase, {
          hashedKey: jtiKey,
          maxRequests: JTI_RATE_LIMIT_MAX,
          windowSeconds: RATE_LIMIT_WINDOW_SEC,
          fallbackLimiter: jtiFallbackLimiter
        });
        if (!jtiLimit.allowed) {
          return json(
            { error: 'Too many license checks. Please wait before retrying.' },
            429,
            cors.headers,
            buildRateLimitHeaders(jtiLimit)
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
          .select('id, status, token, revocation_reason')
          .eq('jti', jti)
          .maybeSingle();
        if (error) throw error;
        return data;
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

// ═══════════════════════════════════════════════════════════════════════
// SABOOT.in — Shared Edge Function Security & Rate-Limiting Utilities
// Compatible with both Deno (Supabase Edge Functions) and Node.js / Vitest.
// Zero external dependencies; uses standard WebCrypto APIs only.
// ═══════════════════════════════════════════════════════════════════════

export const BASE_SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-site',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Cache-Control': 'no-store'
};

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSec: number;
  source: 'db' | 'memory';
}

export interface RateLimitRpcClient {
  rpc(
    fn: string,
    params: Record<string, unknown>
  ): Promise<{ data: unknown; error: { message?: string } | null }>;
}

/**
 * Extracts the first plausible client IP from common proxy headers.
 * Never trusts arbitrarily long spoofed header payloads.
 */
export function extractClientIp(req: Request): string {
  const candidates = [
    req.headers.get('cf-connecting-ip'),
    req.headers.get('x-real-ip'),
    req.headers.get('x-forwarded-for')?.split(',')[0]
  ];
  for (const raw of candidates) {
    const token = raw?.trim() ?? '';
    if (!token || token.length > 64) continue;
    if (/^[a-fA-F0-9:.]+$/.test(token)) {
      return token;
    }
  }
  return 'unknown';
}

/**
 * Hashes rate-limit identifiers (IP, JTI, user ID) with SHA-256 so raw PII
 * or client IP addresses are never stored in database rate-limit tables.
 */
export async function hashRateLimitKey(scope: string, rawIdentifier: string): Promise<string> {
  const cleanScope = scope.replace(/[^a-z0-9_-]/gi, '').slice(0, 24) || 'rl';
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`${cleanScope}:${rawIdentifier}`)
  );
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${cleanScope}:${hex}`;
}

/**
 * Bounded in-memory sliding-window rate limiter.
 * Evicts expired buckets and caps total map size to prevent OOM DoS attacks.
 */
export class BoundedSlidingWindowRateLimiter {
  private readonly buckets = new Map<string, number[]>();
  private lastPruneAt = 0;
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly maxBuckets: number;

  constructor(
    maxRequests: number = 60,
    windowMs: number = 60_000,
    maxBuckets: number = 10_000
  ) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.maxBuckets = maxBuckets;
  }

  get size(): number {
    return this.buckets.size;
  }

  private pruneExpired(nowMs: number): void {
    const cutoff = nowMs - this.windowMs;
    for (const [k, hits] of this.buckets.entries()) {
      const active = hits.filter((ts) => ts > cutoff);
      if (active.length === 0) {
        this.buckets.delete(k);
      } else {
        this.buckets.set(k, active);
      }
    }
    this.lastPruneAt = nowMs;
  }

  check(key: string, nowMs: number = Date.now()): RateLimitResult {
    if (nowMs - this.lastPruneAt >= this.windowMs || this.buckets.size >= this.maxBuckets) {
      this.pruneExpired(nowMs);
    }

    // If still at capacity (distributed flood of unique keys), evict oldest inserted key
    if (!this.buckets.has(key) && this.buckets.size >= this.maxBuckets) {
      const oldestKey = this.buckets.keys().next().value;
      if (oldestKey !== undefined) this.buckets.delete(oldestKey);
    }

    const cutoff = nowMs - this.windowMs;
    const active = (this.buckets.get(key) ?? []).filter((ts) => ts > cutoff);

    if (active.length >= this.maxRequests) {
      this.buckets.set(key, active);
      const oldestHit = active[0] ?? nowMs;
      const retryAfterSec = Math.max(1, Math.ceil((oldestHit + this.windowMs - nowMs) / 1000));
      return {
        allowed: false,
        limit: this.maxRequests,
        remaining: 0,
        retryAfterSec,
        source: 'memory'
      };
    }

    active.push(nowMs);
    this.buckets.set(key, active);
    return {
      allowed: true,
      limit: this.maxRequests,
      remaining: Math.max(0, this.maxRequests - active.length),
      retryAfterSec: 0,
      source: 'memory'
    };
  }
}

/**
 * Checks a distributed Postgres rate limit via `cp_check_rate_limit` RPC,
 * falling back cleanly to a bounded in-memory limiter if the DB RPC is absent
 * or temporarily unreachable.
 */
export async function checkDistributedRateLimit(
  client: RateLimitRpcClient | null,
  params: {
    hashedKey: string;
    maxRequests: number;
    windowSeconds: number;
    fallbackLimiter: BoundedSlidingWindowRateLimiter;
    nowMs?: number;
  }
): Promise<RateLimitResult> {
  if (client) {
    try {
      const { data, error } = await client.rpc('cp_check_rate_limit', {
        p_key: params.hashedKey,
        p_max_requests: params.maxRequests,
        p_window_seconds: params.windowSeconds
      });

      if (!error && Array.isArray(data) && data.length > 0) {
        const row = data[0] as {
          allowed?: boolean;
          remaining?: number;
          retry_after_seconds?: number;
        };
        return {
          allowed: Boolean(row.allowed),
          limit: params.maxRequests,
          remaining: Math.max(0, Number(row.remaining ?? 0)),
          retryAfterSec: Math.max(0, Number(row.retry_after_seconds ?? 0)),
          source: 'db'
        };
      }
      if (error) {
        console.warn('[rate-limit] RPC fallback to memory:', error.message ?? 'unknown');
      }
    } catch (err) {
      console.warn(
        '[rate-limit] RPC exception, falling back to memory:',
        err instanceof Error ? err.message : 'unknown'
      );
    }
  }

  return params.fallbackLimiter.check(params.hashedKey, params.nowMs);
}

/**
 * Builds standard HTTP rate-limit headers (RFC-aligned).
 */
export function buildRateLimitHeaders(result: RateLimitResult): Record<string, string> {
  const headers: Record<string, string> = {
    'X-RateLimit-Limit': String(result.limit),
    'X-RateLimit-Remaining': String(result.remaining)
  };
  if (!result.allowed && result.retryAfterSec > 0) {
    headers['Retry-After'] = String(result.retryAfterSec);
  }
  return headers;
}

const LOCALHOST_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

/**
 * Strict fail-closed CORS origin matcher supporting a comma-separated allowlist.
 * - Server-to-server requests with NO `Origin` header are always permitted.
 * - When `allowedOriginsCsv` is empty, browser origins are REFUSED unless
 *   `options.allowLocalhost === true` AND the origin is `localhost` / `127.0.0.1`.
 * - When configured, strictly rejects non-matching origins (never wildcard `*`).
 */
export function resolveAllowedOrigin(
  requestOrigin: string | null,
  allowedOriginsCsv: string,
  allowedHeaders: string,
  allowedMethods: string,
  options?: { allowLocalhost?: boolean }
): { allowed: boolean; headers: Record<string, string> } {
  const allowlist = allowedOriginsCsv
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter((s) => s.length > 0 && s !== '*');

  // Server-to-server requests with no Origin header pass CORS (e.g. webhooks)
  if (!requestOrigin) {
    return {
      allowed: true,
      headers: {
        'Access-Control-Allow-Headers': allowedHeaders,
        'Access-Control-Allow-Methods': allowedMethods,
        Vary: 'Origin'
      }
    };
  }

  const normalized = requestOrigin.trim().replace(/\/+$/, '');

  if (allowlist.length === 0) {
    if (options?.allowLocalhost && LOCALHOST_ORIGIN_RE.test(normalized)) {
      return {
        allowed: true,
        headers: {
          'Access-Control-Allow-Origin': normalized,
          'Access-Control-Allow-Headers': allowedHeaders,
          'Access-Control-Allow-Methods': allowedMethods,
          'Access-Control-Max-Age': '600',
          Vary: 'Origin'
        }
      };
    }
    return { allowed: false, headers: {} };
  }

  if (!allowlist.includes(normalized)) {
    return { allowed: false, headers: {} };
  }

  return {
    allowed: true,
    headers: {
      'Access-Control-Allow-Origin': normalized,
      'Access-Control-Allow-Headers': allowedHeaders,
      'Access-Control-Allow-Methods': allowedMethods,
      'Access-Control-Max-Age': '600',
      Vary: 'Origin'
    }
  };
}

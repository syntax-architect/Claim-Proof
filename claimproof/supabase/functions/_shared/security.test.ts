import { describe, expect, it } from 'vitest';
import {
  BASE_SECURITY_HEADERS,
  BoundedSlidingWindowRateLimiter,
  buildRateLimitHeaders,
  checkDistributedRateLimit,
  extractClientIp,
  hashRateLimitKey,
  resolveAllowedOrigin
} from './security.ts';

describe('shared Edge security & distributed rate limiting', () => {
  it('sets hardened security headers including nosniff, DENY, no-referrer, and HSTS', () => {
    expect(BASE_SECURITY_HEADERS['X-Content-Type-Options']).toBe('nosniff');
    expect(BASE_SECURITY_HEADERS['X-Frame-Options']).toBe('DENY');
    expect(BASE_SECURITY_HEADERS['Referrer-Policy']).toBe('no-referrer');
    expect(BASE_SECURITY_HEADERS['Cache-Control']).toBe('no-store');
    expect(BASE_SECURITY_HEADERS['Strict-Transport-Security']).toContain('max-age=');
  });

  it('extracts valid client IP and rejects spoofed garbage', () => {
    const req1 = new Request('https://example.com', {
      headers: { 'x-forwarded-for': '203.0.113.10, 10.0.0.1' }
    });
    expect(extractClientIp(req1)).toBe('203.0.113.10');

    const reqBad = new Request('https://example.com', {
      headers: { 'x-forwarded-for': 'not-an-ip-injection<script>' }
    });
    expect(extractClientIp(reqBad)).toBe('unknown');
  });

  it('hashes rate-limit keys with SHA-256 so raw IPs/JTIs are never stored', async () => {
    const key = await hashRateLimitKey('sync_ip', '203.0.113.10');
    expect(key).toMatch(/^sync_ip:[a-f0-9]{64}$/);
    expect(key).not.toContain('203.0.113.10');
  });

  it('enforces sliding-window limits, computes Retry-After, and bounds bucket count', () => {
    const limiter = new BoundedSlidingWindowRateLimiter(2, 60_000, 3);
    const t0 = 1_700_000_000_000;

    expect(limiter.check('k1', t0)).toMatchObject({ allowed: true, remaining: 1 });
    expect(limiter.check('k1', t0 + 1000)).toMatchObject({ allowed: true, remaining: 0 });
    const blocked = limiter.check('k1', t0 + 2000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBe(58);

    const headers = buildRateLimitHeaders(blocked);
    expect(headers['X-RateLimit-Limit']).toBe('2');
    expect(headers['X-RateLimit-Remaining']).toBe('0');
    expect(headers['Retry-After']).toBe('58');

    // Fill past maxBuckets (3) and verify cap prevents unbounded memory growth
    limiter.check('k2', t0 + 3000);
    limiter.check('k3', t0 + 4000);
    limiter.check('k4', t0 + 5000);
    expect(limiter.size).toBeLessThanOrEqual(3);

    // After window passes, k1 is allowed again
    expect(limiter.check('k1', t0 + 61_000)).toMatchObject({ allowed: true, remaining: 1 });
  });

  it('uses Postgres RPC result when available and falls back cleanly on RPC error', async () => {
    const fallback = new BoundedSlidingWindowRateLimiter(5, 60_000);
    const dbOk = await checkDistributedRateLimit(
      {
        async rpc() {
          return { data: [{ allowed: false, remaining: 0, retry_after_seconds: 17 }], error: null };
        }
      },
      { hashedKey: 'k1', maxRequests: 5, windowSeconds: 60, fallbackLimiter: fallback }
    );
    expect(dbOk).toMatchObject({ allowed: false, retryAfterSec: 17, source: 'db' });

    const dbFail = await checkDistributedRateLimit(
      {
        async rpc() {
          return { data: null, error: { message: 'function missing' } };
        }
      },
      { hashedKey: 'k2', maxRequests: 5, windowSeconds: 60, fallbackLimiter: fallback }
    );
    expect(dbFail).toMatchObject({ allowed: true, source: 'memory' });
  });

  it('enforces strict CORS allowlist when APP_ALLOWED_ORIGINS is configured', () => {
    const allow = resolveAllowedOrigin(
      'https://saboot.in',
      'https://saboot.in,http://localhost:5173',
      'content-type',
      'POST, OPTIONS'
    );
    expect(allow.allowed).toBe(true);
    expect(allow.headers['Access-Control-Allow-Origin']).toBe('https://saboot.in');

    const deny = resolveAllowedOrigin(
      'https://evil.example',
      'https://saboot.in,http://localhost:5173',
      'content-type',
      'POST, OPTIONS'
    );
    expect(deny.allowed).toBe(false);
  });

  it('fails closed on browser origins when APP_ALLOWED_ORIGINS is empty', () => {
    // Browser origin MUST be refused when allowlist is empty
    const browserBlocked = resolveAllowedOrigin(
      'https://attacker.example',
      '',
      'content-type',
      'POST, OPTIONS'
    );
    expect(browserBlocked).toEqual({ allowed: false, headers: {} });

    // Localhost origin is also refused unless ALLOW_LOCALHOST_CORS=true is explicitly set
    const localhostBlocked = resolveAllowedOrigin(
      'http://localhost:5173',
      '',
      'content-type',
      'POST, OPTIONS'
    );
    expect(localhostBlocked).toEqual({ allowed: false, headers: {} });

    const localhostDev = resolveAllowedOrigin(
      'http://localhost:5173',
      '',
      'content-type',
      'POST, OPTIONS',
      { allowLocalhost: true }
    );
    expect(localhostDev.allowed).toBe(true);
    expect(localhostDev.headers['Access-Control-Allow-Origin']).toBe('http://localhost:5173');

    // Non-localhost origin stays refused even when allowLocalhost=true
    const nonLocalBlocked = resolveAllowedOrigin(
      'https://evil.example',
      '',
      'content-type',
      'POST, OPTIONS',
      { allowLocalhost: true }
    );
    expect(nonLocalBlocked).toEqual({ allowed: false, headers: {} });

    // Server-to-server requests (no Origin header) remain allowed for webhooks
    const s2s = resolveAllowedOrigin(null, '', 'content-type', 'POST, OPTIONS');
    expect(s2s.allowed).toBe(true);
    expect(s2s.headers['Access-Control-Allow-Origin']).toBeUndefined();
  });
});

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { getPaymentUrl } from '../config/plans';
import { sanitizeTelemetryEndpoint } from '../config/telemetryConfig';
import { getMerchantVpa } from '../lib/upi';
import {
  checkMonotonicClock,
  getLicenseState,
  verifyAndActivateToken
} from '../services/licenseService';
import * as licenseKeys from '../lib/licenseKeys';
import {
  addLabelsCropped,
  checkLabelQuota,
  checkRecordingQuota,
  getTodayUsage
} from '../lib/quota';
import { isAccountAuthConfigured } from '../services/accountAuthService';
import { db } from '../db/schema';
import { getRawPath, navigateTo, parseHash, type Route } from '../lib/router';
import { sanitizeAwb } from '../lib/vaultPaths';
import { ZipBuilder } from '../lib/zipBuilder';
import { recalculateClaimsForMarketplace } from '../services/claimEngine';
import { computeSha256 } from '../services/dataChannelTransfer';
import { exportClaimsToCSV } from '../services/ledgerService';
import { hashOperatorPin, verifyOperatorPin } from '../services/operatorService';
import {
  generatePairingToken,
  newRoomCode,
  parsePairingParams
} from '../services/phonePairing';
import {
  __recordedErrorReports,
  reportError,
  setTelemetryEnabled
} from '../services/telemetry';
import type { ClaimItem, OperatorProfile } from '../types';

describe('Security Hardening Regression Suite', () => {
  it('blocks path traversal and Windows reserved names in sanitizeAwb', () => {
    expect(sanitizeAwb('../../Windows/System32')).toBe('WindowsSystem32');
    expect(sanitizeAwb('CON')).toBe('AWB_CON');
    expect(sanitizeAwb('nul')).toBe('AWB_nul');
    expect(sanitizeAwb('COM1')).toBe('AWB_COM1');
    expect(sanitizeAwb('LPT9')).toBe('AWB_LPT9');
    expect(sanitizeAwb('///')).toBe('UNKNOWN_AWB');
    expect(sanitizeAwb('MSH-987654')).toBe('MSH-987654');
  });

  it('prevents Zip Slip path traversal and rejects empty paths in ZipBuilder', async () => {
    const zip = new ZipBuilder();
    zip.addFile('../../evil/payload.txt', 'safe');
    zip.addFile('C:\\Users\\admin\\file.txt', 'safe');
    const bytes = await zip.build();
    const text = new TextDecoder().decode(bytes);
    expect(text).not.toContain('../');
    expect(text).not.toContain('C:');
    expect(text).toContain('evil/payload.txt');
    expect(text).toContain('Users/admin/file.txt');

    expect(() => zip.addFile('../../', 'bad')).toThrow();
    expect(() => zip.addFile('...', 'bad')).not.toThrow();
  });

  it('uses 128-bit cryptographic tokens and 6-digit room codes', () => {
    const code = newRoomCode();
    expect(code).toMatch(/^[1-9]\d{5}$/);
    const t1 = generatePairingToken();
    const t2 = generatePairingToken();
    expect(t1).toMatch(/^[0-9a-f]{32}$/);
    expect(t2).toMatch(/^[0-9a-f]{32}$/);
    expect(t1).not.toBe(t2);
  });

  it('neutralizes spreadsheet formula injection in claims ledger CSV export', () => {
    const claims: ClaimItem[] = [
      {
        awb: 'AWB100',
        orderId: 'ORD100',
        marketplace: 'Meesho',
        courier: 'Valmo',
        sku: '=SUM(1,2)',
        qty: 1,
        flagReason: 'Damaged',
        notes: '+cmd|"calc"!A0',
        returnScanAt: Date.now(),
        deadlineAt: Date.now() + 72 * 3600_000,
        status: 'not_filed',
        amountClaimedPaise: 50000,
        amountRecoveredPaise: 0
      }
    ];
    const csv = exportClaimsToCSV(claims);
    expect(csv).toContain('"\'=SUM(1,2)"');
    expect(csv).toContain('"\'+cmd|""calc""!A0"');
  });

  it('hashes new operator PINs with PBKDF2-SHA256 while verifying legacy SHA-256 hashes', async () => {
    const salt = 'abcdef0123456789abcdef0123456789';
    const pbkdf2Hash = await hashOperatorPin('5824', salt);
    expect(pbkdf2Hash.startsWith('pbkdf2-v1$')).toBe(true);
    expect(pbkdf2Hash.length).toBe('pbkdf2-v1$'.length + 64);

    const modernProfile: OperatorProfile = {
      id: 1,
      name: 'Kiran',
      role: 'operator',
      pinSalt: salt,
      pinHash: pbkdf2Hash,
      active: true,
      createdAt: Date.now()
    };
    expect(await verifyOperatorPin(modernProfile, '5824')).toBe(true);
    expect(await verifyOperatorPin(modernProfile, '5825')).toBe(false);
    expect(await verifyOperatorPin(modernProfile, 'not-a-pin')).toBe(false);

    const legacyHash = await computeSha256(new TextEncoder().encode(`${salt}:4829`));
    const legacyProfile: OperatorProfile = { ...modernProfile, pinHash: legacyHash };
    expect(await verifyOperatorPin(legacyProfile, '4829')).toBe(true);
    expect(await verifyOperatorPin(legacyProfile, '0000')).toBe(false);
  });

  it('validates and rejects malformed pairing URL parameters', () => {
    const validToken = generatePairingToken();
    expect(parsePairingParams(`?room=482910&token=${validToken}`)).toEqual({
      room: '482910',
      token: validToken,
      valid: true
    });

    const injected = parsePairingParams('?room=<script>alert(1)</script>&token=bad!');
    expect(injected.valid).toBe(false);
    expect(injected.room).toBe('');
    expect(injected.token).toBe('');

    const shortRoom = parsePairingParams('?room=123');
    expect(shortRoom.valid).toBe(false);
    expect(shortRoom.room).toBe('');
  });

  it('sanitizes hash routing, blocks untrusted navigateTo, and caps getRawPath length', () => {
    expect(parseHash('#//evil.com')).toBe('not-found');
    expect(parseHash('#/../../etc/passwd')).toBe('not-found');
    expect(parseHash('#/javascript:alert(1)')).toBe('not-found');

    navigateTo('javascript:alert(1)' as Route);
    expect(window.location.hash).toBe('#/not-found');

    window.location.hash = `#/${'a'.repeat(500)}`;
    expect(getRawPath().length).toBeLessThanOrEqual(201);
    window.location.hash = '';
  });

  it('generates CSPRNG 32-hex event IDs in telemetry error reports', async () => {
    __recordedErrorReports.length = 0;
    await setTelemetryEnabled(true);
    try {
      await reportError(new Error('Synthetic test failure'));
      await reportError(new Error('Synthetic test failure 2'));
      expect(__recordedErrorReports).toHaveLength(2);
      const [first, second] = __recordedErrorReports;
      expect(first.event_id).toMatch(/^[0-9a-f]{32}$/);
      expect(second.event_id).toMatch(/^[0-9a-f]{32}$/);
      expect(first.event_id).not.toBe(second.event_id);
    } finally {
      await setTelemetryEnabled(false);
      __recordedErrorReports.length = 0;
    }
  });

  it('batches deadline updates in recalculateClaimsForMarketplace without N+1 writes', async () => {
    await db.claims.clear();
    const baseTime = 1_760_000_000_000;
    await db.claims.bulkAdd([
      {
        awb: 'BULK-1',
        orderId: 'O-1',
        marketplace: 'Meesho',
        courier: 'Valmo',
        sku: 'SKU-1',
        qty: 1,
        flagReason: 'Damaged',
        notes: '',
        returnScanAt: baseTime,
        deadlineAt: baseTime + 48 * 3_600_000,
        status: 'pending',
        amountClaimedPaise: 10_000,
        amountRecoveredPaise: 0
      },
      {
        awb: 'BULK-2',
        orderId: 'O-2',
        marketplace: 'Meesho',
        courier: 'Valmo',
        sku: 'SKU-2',
        qty: 1,
        flagReason: 'Damaged',
        notes: '',
        returnScanAt: baseTime,
        deadlineAt: baseTime + 48 * 3_600_000,
        status: 'prepared',
        amountClaimedPaise: 20_000,
        amountRecoveredPaise: 0
      }
    ]);

    const updated = await recalculateClaimsForMarketplace('Meesho', 72, 48);
    expect(updated).toBe(2);
    const rows = await db.claims.where('marketplace').equals('Meesho').toArray();
    for (const row of rows) {
      expect(row.deadlineAt).toBe(baseTime + 72 * 3_600_000);
      expect(row.notes).toContain('Window updated from 48h to 72h');
    }
  });

  it('ships valid custom 404 pages, redirects, and synced security headers', () => {
    const appDir = process.cwd();
    const repoRoot = resolve(appDir, '..');

    const app404 = readFileSync(resolve(appDir, 'public/404.html'), 'utf8');
    expect(app404).toContain('name="robots" content="noindex, nofollow"');
    expect(app404).toContain('href="/#/labels"');
    expect(app404).toContain('/404.js');

    const appRedirects = readFileSync(resolve(appDir, 'public/_redirects'), 'utf8');
    expect(appRedirects).toContain('/labels        /#/labels        302');
    expect(appRedirects).not.toContain('/* /index.html');

    const vercelConfig = JSON.parse(readFileSync(resolve(appDir, 'vercel.json'), 'utf8')) as {
      redirects: Array<{ source: string; destination: string }>;
      rewrites?: unknown[];
    };
    expect(vercelConfig.redirects.length).toBeGreaterThanOrEqual(15);
    expect(vercelConfig.rewrites).toBeUndefined();

    const site404Path = resolve(repoRoot, 'site/src/pages/404.astro');
    if (existsSync(site404Path)) {
      const site404 = readFileSync(site404Path, 'utf8');
      expect(site404).toContain('noindex');
    }

    const siteHeadersPath = resolve(repoRoot, 'site/public/_headers');
    if (existsSync(siteHeadersPath)) {
      const siteHeaders = readFileSync(siteHeadersPath, 'utf8');
      expect(siteHeaders).toContain('Cross-Origin-Opener-Policy: same-origin');
      expect(siteHeaders).toContain('X-Permitted-Cross-Domain-Policies: none');
      expect(siteHeaders).toContain('X-DNS-Prefetch-Control: off');
      expect(siteHeaders).toContain("form-action 'self'");
    }

    const siteRedirectsPath = resolve(repoRoot, 'site/public/_redirects');
    if (existsSync(siteRedirectsPath)) {
      const siteRedirects = readFileSync(siteRedirectsPath, 'utf8');
      expect(siteRedirects).toContain('/docs          /guides    301');
    }
  });

  it('restricts Vite client envPrefix strictly to VITE_ (never SUPABASE_ or NEXT_PUBLIC_)', () => {
    const viteConfig = readFileSync(resolve(process.cwd(), 'vite.config.ts'), 'utf8');
    const match = viteConfig.match(/envPrefix:\s*\[([^\]]*)\]/);
    expect(match).not.toBeNull();
    const list = match?.[1] ?? '';
    expect(list).toContain("'VITE_'");
    expect(list).not.toContain('SUPABASE_');
    expect(list).not.toContain('NEXT_PUBLIC_');
  });

  it('fails closed to free when IndexedDB license_state is tampered without a valid ES256 signature', async () => {
    await db.license_state.put({
      key: 'active',
      value: {
        plan: 'warehouse',
        seats: 3,
        deviceFingerprint: 'spoofed-fp',
        boundDevices: ['spoofed-fp'],
        expiresAt: Date.now() + 365 * 86_400_000,
        subscriptionStatus: 'active'
      }
    });

    const state = await getLicenseState();
    expect(state.plan).toBe('free');
    // Tampered row should be purged from IndexedDB
    expect(await db.license_state.get('active')).toBeUndefined();
  });

  it('detects OS clock rollback and prevents daily quota reset or expired license resurrection', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const future = new Date('2026-12-26T12:00:00Z').getTime();
      vi.setSystemTime(future);
      localStorage.removeItem('saboot_monotonic_ts');
      await db.usage_counters.clear();

      await addLabelsCropped(15);
      const beforeRollback = await getTodayUsage();
      expect(beforeRollback.labelsCropped).toBe(15);

      // Roll clock backward by 3 days
      vi.setSystemTime(future - 3 * 86_400_000);
      const clock = checkMonotonicClock(beforeRollback.lastSeenAt);
      expect(clock.rolledBack).toBe(true);

      const afterRollback = await getTodayUsage();
      expect(afterRollback.labelsCropped).toBe(15);
    } finally {
      vi.useRealTimers();
      localStorage.removeItem('saboot_monotonic_ts');
    }
  });

  it('rejects placeholder payment URLs, telemetry endpoints, and production UPI VPAs at runtime', () => {
    expect(
      getPaymentUrl('claimradar', 'annual', {
        VITE_PAYMENT_LINK: 'https://rzp.io/l/your_payment_link_placeholder'
      })
    ).toBeNull();
    expect(sanitizeTelemetryEndpoint('https://analytics.example.com/api/event')).toBe('');
    expect(sanitizeTelemetryEndpoint('https://o0.ingest.sentry.io/api/0000000/envelope/')).toBe('');
    expect(getMerchantVpa({ PROD: true, VITE_SABOOT_VPA: 'saboot@upi' })).toBe('');
    const legacyVpa = `${['claim', 'proof'].join('')}@upi`;
    expect(getMerchantVpa({ PROD: true, VITE_SABOOT_VPA: legacyVpa })).toBe('');
  });

  it('keeps app dist/ completely isolated from admin-api, super_admin, and admin.saboot.in', () => {
    const distDir = resolve(process.cwd(), 'dist');
    if (!existsSync(distDir)) {
      return;
    }
    const forbidden = ['admin-api', 'super_admin', 'admin.saboot.in'];
    const walk = (dir: string): string[] => {
      const files: string[] = [];
      for (const entry of readdirSync(dir)) {
        const full = join(dir, entry);
        if (statSync(full).isDirectory()) {
          files.push(...walk(full));
        } else if (/\.(js|mjs|css|html|json)$/i.test(entry)) {
          files.push(full);
        }
      }
      return files;
    };

    const hits: string[] = [];
    for (const file of walk(distDir)) {
      const content = readFileSync(file, 'utf8');
      for (const token of forbidden) {
        if (content.includes(token)) {
          hits.push(`${file} contains "${token}"`);
        }
      }
    }
    expect(hits).toEqual([]);
  });

  it('verifies multi-KID ES256 keyring rotation and rejects unknown or mismatched KIDs', async () => {
    const b64url = (input: string | Uint8Array): string => {
      const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
      let bin = '';
      for (const b of bytes) bin += String.fromCharCode(b);
      return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    };

    const signJwt = async (kid: string, privateKey: CryptoKey) => {
      const nowSec = Math.floor(Date.now() / 1000);
      const header = b64url(JSON.stringify({ alg: 'ES256', typ: 'JWT', kid }));
      const payload = b64url(
        JSON.stringify({
          iss: licenseKeys.LICENSE_ISSUER,
          sub: 'cust_keyring_test',
          cid: 'cust_keyring_test',
          plan: 'claimradar',
          seats: 1,
          iat: nowSec,
          exp: nowSec + 3600,
          jti: `jti_${kid}`
        })
      );
      const input = `${header}.${payload}`;
      const sig = await crypto.subtle.sign(
        { name: 'ECDSA', hash: 'SHA-256' },
        privateKey,
        new TextEncoder().encode(input)
      );
      return `${input}.${b64url(new Uint8Array(sig))}`;
    };

    const oldPair = await crypto.subtle.generateKey(
      { name: 'ECDSA', namedCurve: 'P-256' },
      true,
      ['sign', 'verify']
    );
    const newPair = await crypto.subtle.generateKey(
      { name: 'ECDSA', namedCurve: 'P-256' },
      true,
      ['sign', 'verify']
    );
    const oldPub = await crypto.subtle.exportKey('jwk', oldPair.publicKey);
    const newPub = await crypto.subtle.exportKey('jwk', newPair.publicKey);
    const testKeyring: Record<string, JsonWebKey> = {
      'saboot-old-1': oldPub,
      'saboot-prod-1': newPub
    };

    // Guard against prototype-chain lookup bypasses on the real helper
    expect(licenseKeys.getLicensePublicKey('__proto__', testKeyring)).toBeNull();
    expect(licenseKeys.getLicensePublicKey('toString', testKeyring)).toBeNull();
    expect(licenseKeys.getLicensePublicKey('unknown-kid', testKeyring)).toBeNull();

    const spy = vi
      .spyOn(licenseKeys, 'getLicensePublicKey')
      .mockImplementation((kid) =>
        typeof kid === 'string' && Object.prototype.hasOwnProperty.call(testKeyring, kid)
          ? testKeyring[kid]
          : null
      );

    try {
      await db.license_state.delete('active');

      // 1. Both old and new KIDs verify cleanly during zero-downtime transition
      const oldToken = await signJwt('saboot-old-1', oldPair.privateKey);
      expect((await verifyAndActivateToken(oldToken)).ok).toBe(true);

      const newToken = await signJwt('saboot-prod-1', newPair.privateKey);
      expect((await verifyAndActivateToken(newToken)).ok).toBe(true);

      // 2. Unknown / retired KID is rejected immediately
      const unknownToken = await signJwt('saboot-retired-0', oldPair.privateKey);
      const unknownRes = await verifyAndActivateToken(unknownToken);
      expect(unknownRes.ok).toBe(false);
      expect(unknownRes.code).toBe('INVALID_TOKEN');

      // 3. Mismatched KID header vs signing private key is rejected immediately
      const mismatchedToken = await signJwt('saboot-prod-1', oldPair.privateKey);
      const mismatchedRes = await verifyAndActivateToken(mismatchedToken);
      expect(mismatchedRes.ok).toBe(false);
      expect(mismatchedRes.code).toBe('INVALID_SIGNATURE');
    } finally {
      spy.mockRestore();
      await db.license_state.delete('active');
    }
  });

  it('keeps Free tier (unlimited labels, 5 videos/day) fully usable with zero login and hides auth when unconfigured', async () => {
    await db.license_state.delete('active');
    await db.usage_counters.clear();
    localStorage.removeItem('saboot_monotonic_ts');

    // Free user with zero login stays on free plan
    const state = await getLicenseState();
    expect(state.plan).toBe('free');

    // Unlimited basic label cropping without login
    const cropCheck = await checkLabelQuota(500);
    expect(cropCheck.allowed).toBe(true);

    // Up to 5 videos/day without login
    const videoCheck = await checkRecordingQuota();
    expect(videoCheck.allowed).toBe(true);
    expect(videoCheck.limit).toBe(5);

    // Offline-only builds without VITE_SUPABASE_* gracefully hide account login UI
    vi.stubEnv('VITE_SUPABASE_URL', '');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
    try {
      expect(isAccountAuthConfigured()).toBe(false);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

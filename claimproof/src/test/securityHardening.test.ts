import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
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
});

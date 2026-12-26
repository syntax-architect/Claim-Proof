import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  CHUNK_RELOAD_GUARD_KEY,
  clearChunkReloadGuard,
  isChunkLoadError,
  tryChunkErrorReload
} from '../lib/chunkRecovery';
import { classifyDbError } from '../lib/dbRecovery';
import { LICENSE_ISSUER, LICENSE_JWT_KID } from '../lib/licenseKeys';
import { MAX_IAT_FUTURE_SKEW_SEC, verifyAndActivateToken } from '../services/licenseService';

const appRoot = resolve(process.cwd());
const repoRoot = resolve(appRoot, '..');

function b64url(obj: object): string {
  return btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

describe('Anti-Abuse, Caching & Zero-Stuck-Users Suite', () => {
  describe('Chunk-load auto-recovery guard', () => {
    it('recognizes Vite/dynamic-import chunk errors and ignores normal runtime errors', () => {
      expect(isChunkLoadError(new Error('Failed to fetch dynamically imported module: /assets/Foo.js'))).toBe(true);
      expect(isChunkLoadError('Loading chunk 42 failed.')).toBe(true);
      expect(isChunkLoadError(new Error('Importing a module script failed.'))).toBe(true);
      expect(isChunkLoadError(new Error('Cannot read properties of undefined'))).toBe(false);
    });

    it('reloads strictly once per session and never enters a reload loop', () => {
      const store = new Map<string, string>();
      const fakeStorage = {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        }
      };
      const reload = vi.fn();

      expect(tryChunkErrorReload(fakeStorage, reload)).toBe(true);
      expect(reload).toHaveBeenCalledTimes(1);
      expect(store.get(CHUNK_RELOAD_GUARD_KEY)).toBe('1');

      // Subsequent failure inside same session MUST NOT loop
      expect(tryChunkErrorReload(fakeStorage, reload)).toBe(false);
      expect(reload).toHaveBeenCalledTimes(1);

      // Once healthy session clears the guard, a future deploy can recover again
      clearChunkReloadGuard(fakeStorage);
      expect(tryChunkErrorReload(fakeStorage, reload)).toBe(true);
      expect(reload).toHaveBeenCalledTimes(2);
    });
  });

  describe('Cache headers & Service Worker hardening', () => {
    const noCachePaths = ['/index.html', '/sw.js', '/manifest.webmanifest', '/404.html'];

    it('sets no-cache on shell files and immutable on /assets/* in public/_headers', () => {
      const content = readFileSync(join(appRoot, 'public/_headers'), 'utf8');
      for (const p of noCachePaths) {
        expect(content).toContain(`${p}\n  Cache-Control: no-cache, no-store, must-revalidate`);
      }
      expect(content).toContain('/assets/*\n  Cache-Control: public, max-age=31536000, immutable');
    });

    it('sets matching Cache-Control headers in root and app vercel.json', () => {
      for (const filePath of [join(repoRoot, 'vercel.json'), join(appRoot, 'vercel.json')]) {
        const cfg = JSON.parse(readFileSync(filePath, 'utf8')) as {
          headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
        };
        const bySource = new Map(
          cfg.headers.map((entry) => [
            entry.source,
            Object.fromEntries(entry.headers.map((h) => [h.key, h.value]))
          ])
        );
        for (const p of noCachePaths) {
          expect(bySource.get(p)?.['Cache-Control']).toBe('no-cache, no-store, must-revalidate');
        }
        expect(bySource.get('/assets/(.*)')?.['Cache-Control']).toBe(
          'public, max-age=31536000, immutable'
        );
      }
    });

    it('hardens sw.js with network-first HTML, SWR assets, cache pruning, and API bypass', () => {
      const sw = readFileSync(join(appRoot, 'public/sw.js'), 'utf8');
      expect(sw).toContain('staleWhileRevalidate');
      expect(sw).toContain('networkFirst');
      expect(sw).toContain('caches.delete');
      expect(sw).toContain("'supabase.co'");
      expect(sw).toContain("'razorpay.com'");
      expect(sw).toContain("'/api/'");
      expect(sw).toContain("'/functions/'");
    });
  });

  describe('IndexedDB recovery classifier (Rules 11 & 12)', () => {
    it('classifies QuotaExceededError and corrupt/unreadable DB errors cleanly', () => {
      const quotaErr = new Error('Storage full');
      quotaErr.name = 'QuotaExceededError';
      expect(classifyDbError(quotaErr)).toBe('quota_exceeded');

      const versionErr = new Error('Version mismatch');
      versionErr.name = 'VersionError';
      expect(classifyDbError(versionErr)).toBe('corrupt_db');

      expect(classifyDbError(new Error('IndexedDB backing store internal error'))).toBe('corrupt_db');
      expect(classifyDbError(new Error('Random UI error'))).toBeNull();
    });
  });

  describe('Anti-tamper JWT verification in licenseService', () => {
    it('rejects non-ES256 alg, unknown kid, and future iat (>5 min skew)', async () => {
      const nowSec = Math.floor(Date.now() / 1000);
      const validPayload = {
        iss: LICENSE_ISSUER,
        cid: 'cust_1',
        sub: 'cust_1',
        plan: 'claimradar',
        iat: nowSec,
        exp: nowSec + 3600
      };

      const wrongAlg = `${b64url({ alg: 'HS256', kid: LICENSE_JWT_KID })}.${b64url(validPayload)}.sig`;
      expect((await verifyAndActivateToken(wrongAlg)).ok).toBe(false);

      const unknownKid = `${b64url({ alg: 'ES256', kid: 'attacker-key-99' })}.${b64url(validPayload)}.sig`;
      expect((await verifyAndActivateToken(unknownKid)).ok).toBe(false);

      const futureIat = `${b64url({ alg: 'ES256', kid: LICENSE_JWT_KID })}.${b64url({
        ...validPayload,
        iat: nowSec + MAX_IAT_FUTURE_SKEW_SEC + 60
      })}.sig`;
      const res = await verifyAndActivateToken(futureIat);
      expect(res.ok).toBe(false);
      expect(res.error).toMatch(/future/i);
    });
  });
});

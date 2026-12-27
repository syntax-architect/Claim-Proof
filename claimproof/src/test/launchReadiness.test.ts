import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isGstInvoicingEnabled } from '../config/plans';
import { en } from '../locales/en';
import { hi } from '../locales/hi';
import { csvCell } from '../lib/utils';
import { formatIST, formatISTShort } from '../lib/dateUtils';
import { sanitizeAwb } from '../lib/vaultPaths';
import { buildSessionAuditCsv } from '../services/sessionAuditLog';
import type { RecordingMeta } from '../types';

const appRoot = existsSync(join(process.cwd(), 'src'))
  ? process.cwd()
  : resolve(__dirname, '../..');
const repoRoot = resolve(appRoot, '..');

function walkTsFiles(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (['node_modules', 'dist', 'coverage', '__snapshots__', 'test'].includes(entry.name)) {
        continue;
      }
      walkTsFiles(full, out);
    } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.test\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

describe('Launch Readiness & Market-Standard Invariants', () => {
  describe('Security header parity across Vercel & Cloudflare configs', () => {
    const requiredHeaders = [
      'Content-Security-Policy',
      'X-Content-Type-Options',
      'Referrer-Policy',
      'Permissions-Policy',
      'X-Frame-Options',
      'Strict-Transport-Security',
      'Cross-Origin-Opener-Policy',
      'X-Permitted-Cross-Domain-Policies',
      'X-DNS-Prefetch-Control'
    ];

    it('keeps root vercel.json and app vercel.json strictly identical with all 9 headers', () => {
      const rootVercel = JSON.parse(readFileSync(join(repoRoot, 'vercel.json'), 'utf8'));
      const appVercel = JSON.parse(readFileSync(join(appRoot, 'vercel.json'), 'utf8'));

      expect(appVercel).toEqual(rootVercel);

      const headerMap = Object.fromEntries(
        appVercel.headers[0].headers.map((h: { key: string; value: string }) => [h.key, h.value])
      );
      for (const name of requiredHeaders) {
        expect(headerMap[name], `Missing header ${name} in vercel.json`).toBeTruthy();
      }
      expect(headerMap['Cross-Origin-Opener-Policy']).toBe('same-origin');
      expect(headerMap['X-Permitted-Cross-Domain-Policies']).toBe('none');
      expect(headerMap['X-DNS-Prefetch-Control']).toBe('off');
      expect(headerMap['Content-Security-Policy']).not.toMatch(/script-src[^;]*'unsafe-inline'/);
      expect(headerMap['Content-Security-Policy']).toContain("frame-src 'self' blob:;");
      expect(headerMap['Content-Security-Policy']).toContain("frame-ancestors 'none';");
    });

    it('keeps a single canonical public/_headers file with all 9 security headers', () => {
      const publicHeaders = readFileSync(join(appRoot, 'public', '_headers'), 'utf8').trim();
      expect(existsSync(join(appRoot, '_headers'))).toBe(false);

      for (const name of requiredHeaders) {
        expect(publicHeaders, `Missing header ${name} in public/_headers`).toContain(`${name}:`);
      }
      expect(publicHeaders).toContain('Cross-Origin-Opener-Policy: same-origin');
      expect(publicHeaders).toContain('X-Permitted-Cross-Domain-Policies: none');
      expect(publicHeaders).toContain('X-DNS-Prefetch-Control: off');
      expect(publicHeaders).toContain("frame-src 'self' blob:;");
      expect(publicHeaders).toContain("frame-ancestors 'none';");
    });
  });

  describe('Unverified tax claims & stale rebrand guards', () => {
    it('keeps GST invoicing flag strictly disabled unless explicitly set to "true"', () => {
      expect(isGstInvoicingEnabled({})).toBe(false);
      expect(isGstInvoicingEnabled({ VITE_GST_INVOICING_ENABLED: '' })).toBe(false);
      expect(isGstInvoicingEnabled({ VITE_GST_INVOICING_ENABLED: 'false' })).toBe(false);
      expect(isGstInvoicingEnabled({ VITE_GST_INVOICING_ENABLED: '1' })).toBe(false);
      expect(isGstInvoicingEnabled({ VITE_GST_INVOICING_ENABLED: 'yes' })).toBe(false);
      expect(isGstInvoicingEnabled({ VITE_GST_INVOICING_ENABLED: 'true' })).toBe(true);
      expect(isGstInvoicingEnabled({ VITE_GST_INVOICING_ENABLED: ' TRUE ' })).toBe(true);
    });

    it('ensures public/landing.html and public/404.html have no stale brand or unloaded Space Grotesk font', () => {
      const legacyBrandPattern = new RegExp('Claim(?:<span>)?Proof', 'i');
      for (const rel of ['landing.html', '404.html']) {
        const html = readFileSync(join(appRoot, 'public', rel), 'utf8');
        expect(html, `${rel} still references Space Grotesk`).not.toContain('Space Grotesk');
        expect(html, `${rel} still contains stale brand`).not.toMatch(legacyBrandPattern);
      }
      const landing = readFileSync(join(appRoot, 'public', 'landing.html'), 'utf8');
      expect(landing).toContain('SABOOT<span>.in</span>');
    });

    it('ensures no internal v7 tags appear in customer-facing Money or Vault panels', () => {
      const uiFiles = [
        join(appRoot, 'src/components/money/SkuPnlPanel.tsx'),
        join(appRoot, 'src/components/money/CommandCenterPanel.tsx'),
        join(appRoot, 'src/components/vault/VaultOpsPanel.tsx'),
        join(appRoot, 'src/components/vault/OperatorKpiPanel.tsx')
      ];
      for (const file of uiFiles) {
        const src = readFileSync(file, 'utf8');
        expect(src, `${file} contains raw v7 badge`).not.toMatch(/>\s*v7\s*</i);
      }
    });
  });

  describe('Static wiring, i18n integrity & safe security defaults', () => {
    it('verifies every literal t("...") key used in src/ exists in both en.ts and hi.ts', () => {
      const enKeys = new Set(Object.keys(en));
      const hiKeys = new Set(Object.keys(hi));
      const files = walkTsFiles(join(appRoot, 'src'));
      const missing: string[] = [];

      const tCallRe = /\bt\(\s*'([^']+)'/g;
      for (const file of files) {
        const src = readFileSync(file, 'utf8');
        let match: RegExpExecArray | null;
        while ((match = tCallRe.exec(src)) !== null) {
          const key = match[1];
          if (!enKeys.has(key) || !hiKeys.has(key)) {
            missing.push(`${relative(appRoot, file)}: '${key}'`);
          }
        }
      }
      expect(missing).toEqual([]);
    });

    it('verifies zero eval(), new Function(), or target="_blank" without noopener in src/', () => {
      const files = walkTsFiles(join(appRoot, 'src'));
      const issues: string[] = [];

      for (const file of files) {
        const lines = readFileSync(file, 'utf8').split('\n');
        lines.forEach((line, idx) => {
          const rel = `${relative(appRoot, file)}:${idx + 1}`;
          if (/\beval\s*\(|new\s+Function\s*\(/.test(line)) {
            issues.push(`DYNAMIC_EVAL ${rel}`);
          }
          if (/target=["']_blank["']/.test(line)) {
            const windowText = lines.slice(idx, idx + 3).join(' ');
            if (!/noopener/.test(windowText)) {
              issues.push(`MISSING_NOOPENER ${rel}`);
            }
          }
        });
      }
      expect(issues).toEqual([]);
    });

    it('neutralizes formula injection in sessionAuditLog CSV export and enforces IST + BOM', () => {
      const rec: RecordingMeta = {
        awb: '=HYPERLINK("http://evil.test","CLICK")',
        orderId: 'ORD-1',
        sku: '+CMD',
        size: 'L',
        qty: 1,
        courier: 'Delhivery',
        marketplace: 'Meesho',
        type: 'dispatch',
        startedAt: Date.UTC(2026, 9, 31, 11, 5, 0),
        endedAt: Date.UTC(2026, 9, 31, 11, 5, 12),
        durationSec: 12,
        videoMime: 'video/mp4',
        videoBytes: 1024,
        photoCollage: false,
        photoBytes: 0,
        flagged: false,
        demo: false,
        vaultPath: '2026-10-31/Dispatch/AWB1'
      };

      const csv = buildSessionAuditCsv([rec]);
      expect(csv.startsWith('\uFEFF')).toBe(true);
      expect(csv).toContain('IST');
      expect(csv).toContain('"\'=HYPERLINK(""http://evil.test"",""CLICK"")"');
      expect(csv).toContain("'+CMD");
    });

    it('formats IST dates explicitly with IST suffix and sanitizes Windows reserved filenames', () => {
      const sampleMs = Date.UTC(2026, 9, 31, 11, 5, 12);
      expect(formatIST(sampleMs)).toContain('IST');
      expect(formatISTShort(sampleMs)).toContain('IST');
      expect(sanitizeAwb('CON')).toBe('AWB_CON');
      expect(sanitizeAwb('../etc/passwd')).toBe('etcpasswd');
      expect(csvCell('@SUM(1,2)')).toBe('"\'@SUM(1,2)"');
      expect(csvCell('@ALERT')).toBe("'@ALERT");
    });
  });

  describe('Production bundle hygiene (when dist/ exists)', () => {
    it('contains zero demo controls, unverified GST badges, stale fonts, or old brand header', () => {
      const distDir = join(appRoot, 'dist');
      if (!existsSync(distDir)) return;

      const forbidden = [
        'activateDemoPlan',
        'Try without paying (demo license)',
        'TEST ONLY',
        '18% GST Input Credit Available',
        '18% GST ITC Available',
        'Space Grotesk',
        'Claim<span>' + 'Proof'
      ];

      const hits: string[] = [];
      const scan = (dir: string) => {
        for (const name of readdirSync(dir)) {
          const full = join(dir, name);
          const stat = statSync(full);
          if (stat.isDirectory()) scan(full);
          else if (/\.(js|mjs|html|css)$/i.test(name)) {
            const text = readFileSync(full, 'utf8');
            for (const pat of forbidden) {
              if (text.includes(pat)) hits.push(`${relative(distDir, full)} -> ${pat}`);
            }
          }
        }
      };

      scan(distDir);
      expect(hits).toEqual([]);
    });
  });
});

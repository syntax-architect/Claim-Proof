import { describe, it, expect, beforeAll } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const appDir = join(import.meta.dirname, '..', '..');
const distDir = join(appDir, 'dist');

function ensureCompleteDistBuild() {
  const swPath = join(distDir, 'sw.js');
  const assetsDir = join(distDir, 'assets');
  if (existsSync(distDir) && existsSync(swPath) && existsSync(assetsDir)) {
    return;
  }
  const viteBin = join(appDir, 'node_modules', 'vite', 'bin', 'vite.js');
  execFileSync(process.execPath, [viteBin, 'build'], {
    cwd: appDir,
    stdio: 'pipe',
    env: {
      ...process.env,
      NODE_ENV: 'production',
      VITE_SABOOT_VPA: process.env.VITE_SABOOT_VPA || 'sabootci@okaxis',
      VITE_SUPPORT_WHATSAPP_NUMBER: process.env.VITE_SUPPORT_WHATSAPP_NUMBER || '919900112233'
    }
  });
}

describe('Production build verification', () => {
  beforeAll(() => {
    ensureCompleteDistBuild();
  }, 180000);

  it('proves production builds contain no activateDemoPlan or un-gated demo license buttons', () => {
    expect(existsSync(distDir)).toBe(true);

    const matches: string[] = [];

    function searchDir(dir: string) {
      const files = readdirSync(dir);
      for (const file of files) {
        const fullPath = join(dir, file);
        const stat = statSync(fullPath);
        if (stat.isDirectory()) {
          searchDir(fullPath);
        } else if (file.endsWith('.js') || file.endsWith('.mjs') || file.endsWith('.html')) {
          const content = readFileSync(fullPath, 'utf8');
          if (content.includes('activateDemoPlan')) {
            matches.push(`${file} contains activateDemoPlan`);
          }
          if (content.includes('Try without paying (demo license)')) {
            matches.push(`${file} contains "Try without paying (demo license)"`);
          }
        }
      }
    }

    searchDir(distDir);
    expect(matches).toEqual([]);
  }, 180000);

  it('proves service worker is versioned automatically at build time with pre-cached assets', () => {
    const swPath = join(distDir, 'sw.js');
    expect(existsSync(swPath)).toBe(true);

    const swContent = readFileSync(swPath, 'utf8');
    expect(swContent).not.toContain('__SW_VERSION__');
    expect(swContent).toMatch(/CACHE = 'saboot-v\d+'/);
    expect(swContent).toContain('/assets/index-');
    expect(swContent).toContain('SKIP_WAITING');
  });

  it('proves code-split chunk sizes do not exceed 500 kB limit', () => {
    const assetsDir = join(distDir, 'assets');
    expect(existsSync(assetsDir)).toBe(true);

    const files = readdirSync(assetsDir);
    for (const file of files) {
      if (file.endsWith('.js') && !file.includes('pdf.worker')) {
        const stats = statSync(join(assetsDir, file));
        const sizeKb = stats.size / 1024;
        expect(sizeKb).toBeLessThanOrEqual(500);
      }
    }
  });
});

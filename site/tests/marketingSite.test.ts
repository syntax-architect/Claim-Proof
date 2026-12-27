import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { PLANS } from '../../claimproof/src/config/plans';

describe('SABOOT Marketing Site Verification', () => {
  const siteDir = join(process.cwd());
  const distDir = join(siteDir, 'dist');

  it('ensures dist/ exists and contains core build outputs', () => {
    expect(existsSync(distDir)).toBe(true);
    expect(existsSync(join(distDir, 'index.html'))).toBe(true);
    expect(existsSync(join(distDir, '404.html'))).toBe(true);
    expect(existsSync(join(distDir, 'robots.txt'))).toBe(true);
    expect(existsSync(join(distDir, 'sitemap.xml'))).toBe(true);
    expect(existsSync(join(distDir, '_headers'))).toBe(true);
    expect(existsSync(join(distDir, '_routes.json'))).toBe(true);
  });

  const requiredPages = [
    { name: 'Home', file: 'index.html', path: '/' },
    { name: 'Features', file: 'features/index.html', path: '/features' },
    { name: 'Pricing', file: 'pricing/index.html', path: '/pricing' },
    { name: 'Guides Index', file: 'guides/index.html', path: '/guides' },
    { name: 'Guide: Meesho', file: 'guides/meesho-safe-claim-guide/index.html', path: '/guides/meesho-safe-claim-guide' },
    { name: 'Guide: Flipkart', file: 'guides/flipkart-spf-claim-guide/index.html', path: '/guides/flipkart-spf-claim-guide' },
    { name: 'Guide: Thermal', file: 'guides/thermal-printer-setup-guide/index.html', path: '/guides/thermal-printer-setup-guide' },
    { name: 'FAQ', file: 'faq/index.html', path: '/faq' },
    { name: 'About', file: 'about/index.html', path: '/about' },
    { name: 'Contact', file: 'contact/index.html', path: '/contact' },
    { name: 'Privacy', file: 'privacy/index.html', path: '/privacy' },
    { name: 'Terms', file: 'terms/index.html', path: '/terms' },
    { name: 'Refund', file: 'refund/index.html', path: '/refund' },
    { name: '404', file: '404.html', path: '/404' }
  ];

  describe('Route Completeness & Semantic HTML', () => {
    it.each(requiredPages)('$name ($file) renders with exactly one h1 and required landmarks', ({ file }) => {
      const filePath = join(distDir, file);
      expect(existsSync(filePath)).toBe(true);
      const html = readFileSync(filePath, 'utf-8');

      // Exactly one <h1>
      const h1Matches = html.match(/<h1[^>]*>/gi);
      expect(h1Matches).not.toBeNull();
      expect(h1Matches?.length).toBe(1);

      // Semantic Landmarks
      expect(html).toContain('<header');
      expect(html).toContain('<nav');
      expect(html).toContain('<main');
      expect(html).toContain('<footer');
    });
  });

  describe('SEO, Canonical URLs, and Hreflang', () => {
    it.each(requiredPages.filter(p => p.name !== '404'))('$name has canonical and hreflang en-IN and hi-IN tags', ({ file, path }) => {
      const html = readFileSync(join(distDir, file), 'utf-8');

      const expectedCanonical = path === '/' ? 'https://saboot.in' : `https://saboot.in${path}`;
      expect(html).toContain(`<link rel="canonical" href="${expectedCanonical}">`);
      expect(html).toContain(`<link rel="alternate" hreflang="en-IN" href="${expectedCanonical}">`);
      expect(html).toContain(`<link rel="alternate" hreflang="hi-IN" href="${expectedCanonical}">`);
      expect(html).toContain(`<link rel="alternate" hreflang="x-default" href="${expectedCanonical}">`);
    });

    it('ensures each page has unique title and description', () => {
      const titles = new Set<string>();
      const descriptions = new Set<string>();

      for (const { file } of requiredPages) {
        const html = readFileSync(join(distDir, file), 'utf-8');

        const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
        expect(titleMatch).not.toBeNull();
        const title = titleMatch![1];
        expect(title.length).toBeGreaterThan(10);
        expect(titles.has(title)).toBe(false);
        titles.add(title);

        const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]+)"/i);
        expect(descMatch).not.toBeNull();
        const desc = descMatch![1];
        expect(desc.length).toBeGreaterThan(20);
        expect(descriptions.has(desc)).toBe(false);
        descriptions.add(desc);
      }
    });

    it('verifies Open Graph and Twitter card tags across pages', () => {
      const html = readFileSync(join(distDir, 'index.html'), 'utf-8');
      expect(html).toContain('<meta property="og:title"');
      expect(html).toContain('<meta property="og:description"');
      expect(html).toContain('<meta property="og:image"');
      expect(html).toContain('<meta property="og:url" content="https://saboot.in">');
      expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
      expect(html).toContain('<meta name="twitter:image"');
    });
  });

  describe('JSON-LD Structured Data', () => {
    it('contains Organization and SoftwareApplication schemas with individual Offers on all pages', () => {
      const html = readFileSync(join(distDir, 'index.html'), 'utf-8');
      expect(html).toContain('"@type":"Organization"');
      expect(html).toContain('"name":"SABOOT"');
      expect(html).toContain('"@type":"SoftwareApplication"');
      expect(html).toContain('"name":"SABOOT Suite"');
      expect(html).toContain('"url":"https://saboot.in"');
      expect(html).toContain('"@type":"Offer"');
      expect(html).toContain('"name":"Free Forever"');
      for (const plan of PLANS) {
        expect(html).toContain(`"name":"${plan.name}"`);
        expect(html).toContain(`"price":"${plan.annualPrice}"`);
      }
      expect(html).toContain('rel="alternate" type="text/plain" href="https://saboot.in/llms.txt"');
      expect(html).toContain('rel="alternate" type="text/markdown" href="https://saboot.in/pricing.md"');
    });

    it('contains FAQPage schema on the FAQ page', () => {
      const html = readFileSync(join(distDir, 'faq/index.html'), 'utf-8');
      expect(html).toContain('"@type":"FAQPage"');
      expect(html).toContain('"@type":"Question"');
      expect(html).toContain('"acceptedAnswer"');
    });

    it('contains Article and BreadcrumbList schemas on guide article templates', () => {
      const html = readFileSync(join(distDir, 'guides/meesho-safe-claim-guide/index.html'), 'utf-8');
      expect(html).toContain('"@type":"Article"');
      expect(html).toContain('"headline"');
      expect(html).toContain('"datePublished"');
      expect(html).toContain('"image":"https://saboot.in/images/og-image.webp"');
      expect(html).toContain('"@type":"BreadcrumbList"');
      expect(html).toContain('"itemListElement"');
    });
  });

  describe('Pricing Data Fidelity', () => {
    it('matches Indian-grouped prices from src/config/plans.ts in the pricing page', () => {
      const html = readFileSync(join(distDir, 'pricing/index.html'), 'utf-8');
      const fmt = (n: number) => new Intl.NumberFormat('en-IN').format(n);

      for (const plan of PLANS) {
        expect(html).toContain(plan.name);
        expect(html).toContain(`₹${fmt(plan.annualPrice)}`);
        expect(html).toContain(`₹${fmt(plan.monthlyPrice)}`);
        expect(html).toContain(`₹${fmt(plan.dailyAnnualCost)}/day`);
      }
      expect(html).toContain('https://app.saboot.in/#/pricing');
    });
  });

  describe('Image Optimization & Zero Layout Shift', () => {
    it('verifies AVIF and WebP images exist with explicit width and height', () => {
      const imagesDir = join(distDir, 'images');
      expect(existsSync(imagesDir)).toBe(true);

      const files = readdirSync(imagesDir);
      const avifFiles = files.filter(f => f.endsWith('.avif'));
      const webpFiles = files.filter(f => f.endsWith('.webp'));

      expect(avifFiles.length).toBeGreaterThanOrEqual(3);
      expect(webpFiles.length).toBeGreaterThanOrEqual(3);

      const html = readFileSync(join(distDir, 'index.html'), 'utf-8');
      const imgTags = html.match(/<img[^>]+>/g) || [];
      expect(imgTags.length).toBeGreaterThan(0);

      for (const img of imgTags) {
        expect(img).toMatch(/width="\d+"/);
        expect(img).toMatch(/height="\d+"/);
      }
    });
  });

  describe('Cloudflare Pages Configuration & Robots/Sitemap', () => {
    it('verifies Cloudflare Pages _headers has security and cache policies', () => {
      const headers = readFileSync(join(distDir, '_headers'), 'utf-8');
      expect(headers).toContain('X-Frame-Options: DENY');
      expect(headers).toContain('X-Content-Type-Options: nosniff');
      expect(headers).toContain('Content-Security-Policy:');
      expect(headers).toContain('Cache-Control:');
    });

    it('verifies robots.txt references sitemap.xml and allows AI search crawlers', () => {
      const robots = readFileSync(join(distDir, 'robots.txt'), 'utf-8');
      expect(robots).toContain('User-agent: *');
      expect(robots).toContain('Allow: /');
      expect(robots).toContain('Sitemap:');
      expect(robots).toContain('User-agent: OAI-SearchBot');
      expect(robots).toContain('User-agent: PerplexityBot');
      expect(robots).toContain('https://saboot.in/llms.txt');
      expect(robots).toContain('https://saboot.in/pricing.md');
    });

    it('verifies AI discovery files exist in dist/ with accurate prices, claim statuses, and headers', () => {
      const fmt = (n: number) => new Intl.NumberFormat('en-IN').format(n);
      const discoveryFiles = ['llms.txt', 'llms-full.txt', 'pricing.md'];
      const headers = readFileSync(join(distDir, '_headers'), 'utf-8');

      for (const file of discoveryFiles) {
        const filePath = join(distDir, file);
        expect(existsSync(filePath), `dist/${file} should exist`).toBe(true);
        const content = readFileSync(filePath, 'utf-8');

        // Exact plan names & en-IN INR prices
        expect(content, `${file} should include Free Forever`).toContain('Free Forever');
        expect(content, `${file} should include ₹0`).toContain('₹0');
        for (const plan of PLANS) {
          expect(content, `${file} should include ${plan.name}`).toContain(plan.name);
          expect(content, `${file} should include ₹${fmt(plan.annualPrice)}`).toContain(`₹${fmt(plan.annualPrice)}`);
          expect(content, `${file} should include ₹${fmt(plan.monthlyPrice)}`).toContain(`₹${fmt(plan.monthlyPrice)}`);
        }

        // Forbidden placeholders / leaks
        expect(content, `${file} should not contain [TODO real copy`).not.toContain('[TODO real copy');
        expect(content, `${file} should not contain [needs verification]`).not.toContain('[needs verification]');
        expect(content, `${file} should not contain placeholder phone`).not.toContain('9876543210');
        expect(content, `${file} should not leak admin-api`).not.toContain('admin-api');
        expect(content, `${file} should not leak super_admin`).not.toContain('super_admin');
        expect(content, `${file} should not leak admin.saboot.in`).not.toContain('admin.saboot.in');

        // Cache-Control & Content-Type header entries
        expect(headers, `_headers should configure /${file}`).toContain(`/${file}`);
      }

      // Claim window verification accuracy
      for (const file of ['llms.txt', 'llms-full.txt']) {
        const content = readFileSync(join(distDir, file), 'utf-8');
        expect(content, `${file} should mark Amazon SAFE-T verified 2026-12-26`).toContain('2026-12-26');
        expect(content, `${file} should mark Meesho SAFE UNVERIFIED`).toMatch(/Meesho SAFE.*UNVERIFIED/);
        expect(content, `${file} should mark Flipkart SPF UNVERIFIED`).toMatch(/Flipkart SPF.*UNVERIFIED/);
        expect(content, `${file} should mark AJIO UNVERIFIED`).toMatch(/AJIO.*UNVERIFIED/);
        expect(content, `${file} should mark Snapdeal UNVERIFIED`).toMatch(/Snapdeal.*UNVERIFIED/);
        expect(content, `${file} should mark Myntra UNVERIFIED`).toMatch(/Myntra.*UNVERIFIED/);
        expect(content, `${file} should mark GlowRoad UNVERIFIED`).toMatch(/GlowRoad.*UNVERIFIED/);
      }

      expect(headers).toContain('Content-Type: text/plain; charset=utf-8');
      expect(headers).toContain('Content-Type: text/markdown; charset=utf-8');
      expect(headers).toContain('Cache-Control: public, max-age=3600');
    });

    it('verifies sitemap-0.xml or sitemap-index.xml lists all static pages', () => {
      const sitemap0Path = join(distDir, 'sitemap-0.xml');
      const sitemap = readFileSync(sitemap0Path, 'utf-8');
      expect(sitemap).toContain('https://saboot.in/');
      expect(sitemap).toContain('https://saboot.in/features');
      expect(sitemap).toContain('https://saboot.in/pricing');
      expect(sitemap).toContain('https://saboot.in/guides');
      expect(sitemap).toContain('https://saboot.in/faq');
      expect(sitemap).toContain('https://saboot.in/about');
      expect(sitemap).toContain('https://saboot.in/contact');
      expect(sitemap).toContain('https://saboot.in/privacy');
      expect(sitemap).toContain('https://saboot.in/terms');
      expect(sitemap).toContain('https://saboot.in/refund');
    });
  });

  describe('Copy Safety & Compliance', () => {
    it('verifies no [TODO real copy] or [needs verification] placeholders remain in built pages', () => {
      const pagesToCheck = [
        'guides/meesho-safe-claim-guide/index.html',
        'guides/flipkart-spf-claim-guide/index.html',
        'guides/thermal-printer-setup-guide/index.html',
        'about/index.html',
        'contact/index.html',
        'privacy/index.html',
        'refund/index.html',
        'terms/index.html',
        'faq/index.html',
        'index.html',
        'pricing/index.html'
      ];
      for (const rel of pagesToCheck) {
        const html = readFileSync(join(distDir, rel), 'utf-8');
        expect(html, `${rel} should not contain [TODO real copy]`).not.toContain('[TODO real copy');
        expect(html, `${rel} should not contain [needs verification]`).not.toContain('[needs verification]');
        expect(html, `${rel} should not contain placeholder phone`).not.toContain('9876543210');
        expect(html, `${rel} should not leak admin-api`).not.toContain('admin-api');
        expect(html, `${rel} should not leak super_admin`).not.toContain('super_admin');
        expect(html, `${rel} should not leak admin.saboot.in`).not.toContain('admin.saboot.in');
      }
    });

    it('keeps features claim windows aligned with claimWindows.ts and avoids non-JSON-LD inline scripts', () => {
      const featuresHtml = readFileSync(join(distDir, 'features/index.html'), 'utf-8');
      expect(featuresHtml).toContain('Meesho SAFE (7 days / 168h, UNVERIFIED)');
      expect(featuresHtml).not.toContain('Meesho SAFE (72h)');

      for (const { file } of requiredPages) {
        const html = readFileSync(join(distDir, file), 'utf-8');
        const scriptTags = html.match(/<script\b[^>]*>/gi) ?? [];
        for (const tag of scriptTags) {
          const isJsonLd = /type=["']application\/ld\+json["']/i.test(tag);
          const hasSrc = /\bsrc=/i.test(tag);
          expect(isJsonLd || hasSrc, `${file} contains unexpected inline script tag: ${tag}`).toBe(true);
        }
      }
    });
  });
});

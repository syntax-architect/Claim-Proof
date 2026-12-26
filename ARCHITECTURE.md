# SABOOT Suite — Repository Architecture

SABOOT Suite is organized into **3 independent workspaces** plus shared root orchestration scripts, verification config, and canonical reports.

---

## Workspace Map

| Directory | Stack | Purpose | Deploy Target |
| :--- | :--- | :--- | :--- |
| [`claimproof/`](claimproof/) | React 19, Vite 8, Tailwind v4, Dexie (IndexedDB), `pdf-lib`, `pdfjs-dist`, `@zxing/library`, Supabase JS | Core **local-first seller PWA** (SmartLabel Studio, AWB Recorder, ClaimRadar, Money Ledger, Evidence Vault, Offline `/#/verify`, Phone Companion, MV3 Chrome Extension). Zero cloud uploads of seller data. | Vercel (`claimproof/vercel.json`) or Cloudflare Pages (`claimproof/public/_headers`) |
| [`site/`](site/) | Astro, Tailwind, static HTML + sitemap | Public **marketing website, guides, FAQ & SEO pages** (`saboot.in`). Zero runtime backend. | Vercel / Cloudflare Pages (`site/public/_headers`) |
| [`admin/`](admin/) | React, Vite, Supabase Auth (MFA `aal2`) | Hardened **internal Admin Control Plane** for customer accounts, offline license issuance/revocation, payments, webhook audit logs & system controls. | Separate internal domain (`admin/vercel.json` + `ADMIN_ORIGIN` allowlist) |

### Backend & Edge Functions (`claimproof/supabase/`)
- **`migrations/`** — Ordered PostgreSQL schema migrations (`001` licensing → `002` admin control plane → `003` financial hardening & revocations → `004` distributed SHA-256 rate limiting → `005` anti-abuse hardening).
- **`functions/_shared/security.ts`** — Unified security headers, client IP extraction, SHA-256 bucket key hashing, bounded in-memory limiter, Postgres RPC distributed rate limiter, and strict CORS allowlist helpers.
- **`functions/razorpay-webhook/`** — Server-to-server HMAC-SHA256 verified webhook handler (120 req/60s per hashed IP).
- **`functions/license-sync/`** — Privacy-preserving status/revocation check accepting strictly `{ jti, deviceFingerprintHash, appVersion }` (30 req/60s per IP, 15 req/60s per `jti`).
- **`functions/admin-api/`** — Super-admin control plane API (`verify_jwt = true`, `aal2` MFA, email allowlist, 60 req/60s per hashed admin UID, immutable audit log).

### Canonical Shared Directories (Single Source of Truth)
- `claimproof/public/samples/` — Sample marketplace shipping-label PDFs (served by Vite & consumed by scripts/tests).
- `claimproof/public/_headers` — Cloudflare Pages HTTP security headers (copied directly into `claimproof/dist/`).
- `claimproof/tests/fixtures/` — Golden-file PDF parsing fixtures (`label.pdf` + `expected.json`).
- `reports/` — Generated SEO & Lighthouse audit report (`seo-word-count-report.md`).
- `SPEC.md` — Living product & architecture specification.
- `AGENTS.md` — Mandatory development & verification rules.

---

## Local Development

Requires **Node.js `>=24.0.0`**.

```bash
# Install dependencies (each workspace manages its own lockfile)
npm install
npm --prefix claimproof install
npm --prefix site install
npm --prefix admin install

# Run dev servers
npm run dev          # claimproof PWA  → http://localhost:5173
npm run dev:site     # marketing site  → http://localhost:4321
npm run dev:admin    # admin dashboard → Vite dev server
```

### Environment Variables
- `claimproof/.env.local` — Copy from `claimproof/.env.example`. **ONLY `VITE_*` variables** (enforced by `envPrefix: ['VITE_']`).
- `claimproof/supabase/.env.local` — Backend Edge Function secrets for local testing (`supabase functions serve --env-file claimproof/supabase/.env.local`). For production, set ONLY via `supabase secrets set`.
- `admin/.env.local` — Copy from `admin/.env.example`.

---

## Verification Commands

```bash
npm run check            # Palette audit + typecheck + lint + unit tests + build (claimproof + site)
npm run test:build       # Verifies production dist/ has no demo license leaks
npm run test:supabase    # Edge Function unit & security tests
npm run typecheck:admin  # Admin workspace TypeScript check
npm run test:admin       # Admin workspace unit tests
npm run build:admin      # Admin production build
npm run audit:seo        # SEO, metadata, broken-link & Lighthouse report → reports/seo-word-count-report.md
```

---

## Deployment Checklist
1. **Supabase:** Run migrations `001`–`005` in order, set secrets via `supabase secrets set`, deploy `razorpay-webhook`, `license-sync`, and `admin-api`.
2. **`claimproof/`:** Deploy with `VITE_*` env vars only (never backend secrets). HTTPS is required for Camera, Web Serial Scale, and File System Access APIs.
3. **`site/`:** Deploy `site/dist/` as static output.
4. **`admin/`:** Deploy separately on an internal origin matching `ADMIN_ORIGIN` and enforce `aal2` MFA.

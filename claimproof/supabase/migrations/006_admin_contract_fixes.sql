-- ═══════════════════════════════════════════════════════════════════════
-- SABOOT.in — Admin Control Plane Contract Fixes
-- Supabase PostgreSQL migration 006 (additive on top of 001–005)
-- ═══════════════════════════════════════════════════════════════════════

-- ── 1. Persist payment_ref on cp_licenses (used by admin-api /licenses/issue) ──
alter table public.cp_licenses
  add column if not exists payment_ref text;

-- Case-insensitive partial unique index prevents duplicate UTR / payment references
create unique index if not exists cp_licenses_payment_ref_unique_idx
  on public.cp_licenses (lower(payment_ref))
  where payment_ref is not null;

-- ── 2. Defense-in-depth RLS & privilege lockdown (matches 002–005) ─────────
alter table public.cp_licenses enable row level security;
revoke all on table public.cp_licenses from anon, authenticated;

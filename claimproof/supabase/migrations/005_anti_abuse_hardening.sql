-- ═══════════════════════════════════════════════════════════════════════
-- SABOOT.in — Anti-Abuse, Duplicate UTR Guard & Key-Sharing Radar
-- Supabase PostgreSQL migration 005 (additive on top of 001–004)
-- ═══════════════════════════════════════════════════════════════════════

-- ── 1. Key-Sharing / Piracy Radar columns on cp_licenses ────────────────
alter table public.cp_licenses
  add column if not exists abuse_flagged    boolean not null default false,
  add column if not exists abuse_reason     text,
  add column if not exists abuse_flagged_at timestamptz;

create index if not exists cp_licenses_abuse_flagged_idx
  on public.cp_licenses (abuse_flagged)
  where abuse_flagged = true;

-- ── 2. Fast 7-day distinct-device seat enforcement index ────────────────
create index if not exists cp_devices_jti_last_seen_idx
  on public.cp_devices (license_jti, last_seen_at desc);

-- ── 3. Fake Payment / Duplicate UTR & Payment ID Guard ──────────────────
alter table public.cp_payments
  add column if not exists utr_reference text;

-- Prevent the same Razorpay payment ID from ever issuing duplicate licenses
create unique index if not exists cp_licenses_razorpay_payment_id_unique_idx
  on public.cp_licenses (razorpay_payment_id)
  where razorpay_payment_id is not null;

-- Prevent the same UPI UTR reference from ever being accepted twice
create unique index if not exists cp_payments_utr_reference_unique_idx
  on public.cp_payments (utr_reference)
  where utr_reference is not null;

-- Ensure cp_payments.razorpay_payment_id has an explicit index/PK (already PK in 001)
-- Defense-in-depth: keep zero direct access for anon/authenticated
revoke all on table public.cp_licenses from anon, authenticated;
revoke all on table public.cp_payments from anon, authenticated;
revoke all on table public.cp_devices  from anon, authenticated;

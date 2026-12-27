-- ═══════════════════════════════════════════════════════════════════════
-- SABOOT.in — Optional Paid Account Login (Auth User Link)
-- Supabase PostgreSQL migration 007 (additive on top of 001–006)
--
-- Privacy Model (Rule 4):
--   * Links cp_customers to Supabase Auth (Email OTP / Google OAuth) ONLY
--     for license activation and self-serve PC seat management.
--   * Zero videos, labels, AWBs, orders, claims, or buyer PII ever stored.
--   * RLS remains ENABLED on EVERY table with ZERO direct anon/authenticated
--     grants — all account reads/writes go strictly through the hardened
--     `account-license` Edge Function using `service_role`.
-- ═══════════════════════════════════════════════════════════════════════

alter table public.cp_customers
  add column if not exists auth_user_id uuid unique references auth.users (id) on delete set null;

create index if not exists cp_customers_auth_user_id_idx
  on public.cp_customers (auth_user_id)
  where auth_user_id is not null;

-- Defense-in-depth: ensure RLS enabled and zero direct client table access
alter table public.cp_customers        enable row level security;
alter table public.cp_licenses         enable row level security;
alter table public.cp_devices          enable row level security;
alter table public.cp_payments         enable row level security;
alter table public.cp_webhook_events   enable row level security;
alter table public.cp_revocations      enable row level security;
alter table public.cp_admin_audit_logs enable row level security;
alter table public.cp_system_flags     enable row level security;
alter table public.cp_license_audit_log enable row level security;
alter table public.cp_rate_limits      enable row level security;

revoke all on table public.cp_customers        from public, anon, authenticated;
revoke all on table public.cp_licenses         from public, anon, authenticated;
revoke all on table public.cp_devices          from public, anon, authenticated;
revoke all on table public.cp_payments         from public, anon, authenticated;
revoke all on table public.cp_webhook_events   from public, anon, authenticated;
revoke all on table public.cp_revocations      from public, anon, authenticated;
revoke all on table public.cp_admin_audit_logs from public, anon, authenticated;
revoke all on table public.cp_system_flags     from public, anon, authenticated;
revoke all on table public.cp_license_audit_log from public, anon, authenticated;
revoke all on table public.cp_rate_limits      from public, anon, authenticated;

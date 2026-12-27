-- SABOOT Combined Supabase Migrations (001 through 007)
-- Paste this entire file into Supabase Dashboard > SQL Editor > New query > Run.
-- Fixed: removed invalid cp_payments_owner_select policy referencing non-existent 'owner' column in 001.



-- ============================================================
-- FILE: 001_claimproof_licensing.sql
-- ============================================================

-- ═══════════════════════════════════════════════════════════════════════
-- SABOOT.in — licensing, devices, payments & webhook idempotency
-- Supabase PostgreSQL migration 001
--
-- Model:
--   * Sellers pay via Razorpay UPI (webhook → Edge Function).
--   * The Edge Function (service_role) registers the device, inserts the
--     license + payment, and returns a signed offline-verifiable ES256 JWT.
--   * Users can only SELECT their own rows; every write path is
--     service_role-only (webhook), enforced by RLS.
-- ═══════════════════════════════════════════════════════════════════════

create extension if not exists pgcrypto;

-- ── Devices (packing-station workstations bound by hardware fingerprint) ──
create table if not exists public.cp_devices (
  id              uuid primary key default gen_random_uuid(),
  owner           uuid references auth.users (id) on delete cascade,
  fingerprint_sha text unique not null,
  label           text,
  platform        jsonb,
  created_at      timestamptz not null default now(),
  last_seen_at    timestamptz not null default now()
);
comment on table public.cp_devices is
  'Packing-station workstations identified by a stable hardware fingerprint (WebGL + hardware + timezone hash).';

-- ── Licenses (one row per paid activation) ──────────────────────────────
create table if not exists public.cp_licenses (
  id                  uuid primary key default gen_random_uuid(),
  owner               uuid references auth.users (id) on delete cascade,
  plan                text not null check (plan in ('starter', 'claimradar', 'warehouse')),
  seats               int  not null default 1 check (seats between 1 and 25),
  status              text not null default 'active' check (status in ('active', 'revoked', 'expired')),
  fingerprint_sha     text,
  device_id           uuid references public.cp_devices (id) on delete set null,
  issued_at           timestamptz not null default now(),
  expires_at          timestamptz,
  razorpay_payment_id text,
  jti                 text unique,
  token               text
);
comment on table public.cp_licenses is
  'Paid plan activations. `token` holds the ES256 license JWT the app verifies offline.';
create index if not exists cp_licenses_owner_idx       on public.cp_licenses (owner);
create index if not exists cp_licenses_fingerprint_idx on public.cp_licenses (fingerprint_sha);
create index if not exists cp_licenses_status_idx      on public.cp_licenses (status);

-- ── Payments (Razorpay capture ledger) ──────────────────────────────────
create table if not exists public.cp_payments (
  razorpay_payment_id text primary key,
  razorpay_order_id   text,
  amount              int  not null,             -- paise
  currency            text not null default 'INR',
  status              text not null,
  plan                text,
  notes               jsonb,
  license_id          uuid references public.cp_licenses (id) on delete set null,
  created_at          timestamptz not null default now()
);
comment on table public.cp_payments is 'Razorpay payment.captured ledger — one row per UPI capture.';

-- ── Webhook events (idempotency ledger — Razorpay retries aggressively) ──
create table if not exists public.cp_webhook_events (
  event_id     text primary key,
  event_type   text not null,
  payload      jsonb,
  processed_at timestamptz not null default now()
);
comment on table public.cp_webhook_events is
  'Raw webhook receipt ledger. Insert-on-conflict-nothing gives exactly-once processing.';

-- ═══════════════════════════════════════════════════════════════════════
-- Row Level Security — read-only for owners; writes are service_role only.
-- ═══════════════════════════════════════════════════════════════════════

alter table public.cp_devices        enable row level security;
alter table public.cp_licenses       enable row level security;
alter table public.cp_payments       enable row level security;
alter table public.cp_webhook_events enable row level security;

drop policy if exists cp_devices_owner_select on public.cp_devices;
create policy cp_devices_owner_select on public.cp_devices
  for select using (owner = auth.uid());
drop policy if exists cp_licenses_owner_select on public.cp_licenses;
create policy cp_licenses_owner_select on public.cp_licenses
  for select using (owner = auth.uid());
-- cp_payments has no `owner` column (linked via `license_id`); access is service_role-only.
-- All legacy 001 owner policies are replaced by strict deny-all RLS in migration 002.
-- cp_webhook_events: no user policies at all — service_role bypasses RLS.

-- ═══════════════════════════════════════════════════════════════════════
-- Helper: upsert a device by fingerprint (called by the Edge Function with
-- the service role, hence security definer).
-- ═══════════════════════════════════════════════════════════════════════

create or replace function public.cp_register_device(
  p_fingerprint text,
  p_label       text default null,
  p_platform    jsonb default null
)
returns public.cp_devices
language plpgsql
security definer
set search_path = public
as $$
declare
  device public.cp_devices;
begin
  insert into public.cp_devices (fingerprint_sha, label, platform, last_seen_at)
  values (p_fingerprint, p_label, p_platform, now())
  on conflict (fingerprint_sha)
    do update set label        = coalesce(excluded.label, cp_devices.label),
                  platform     = coalesce(excluded.platform, cp_devices.platform),
                  last_seen_at = now()
  returning * into device;
  return device;
end;
$$;


-- ============================================================
-- FILE: 002_admin_control_plane.sql
-- ============================================================

-- ═══════════════════════════════════════════════════════════════════════
-- SABOOT.in — Admin Control Plane, Revocations, Audit Logs & Lockdown
-- Supabase PostgreSQL migration 002
--
-- Security Model (ZERO public/anon database access):
--   * Compatible with 001_claimproof_licensing.sql.
--   * RLS is enabled on EVERY table in public schema with ZERO anon policies
--     and ZERO general authenticated policies (default deny-all).
--   * All admin mutations run exclusively through the `admin-api` Edge Function
--     using `service_role` after verifying JWT + super_admin + allowlist + aal2 MFA.
--   * `cp_admin_audit_logs` is strictly APPEND-ONLY via Postgres trigger.
-- ═══════════════════════════════════════════════════════════════════════

-- ── 1. Customers ────────────────────────────────────────────────────────
create table if not exists public.cp_customers (
  id            uuid primary key default gen_random_uuid(),
  email         text not null unique,
  phone         text,
  business_name text,
  gstin         text,
  notes         text,
  status        text not null default 'active'
                check (status in ('active', 'suspended', 'churned')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

comment on table public.cp_customers is
  'SABOOT paid customer accounts managed exclusively by the Admin Control Plane.';

create index if not exists cp_customers_email_idx      on public.cp_customers (email);
create index if not exists cp_customers_phone_idx      on public.cp_customers (phone);
create index if not exists cp_customers_status_idx     on public.cp_customers (status);
create index if not exists cp_customers_created_at_idx on public.cp_customers (created_at);

-- ── 2. Extend cp_licenses (preserving 001 columns & compatibility) ──────
alter table public.cp_licenses
  add column if not exists customer_id              uuid references public.cp_customers (id) on delete set null,
  add column if not exists billing_cycle            text not null default 'annual'
                                                    check (billing_cycle in ('monthly', 'annual', 'custom')),
  add column if not exists max_seats                int  not null default 1 check (max_seats between 1 and 100),
  add column if not exists grace_until              timestamptz,
  add column if not exists razorpay_subscription_id text,
  add column if not exists signed_token_hash        text,
  add column if not exists updated_by               text,
  add column if not exists updated_at               timestamptz not null default now();

-- Expand status check constraint to support full subscription & control plane lifecycle
alter table public.cp_licenses drop constraint if exists cp_licenses_status_check;
alter table public.cp_licenses add constraint cp_licenses_status_check
  check (status in ('active', 'expired', 'revoked', 'halted', 'payment_failed', 'cancelled'));

-- Keep max_seats synced with legacy seats column for existing rows
update public.cp_licenses
  set max_seats = seats
  where max_seats = 1 and seats > 1;

create index if not exists cp_licenses_customer_id_idx on public.cp_licenses (customer_id);
create index if not exists cp_licenses_jti_idx         on public.cp_licenses (jti);
create index if not exists cp_licenses_status_idx      on public.cp_licenses (status);
create index if not exists cp_licenses_expires_at_idx  on public.cp_licenses (expires_at);
create index if not exists cp_licenses_issued_at_idx   on public.cp_licenses (issued_at);

-- ── 3. Extend cp_devices (preserving 001 columns & compatibility) ───────
alter table public.cp_devices
  add column if not exists license_jti      text,
  add column if not exists fingerprint_hash text,
  add column if not exists first_seen_at    timestamptz not null default now(),
  add column if not exists revoked_at       timestamptz;

update public.cp_devices
  set fingerprint_hash = fingerprint_sha
  where fingerprint_hash is null and fingerprint_sha is not null;

create index if not exists cp_devices_license_jti_idx      on public.cp_devices (license_jti);
create index if not exists cp_devices_fingerprint_hash_idx on public.cp_devices (fingerprint_hash);
create index if not exists cp_devices_created_at_idx       on public.cp_devices (created_at);

-- ── 4. Revocations (instant kill-switch registry) ───────────────────────
create table if not exists public.cp_revocations (
  jti        text primary key,
  reason     text not null,
  revoked_by text not null,
  revoked_at timestamptz not null default now()
);

comment on table public.cp_revocations is
  'Revoked license JWT IDs (jti). Checked on sync and verification.';

create index if not exists cp_revocations_revoked_at_idx on public.cp_revocations (revoked_at);

-- ── 5. Immutable Admin Audit Logs (APPEND-ONLY) ─────────────────────────
create table if not exists public.cp_admin_audit_logs (
  id            uuid primary key default gen_random_uuid(),
  admin_user_id text not null,
  admin_email   text not null,
  action        text not null,
  target_type   text not null,
  target_id     text not null,
  before_state  jsonb,
  after_state   jsonb,
  ip_hash       text,
  created_at    timestamptz not null default now()
);

comment on table public.cp_admin_audit_logs is
  'Immutable append-only audit trail for every Admin Control Plane mutation.';

create index if not exists cp_admin_audit_logs_created_at_idx on public.cp_admin_audit_logs (created_at);
create index if not exists cp_admin_audit_logs_action_idx     on public.cp_admin_audit_logs (action);
create index if not exists cp_admin_audit_logs_target_idx     on public.cp_admin_audit_logs (target_type, target_id);

-- ── 6. System Flags (remote kill-switches / announcements) ──────────────
create table if not exists public.cp_system_flags (
  key        text primary key,
  value      jsonb not null default '{}'::jsonb,
  updated_by text,
  updated_at timestamptz not null default now()
);

comment on table public.cp_system_flags is
  'Remote kill-switches, maintenance notices, and pricing announcements.';

-- ── 7. Helpful indexes on existing 001 tables ───────────────────────────
create index if not exists cp_payments_created_at_idx      on public.cp_payments (created_at);
create index if not exists cp_payments_status_idx          on public.cp_payments (status);
create index if not exists cp_webhook_events_processed_idx on public.cp_webhook_events (processed_at);

-- ═══════════════════════════════════════════════════════════════════════
-- Trigger Functions (pinned search_path = '' for security)
-- ═══════════════════════════════════════════════════════════════════════

create or replace function public.cp_block_audit_log_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'cp_admin_audit_logs is strictly append-only; % is forbidden', tg_op
    using errcode = '42501';
end;
$$;

drop trigger if exists cp_admin_audit_logs_no_update on public.cp_admin_audit_logs;
create trigger cp_admin_audit_logs_no_update
  before update on public.cp_admin_audit_logs
  for each row execute function public.cp_block_audit_log_mutation();

drop trigger if exists cp_admin_audit_logs_no_delete on public.cp_admin_audit_logs;
create trigger cp_admin_audit_logs_no_delete
  before delete on public.cp_admin_audit_logs
  for each row execute function public.cp_block_audit_log_mutation();

create or replace function public.cp_touch_updated_at()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists cp_customers_touch_updated_at on public.cp_customers;
create trigger cp_customers_touch_updated_at
  before update on public.cp_customers
  for each row execute function public.cp_touch_updated_at();

drop trigger if exists cp_licenses_touch_updated_at on public.cp_licenses;
create trigger cp_licenses_touch_updated_at
  before update on public.cp_licenses
  for each row execute function public.cp_touch_updated_at();

-- Harden legacy helper from 001 with pinned empty search_path
create or replace function public.cp_register_device(
  p_fingerprint text,
  p_label       text default null,
  p_platform    jsonb default null
)
returns public.cp_devices
language plpgsql
security definer
set search_path = ''
as $$
declare
  device public.cp_devices;
begin
  insert into public.cp_devices (fingerprint_sha, fingerprint_hash, label, platform, last_seen_at)
  values (p_fingerprint, p_fingerprint, p_label, p_platform, now())
  on conflict (fingerprint_sha)
    do update set label            = coalesce(excluded.label, public.cp_devices.label),
                  platform         = coalesce(excluded.platform, public.cp_devices.platform),
                  fingerprint_hash = coalesce(public.cp_devices.fingerprint_hash, excluded.fingerprint_hash),
                  last_seen_at     = now()
  returning * into device;
  return device;
end;
$$;

-- Revoke EXECUTE on ALL helper functions from PUBLIC, anon, and authenticated
revoke execute on function public.cp_block_audit_log_mutation() from public, anon, authenticated;
revoke execute on function public.cp_touch_updated_at() from public, anon, authenticated;
revoke execute on function public.cp_register_device(text, text, jsonb) from public, anon, authenticated;

-- ═══════════════════════════════════════════════════════════════════════
-- Security Lockdown: Enable RLS everywhere + ZERO anon/authenticated policies
-- (Default deny-all — only service_role bypasses RLS)
-- ═══════════════════════════════════════════════════════════════════════

alter table public.cp_customers        enable row level security;
alter table public.cp_licenses         enable row level security;
alter table public.cp_devices          enable row level security;
alter table public.cp_payments         enable row level security;
alter table public.cp_webhook_events   enable row level security;
alter table public.cp_revocations      enable row level security;
alter table public.cp_admin_audit_logs enable row level security;
alter table public.cp_system_flags     enable row level security;

-- Drop legacy 001 owner policies so public schema enforces strict zero direct DB access
drop policy if exists cp_devices_owner_select  on public.cp_devices;
drop policy if exists cp_licenses_owner_select on public.cp_licenses;
drop policy if exists cp_payments_owner_select on public.cp_payments;

-- Explicitly revoke table privileges from anon & authenticated as defense-in-depth
revoke all on table public.cp_customers        from anon, authenticated;
revoke all on table public.cp_licenses         from anon, authenticated;
revoke all on table public.cp_devices          from anon, authenticated;
revoke all on table public.cp_payments         from anon, authenticated;
revoke all on table public.cp_webhook_events   from anon, authenticated;
revoke all on table public.cp_revocations      from anon, authenticated;
revoke all on table public.cp_admin_audit_logs from anon, authenticated;
revoke all on table public.cp_system_flags     from anon, authenticated;


-- ============================================================
-- FILE: 003_financial_hardening_and_revocations.sql
-- ============================================================

-- ═══════════════════════════════════════════════════════════════════════
-- SABOOT.in — Financial Hardening, Revocations & Immutable Audit Log
-- Supabase PostgreSQL migration 003 (additive on top of 001 + 002_admin_control_plane)
-- ═══════════════════════════════════════════════════════════════════════

-- ── Extend cp_licenses for subscription lifecycle & out-of-order precedence ──
alter table public.cp_licenses
  add column if not exists subscription_id   text unique,
  add column if not exists renews_at         timestamptz,
  add column if not exists cancelled_at      timestamptz,
  add column if not exists revoked_at        timestamptz,
  add column if not exists revocation_reason text,
  add column if not exists last_event_at     bigint;

alter table public.cp_licenses drop constraint if exists cp_licenses_status_check;
alter table public.cp_licenses
  add constraint cp_licenses_status_check check (
    status in (
      'active',
      'authenticated',
      'payment_failed',
      'halted',
      'cancelled',
      'expired',
      'refunded',
      'revoked'
    )
  );

create index if not exists cp_licenses_payment_id_idx on public.cp_licenses (razorpay_payment_id);
create index if not exists cp_licenses_sub_id_idx     on public.cp_licenses (subscription_id);

-- ── Extend cp_payments for subscription charges & failure reasons ───────
alter table public.cp_payments
  add column if not exists error_code        text,
  add column if not exists error_description text,
  add column if not exists subscription_id   text;

-- ── Extend cp_webhook_events for price/currency alerts & event timestamps ──
alter table public.cp_webhook_events
  add column if not exists alert_reason     text,
  add column if not exists event_created_at bigint;

-- ── Extend cp_revocations (created in 002_admin_control_plane.sql) ──────
create table if not exists public.cp_revocations (
  jti        text primary key,
  reason     text not null,
  revoked_by text not null default 'razorpay-webhook',
  revoked_at timestamptz not null default now()
);

alter table public.cp_revocations
  alter column revoked_by set default 'razorpay-webhook',
  add column if not exists license_id          uuid references public.cp_licenses (id) on delete set null,
  add column if not exists razorpay_payment_id text,
  add column if not exists source_event        text not null default 'manual_admin';

comment on table public.cp_revocations is
  'Revoked license JWT IDs (jti) populated on refund, chargeback/dispute, or admin ban.';
create index if not exists cp_revocations_payment_idx on public.cp_revocations (razorpay_payment_id);

-- ── Immutable append-only webhook/financial audit log (service_role only) ──
create table if not exists public.cp_license_audit_log (
  id                  uuid primary key default gen_random_uuid(),
  license_id          uuid references public.cp_licenses (id) on delete set null,
  jti                 text,
  razorpay_payment_id text,
  event_id            text,
  event_type          text not null,
  action              text not null,
  previous_status     text,
  new_status          text,
  details             jsonb not null default '{}'::jsonb,
  created_at          timestamptz not null default now()
);
comment on table public.cp_license_audit_log is
  'Append-only audit trail for license issuance, renewals, alerts, and revocations.';

create or replace function public.cp_prevent_audit_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'cp_license_audit_log is immutable; % is forbidden', tg_op
    using errcode = '42501';
end;
$$;

drop trigger if exists trg_cp_license_audit_immutable on public.cp_license_audit_log;
create trigger trg_cp_license_audit_immutable
  before update or delete on public.cp_license_audit_log
  for each row execute function public.cp_prevent_audit_mutation();

-- ── Defense-in-depth RLS & privilege lockdown (matches 002) ─────────────
alter table public.cp_revocations       enable row level security;
alter table public.cp_license_audit_log enable row level security;

revoke execute on function public.cp_prevent_audit_mutation() from public, anon, authenticated;
revoke all on table public.cp_license_audit_log from anon, authenticated;
revoke all on table public.cp_revocations       from anon, authenticated;


-- ============================================================
-- FILE: 004_security_rate_limiting.sql
-- ============================================================

-- ═══════════════════════════════════════════════════════════════════════
-- SABOOT.in — Distributed Rate Limiting (PostgreSQL RPC, Zero New Deps)
-- Supabase PostgreSQL migration 004 (additive on top of 001 + 002 + 003)
--
-- Security Model:
--   * Stores ONLY SHA-256 hashed bucket keys (never plaintext IPs or emails).
--   * Atomic fixed/rolling window increment safe across concurrent Edge isolates.
--   * RLS enabled with ZERO anon/authenticated policies (service_role only).
-- ═══════════════════════════════════════════════════════════════════════

create table if not exists public.cp_rate_limits (
  bucket_key   text primary key,
  window_start timestamptz not null default now(),
  hit_count    int not null default 1 check (hit_count >= 0)
);

comment on table public.cp_rate_limits is
  'Distributed Edge Function rate-limit counters keyed strictly by SHA-256 hashes.';

create index if not exists cp_rate_limits_window_start_idx
  on public.cp_rate_limits (window_start);

alter table public.cp_rate_limits enable row level security;
revoke all on table public.cp_rate_limits from public, anon, authenticated;

create or replace function public.cp_check_rate_limit(
  p_key            text,
  p_max_requests   int,
  p_window_seconds int
)
returns table (
  allowed             boolean,
  remaining           int,
  retry_after_seconds int
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now           timestamptz := now();
  v_window        interval := make_interval(secs => greatest(1, p_window_seconds));
  v_max           int := greatest(1, p_max_requests);
  v_row           public.cp_rate_limits%rowtype;
  v_retry_seconds int;
begin
  if p_key is null or length(p_key) < 4 or length(p_key) > 256 then
    raise exception 'Invalid rate-limit bucket key' using errcode = '22023';
  end if;

  insert into public.cp_rate_limits as rl (bucket_key, window_start, hit_count)
  values (p_key, v_now, 1)
  on conflict (bucket_key) do update
    set window_start = case
          when rl.window_start + v_window <= v_now then v_now
          else rl.window_start
        end,
        hit_count = case
          when rl.window_start + v_window <= v_now then 1
          else rl.hit_count + 1
        end
  returning * into v_row;

  if v_row.hit_count <= v_max then
    return query select true, greatest(0, v_max - v_row.hit_count), 0;
  else
    v_retry_seconds := greatest(
      1,
      ceil(extract(epoch from ((v_row.window_start + v_window) - v_now)))::int
    );
    return query select false, 0, v_retry_seconds;
  end if;
end;
$$;

create or replace function public.cp_prune_expired_rate_limits(
  p_older_than_minutes int default 60
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted int;
begin
  delete from public.cp_rate_limits
  where window_start < now() - make_interval(mins => greatest(5, p_older_than_minutes));
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke execute on function public.cp_check_rate_limit(text, int, int) from public, anon, authenticated;
revoke execute on function public.cp_prune_expired_rate_limits(int) from public, anon, authenticated;

grant execute on function public.cp_check_rate_limit(text, int, int) to service_role;
grant execute on function public.cp_prune_expired_rate_limits(int) to service_role;


-- ============================================================
-- FILE: 005_anti_abuse_hardening.sql
-- ============================================================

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


-- ============================================================
-- FILE: 006_admin_contract_fixes.sql
-- ============================================================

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


-- ============================================================
-- FILE: 007_customer_auth_link.sql
-- ============================================================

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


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

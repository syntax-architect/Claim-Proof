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

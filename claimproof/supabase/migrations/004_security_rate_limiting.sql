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

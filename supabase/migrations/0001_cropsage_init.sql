-- CropSage cloud sync. Run once in the Supabase SQL editor (or `supabase db push`).
-- The app never talks to Supabase directly: only the API routes do, with the service-role key.
-- Row level security is enabled on every table with no policies, so the public anon key can read
-- and write nothing; only the service role (server) bypasses RLS.

-- Devices: anonymous farmers. Secrets are stored as a short HMAC lookup (indexed) plus a full HMAC
-- that the server compares in constant time. Plain recovery codes and tokens are never stored.
create table if not exists public.devices (
  id uuid primary key default gen_random_uuid(),
  recovery_lookup text not null unique,
  recovery_hash text not null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create table if not exists public.device_tokens (
  token_lookup text primary key,
  token_hash text not null,
  device_id uuid not null references public.devices(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists device_tokens_device_idx on public.device_tokens(device_id);

create table if not exists public.profiles (
  device_id uuid primary key references public.devices(id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.checks (
  id uuid primary key,
  device_id uuid not null references public.devices(id) on delete cascade,
  kind text not null check (kind in ('leaf', 'field')),
  ts bigint not null,
  result jsonb not null,
  photo_path text,
  created_at timestamptz not null default now()
);
create index if not exists checks_device_ts_idx on public.checks(device_id, ts desc);

-- Fixed-window counters for rate limits, daily usage limits and recovery lockouts.
create table if not exists public.counters (
  key text primary key,
  count integer not null,
  window_start timestamptz not null
);

alter table public.devices enable row level security;
alter table public.device_tokens enable row level security;
alter table public.profiles enable row level security;
alter table public.checks enable row level security;
alter table public.counters enable row level security;

-- Atomically add one to a counter, starting a new window when the old one has expired.
create or replace function public.bump_counter(p_key text, p_window_seconds integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  result integer;
begin
  insert into public.counters as c (key, count, window_start)
  values (p_key, 1, now())
  on conflict (key) do update set
    count = case when c.window_start + make_interval(secs => p_window_seconds) <= now() then 1 else c.count + 1 end,
    window_start = case when c.window_start + make_interval(secs => p_window_seconds) <= now() then now() else c.window_start end
  returning c.count into result;
  return result;
end;
$$;

-- Read a counter without changing it (0 if its window has expired).
create or replace function public.peek_counter(p_key text, p_window_seconds integer)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select count from public.counters
      where key = p_key and window_start + make_interval(secs => p_window_seconds) > now()),
    0);
$$;

-- Only the server (service role) may call the counter functions.
revoke all on function public.bump_counter(text, integer) from public, anon, authenticated;
revoke all on function public.peek_counter(text, integer) from public, anon, authenticated;
grant execute on function public.bump_counter(text, integer) to service_role;
grant execute on function public.peek_counter(text, integer) to service_role;

-- Private bucket for check photos (<device_id>/<check_id>.jpg). No storage policies are added,
-- so only the server can read or write; the app gets 10-minute signed URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('check-photos', 'check-photos', false, 6000000, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 6000000, allowed_mime_types = array['image/jpeg'];

-- Optional housekeeping: old counters can be deleted at any time, e.g. with pg_cron:
--   delete from public.counters where window_start < now() - interval '2 days';

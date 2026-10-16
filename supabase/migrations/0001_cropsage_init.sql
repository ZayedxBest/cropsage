-- CropSage cloud sync. Run once in the Supabase SQL editor (or `supabase db push`).
-- The app never talks to Supabase directly: only the API routes do, with the service role key.
-- Row level security is on with no policies, so the public anon key can read nothing.

create table if not exists public.devices (
  id uuid primary key default gen_random_uuid(),
  recovery_code_hash text not null unique,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

-- A device can be signed in on more than one phone (after using its recovery code).
create table if not exists public.device_tokens (
  token_hash text primary key,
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

alter table public.devices enable row level security;
alter table public.device_tokens enable row level security;
alter table public.profiles enable row level security;
alter table public.checks enable row level security;

-- Private bucket for check photos, stored as <device_id>/<check_id>.<ext>.
insert into storage.buckets (id, name, public)
values ('check-photos', 'check-photos', false)
on conflict (id) do nothing;

-- CropSager rover (step 1: two cameras, captures and their analyses). Run after 0004.
-- Photos live in the check-photos bucket under rover/<rover_id>/<capture_id>.(weed|leaf).jpg and
-- .overlay.png. Only the server (service role) reads or writes these tables.

-- Last heartbeat and camera status per rover.
create table if not exists public.rovers (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  last_seen_at timestamptz not null default now(),
  info jsonb not null default '{}'::jsonb
);

-- One-time codes the rover prints so a phone can link to it (lookup + HMAC, like recovery codes).
create table if not exists public.rover_pair_codes (
  lookup text primary key,
  hash text not null,
  rover_id text not null,
  expires_at timestamptz not null
);

-- Which phones may see a rover's photos and ask it for new ones.
create table if not exists public.rover_links (
  device_id uuid primary key references public.devices(id) on delete cascade,
  rover_id text not null,
  linked_at timestamptz not null default now()
);
create index if not exists rover_links_rover_idx on public.rover_links(rover_id);

-- "Take photos" requests from a phone, picked up by the rover's long poll.
create table if not exists public.capture_requests (
  id uuid primary key,
  rover_id text not null,
  device_id uuid not null references public.devices(id) on delete cascade,
  created_at timestamptz not null default now(),
  status text not null check (status in ('pending', 'taken', 'done', 'failed')),
  capture_id uuid
);
create index if not exists capture_requests_open_idx on public.capture_requests(rover_id, status, created_at);

-- Photo pairs: per photo its status, storage path, error and analysis result.
create table if not exists public.captures (
  id uuid primary key,
  rover_id text not null,
  ts bigint not null,
  source text not null check (source in ('app', 'rover')),
  request_id uuid,
  weed jsonb not null,
  leaf jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists captures_rover_ts_idx on public.captures(rover_id, ts desc);

alter table public.rovers enable row level security;
alter table public.rover_pair_codes enable row level security;
alter table public.rover_links enable row level security;
alter table public.capture_requests enable row level security;
alter table public.captures enable row level security;
grant select, insert, update, delete on public.rovers, public.rover_pair_codes, public.rover_links, public.capture_requests, public.captures to service_role;

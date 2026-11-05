-- Debate progress, so a phone can reconnect to any server instance on EAS Hosting. Run after 0001.
-- Holds the experts' answers only (never photos) and is deleted after 15 minutes.
create table if not exists public.debates (
  id uuid primary key,
  device_id uuid not null references public.devices(id) on delete cascade,
  events jsonb not null default '[]',
  done boolean not null default false,
  updated_at timestamptz not null default now()
);
create index if not exists debates_updated_idx on public.debates(updated_at);
alter table public.debates enable row level security;

-- The server reaches these tables with the service role. Grant it explicitly so this works on
-- Supabase projects that do not expose new tables automatically.
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;

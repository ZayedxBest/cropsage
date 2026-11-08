-- Weed overlays waiting for Save. /api/weeds stores the overlay at
-- check-photos/pending/<device_id>/<id>.png and only sends the id to the phone. Save moves it next to
-- the check's photo; anything not saved within 30 minutes is removed by the server. Run after 0003.
create table if not exists public.pending_overlays (
  id uuid primary key,
  device_id uuid not null references public.devices(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists pending_overlays_created_idx on public.pending_overlays(created_at);
create index if not exists pending_overlays_device_idx on public.pending_overlays(device_id);
alter table public.pending_overlays enable row level security;
grant select, insert, update, delete on public.pending_overlays to service_role;

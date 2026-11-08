-- Weed checks keep the weed service's overlay (the photo with each plant's mask) next to the photo,
-- as <device_id>/<check_id>.overlay.png in the same private bucket. Run after 0002.
alter table public.checks add column if not exists overlay_path text;

update storage.buckets
set allowed_mime_types = array['image/jpeg', 'image/png']
where id = 'check-photos';

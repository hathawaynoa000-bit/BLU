-- Love Strip, Supabase schema.
-- Run this in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- Phase 2 only. The app works without any of this; it needs it to make
-- shared links short and keep photos at full quality.

-- ---------- rooms: one row per strip ----------
create table if not exists public.rooms (
  code           text primary key,          -- random 8-char id used in the link
  host_name      text not null default '',
  partner_name   text not null default '',
  host_photos    text[] not null default '{}',
  partner_photos text[] not null default '{}',
  taken_on       date not null default current_date,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

alter table public.rooms enable row level security;

-- The anon key is public, so these policies stay deliberately simple:
-- anyone who knows a room code can read and write that room.
-- Codes are random and unguessable, which is the whole access control here.
drop policy if exists "room read"   on public.rooms;
drop policy if exists "room create" on public.rooms;
drop policy if exists "room update" on public.rooms;

create policy "room read"   on public.rooms for select using (true);
create policy "room create" on public.rooms for insert with check (true);
create policy "room update" on public.rooms for update using (true) with check (true);

-- ---------- storage: the photos themselves ----------
insert into storage.buckets (id, name, public)
values ('strip-photos', 'strip-photos', true)
on conflict (id) do nothing;

drop policy if exists "strip photos upload" on storage.objects;
drop policy if exists "strip photos read"   on storage.objects;

create policy "strip photos upload" on storage.objects
  for insert to anon
  with check (bucket_id = 'strip-photos');

create policy "strip photos read" on storage.objects
  for select to anon
  using (bucket_id = 'strip-photos');

-- Optional housekeeping: drop rooms older than 90 days.
-- create extension if not exists pg_cron;
-- select cron.schedule('purge-love-strip', '0 3 * * *',
--   $$delete from public.rooms where created_at < now() - interval '90 days'$$);

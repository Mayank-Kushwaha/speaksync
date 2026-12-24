-- SpeakSync: transcripts table, synced live to every signed-in device.
-- Run once in the Supabase dashboard: SQL Editor > New query > paste > Run.

create table if not exists public.transcripts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  text text not null check (char_length(text) between 1 and 20000),
  duration_sec real check (duration_sec is null or duration_sec >= 0),
  device text check (device is null or char_length(device) <= 40),
  created_at timestamptz not null default now()
);

create index if not exists transcripts_user_created_idx
  on public.transcripts (user_id, created_at desc);

-- Row Level Security: a signed-in user only sees, adds and deletes their own rows.
alter table public.transcripts enable row level security;

drop policy if exists "Read own transcripts" on public.transcripts;
create policy "Read own transcripts" on public.transcripts
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Add own transcripts" on public.transcripts;
create policy "Add own transcripts" on public.transcripts
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "Delete own transcripts" on public.transcripts;
create policy "Delete own transcripts" on public.transcripts
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Explicit grants: signed-out visitors get nothing, signed-in users only what
-- the policies above allow. No update: a transcript is fixed once saved.
revoke all on public.transcripts from anon;
grant select, insert, delete on public.transcripts to authenticated;

-- Stream inserts and deletes to subscribed devices (Supabase Realtime).
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'transcripts'
  ) then
    alter publication supabase_realtime add table public.transcripts;
  end if;
end $$;

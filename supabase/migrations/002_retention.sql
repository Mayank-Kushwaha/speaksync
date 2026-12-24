-- SpeakSync: delete transcripts older than 7 days, every day at 03:00 UTC.
-- Run once in the Supabase dashboard: SQL Editor > New query > paste > Run.
-- Uses pg_cron, which Supabase supports (Integrations > Cron in the dashboard).

create extension if not exists pg_cron with schema pg_catalog;

-- cron.schedule with a job name creates the job, or updates it if it exists,
-- so running this file again is safe.
select cron.schedule(
  'speaksync-delete-old-transcripts',
  '0 3 * * *',
  $$ delete from public.transcripts where created_at < now() - interval '7 days' $$
);

-- Check it: select jobname, schedule, active from cron.job;
-- Past runs:  select status, start_time, return_message from cron.job_run_details order by start_time desc limit 5;

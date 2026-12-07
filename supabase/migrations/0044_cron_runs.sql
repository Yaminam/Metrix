-- History of the daily scheduled job, so the admin panel can show real
-- last-run / next-run status instead of guessing.
create table cron_runs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  ok boolean,
  summary jsonb,
  error text
);
create index cron_runs_started_idx on cron_runs (started_at desc);
alter table cron_runs enable row level security;
-- No policies: written by the cron endpoint and read by staff via the service role only.

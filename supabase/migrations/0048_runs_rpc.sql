-- Run engine support: atomic job claiming, stale-job requeue, run totals, one active run per brand.
-- Nothing here schedules work; runs are started by a customer and continued by /api/runs/worker.

-- Stable ordering of jobs inside a run (bulk insert keeps the planned, engine-interleaved order).
alter table check_jobs add column if not exists seq bigint generated always as identity;
create index if not exists check_jobs_run_seq_idx on check_jobs (run_id, seq) where status = 'pending';

-- At most one active run per brand, enforced by the database so two quick clicks cannot both win.
create unique index if not exists runs_one_active_per_project on runs (project_id) where status in ('queued', 'running');

-- Claims up to p_limit pending jobs of an active run. Safe to call from many workers at once:
-- rows locked by another worker are skipped, never waited on.
create or replace function claim_check_jobs(p_run uuid, p_limit int) returns setof check_jobs
language sql security definer set search_path = public as $$
  update check_jobs j
     set status = 'running', locked_at = now(), attempts = j.attempts + 1
   where j.id in (
     select c.id from check_jobs c
      where c.run_id = p_run
        and c.status = 'pending'
        and exists (select 1 from runs r where r.id = p_run and r.status in ('queued', 'running'))
      order by c.seq
      limit greatest(coalesce(p_limit, 0), 0)
      for update skip locked
   )
  returning j.*
$$;

-- Jobs stuck in running (a worker died) go back to pending, or fail after 3 attempts.
-- Returns how many jobs were touched.
create or replace function requeue_stale_check_jobs(p_minutes int default 10) returns int
language plpgsql security definer set search_path = public as $$
declare v_count int;
begin
  with stale as (
    update check_jobs j
       set status = case when j.attempts >= 3 then 'failed' else 'pending' end,
           locked_at = null,
           error = case when j.attempts >= 3 then 'Timed out' else j.error end,
           finished_at = case when j.attempts >= 3 then now() else j.finished_at end
     where j.id in (
       select c.id from check_jobs c
        where c.status = 'running' and c.locked_at < now() - make_interval(mins => greatest(p_minutes, 1))
        for update skip locked
     )
    returning 1
  )
  select count(*) into v_count from stale;
  return v_count;
end $$;

-- One-shot totals for a run: job counts plus what the successful answers cost.
create or replace function run_totals(p_run uuid) returns table (
  pending int, running int, done int, failed int, ok_checks int, credits numeric, cost_usd numeric
)
language sql stable security definer set search_path = public as $$
  select
    (select count(*)::int from check_jobs where run_id = p_run and status = 'pending'),
    (select count(*)::int from check_jobs where run_id = p_run and status = 'running'),
    (select count(*)::int from check_jobs where run_id = p_run and status = 'done'),
    (select count(*)::int from check_jobs where run_id = p_run and status = 'failed'),
    (select count(*)::int from checks where run_id = p_run and status = 'success'),
    (select coalesce(sum(credits), 0) from checks where run_id = p_run and status = 'success'),
    (select coalesce(sum(cost_usd), 0) from checks where run_id = p_run and status = 'success')
$$;

revoke all on function claim_check_jobs(uuid, int), requeue_stale_check_jobs(int), run_totals(uuid) from public, anon, authenticated;
grant execute on function claim_check_jobs(uuid, int), requeue_stale_check_jobs(int), run_totals(uuid) to service_role;

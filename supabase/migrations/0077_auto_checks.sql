-- Auto checks: fully configurable scheduled runs per brand (replaces projects.run_schedule).
--
--  1. auto_checks: any number of schedules per brand (up to 10). Each sets when to run (every N hours
--     inside a time window, at chosen times every day, on chosen weekdays, or on chosen days of the
--     month, in a time zone, between optional start and end dates), what to run (a run type, or a
--     custom set of prompts on a custom set of engines), credit guards (a monthly ceiling, a per-run
--     ceiling, a balance to keep) and who hears about it (off, on a significant change, every run).
--     The scheduler (lib/auto-checks) writes next_run_at and last_*; customers never write the table
--     directly: owners and admins change it through server actions, everyone in the workspace reads it.
--  2. runs.schedule_id links a run to the auto check that started it; runs.kind gains 'custom'.
--  3. Existing daily/weekly schedules become auto checks with the same behaviour, then the old column
--     is switched off (it is kept so older code paths read "off").

-- ── 1. auto_checks ──────────────────────────────────────────────────────────
create table if not exists auto_checks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  org_id uuid not null references orgs(id) on delete cascade,
  name text not null default 'Auto check' check (char_length(name) between 1 and 80),
  enabled boolean not null default true,

  frequency text not null default 'daily' check (frequency in ('hourly', 'daily', 'weekly', 'monthly')),
  interval_hours int not null default 6 check (interval_hours between 1 and 24),
  window_start time not null default '00:00',
  window_end time not null default '23:59',
  run_times time[] not null default '{09:00}',
  days_of_week smallint[] not null default '{0,1,2,3,4,5,6}',
  days_of_month smallint[] not null default '{1}',
  timezone text not null default 'UTC' check (char_length(timezone) between 1 and 64),
  starts_on date,
  ends_on date,

  run_kind text not null default 'standard' check (run_kind in ('quick', 'standard', 'full', 'custom')),
  engine_ids text[],
  prompt_scope text not null default 'all' check (prompt_scope in ('all', 'priority', 'selected')),
  prompt_ids uuid[],

  monthly_credit_cap numeric check (monthly_credit_cap is null or monthly_credit_cap >= 0),
  max_credits_per_run numeric check (max_credits_per_run is null or max_credits_per_run > 0),
  keep_credits numeric check (keep_credits is null or keep_credits >= 0),

  notify text not null default 'changes' check (notify in ('off', 'changes', 'every_run')),
  notify_emails text[] not null default '{}',

  next_run_at timestamptz,
  last_run_at timestamptz,
  last_run_id uuid references runs(id) on delete set null,
  last_status text,
  last_message text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  check (window_end > window_start),
  check (cardinality(run_times) between 1 and 12),
  check (cardinality(days_of_week) between 1 and 7 and days_of_week <@ '{0,1,2,3,4,5,6}'::smallint[]),
  check (cardinality(days_of_month) between 1 and 31
         and days_of_month <@ '{1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31}'::smallint[]),
  check (ends_on is null or starts_on is null or ends_on >= starts_on),
  check (engine_ids is null or cardinality(engine_ids) between 1 and 20),
  check (prompt_scope <> 'selected' or coalesce(cardinality(prompt_ids), 0) >= 1),
  check (cardinality(notify_emails) <= 10)
);

create index if not exists auto_checks_project_idx on auto_checks (project_id, created_at);
create index if not exists auto_checks_due_idx on auto_checks (next_run_at) where enabled;

-- The schedule's workspace is always the brand's workspace.
create or replace function auto_checks_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.org_id := (select org_id from projects where id = new.project_id);
  if new.org_id is null then raise exception 'brand not found'; end if;
  if tg_op = 'INSERT' and (select count(*) from auto_checks where project_id = new.project_id) >= 10 then
    raise exception 'auto_check_limit: a brand can have up to 10 auto checks' using errcode = 'P0001';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists auto_checks_guard on auto_checks;
create trigger auto_checks_guard before insert or update on auto_checks
  for each row execute function auto_checks_guard();

alter table auto_checks enable row level security;
revoke all on auto_checks from anon, authenticated;
grant select on auto_checks to authenticated;
drop policy if exists auto_checks_select_members on auto_checks;
create policy auto_checks_select_members on auto_checks for select using (is_org_member(org_id));
revoke execute on function auto_checks_guard() from public, anon, authenticated;

-- ── 2. runs ─────────────────────────────────────────────────────────────────
alter table runs add column if not exists schedule_id uuid references auto_checks(id) on delete set null;
create index if not exists runs_schedule_idx on runs (schedule_id, created_at desc) where schedule_id is not null;
alter table runs drop constraint if exists runs_kind_check;
alter table runs add constraint runs_kind_check check (kind in ('quick', 'standard', 'full', 'small', 'custom'));

-- ── 3. Carry over the old daily/weekly setting ──────────────────────────────
-- The old scheduler ran a Standard check from the daily cron (21:30 UTC), weekly ones every 7 days,
-- capped by schedule_credit_cap or half the plan's monthly grant.
insert into auto_checks (project_id, org_id, name, frequency, run_times, days_of_week, timezone, run_kind, monthly_credit_cap, next_run_at)
select p.id, p.org_id,
       case p.run_schedule when 'daily' then 'Daily check' else 'Weekly check' end,
       p.run_schedule,
       '{21:30}',
       case p.run_schedule when 'daily' then '{0,1,2,3,4,5,6}'::smallint[] else array[extract(dow from coalesce(p.next_scheduled_at, now()))::smallint] end,
       'UTC', 'standard',
       coalesce(p.schedule_credit_cap, round(coalesce(pl.credits_per_month, 0) * 0.5, 2)),
       p.next_scheduled_at
from projects p
join orgs o on o.id = p.org_id
left join plan_limits pl on pl.plan = o.plan
where p.run_schedule in ('daily', 'weekly')
  and not exists (select 1 from auto_checks a where a.project_id = p.id);

update projects set run_schedule = 'off', next_scheduled_at = null where run_schedule <> 'off';

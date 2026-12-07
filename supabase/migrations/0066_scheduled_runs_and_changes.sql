-- Phase 2 (Delta 2, monitoring): opt-in scheduled runs, and what changed after each run. Idempotent.
--
--  1. projects.run_schedule ('off' | 'daily' | 'weekly'), off by default. A scheduled run is a normal
--     Standard run paid from the customer's own credits; the daily cron starts the ones that are due
--     (lib/runs/schedule.ts). projects.schedule_credit_cap is an optional monthly ceiling for scheduled
--     runs only; null means half the plan's monthly grant. next_scheduled_at is written by the scheduler.
--     The unused check_frequency_hours column (0012) is left in place.
--  2. runs.trigger: 'manual' (a person clicked Run, including the first run after onboarding) or
--     'scheduled'. Scheduled spend per month is summed from it.
--  3. run_changes: one row per finished run, comparing it with the previous comparable run of the same
--     brand (visibility, rank, prompts won and lost, competitor moves, sources gained and lost).
--     Written by the service role only; members can read their own. alerted_at marks the alert email.
--  4. projects.last_digest_at: when the weekly digest for the brand was last sent.

-- ── 1. schedule ─────────────────────────────────────────────────────────────
alter table projects add column if not exists run_schedule text not null default 'off';
alter table projects add column if not exists schedule_credit_cap numeric;
alter table projects add column if not exists next_scheduled_at timestamptz;
alter table projects add column if not exists last_digest_at timestamptz;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'projects_run_schedule_check') then
    alter table projects add constraint projects_run_schedule_check check (run_schedule in ('off', 'daily', 'weekly'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'projects_schedule_credit_cap_check') then
    alter table projects add constraint projects_schedule_credit_cap_check check (schedule_credit_cap is null or schedule_credit_cap >= 0);
  end if;
end $$;

-- A schedule spends the workspace's credits, so only owners and admins may change it. Members can
-- update projects under RLS (0002), so the rule is enforced here, not only in the server action.
-- The scheduler's own column (next_scheduled_at) and last_digest_at are service-role only.
create or replace function guard_project_schedule() returns trigger
language plpgsql as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if (new.run_schedule is distinct from old.run_schedule or new.schedule_credit_cap is distinct from old.schedule_credit_cap)
     and not is_org_admin(new.org_id) then
    raise exception 'Only workspace owners and admins can change scheduled runs.' using errcode = '42501';
  end if;
  if new.next_scheduled_at is distinct from old.next_scheduled_at or new.last_digest_at is distinct from old.last_digest_at then
    raise exception 'These columns are managed by the scheduler.' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists projects_guard_schedule on projects;
create trigger projects_guard_schedule before update on projects
  for each row execute function guard_project_schedule();

create index if not exists projects_schedule_due_idx on projects (next_scheduled_at) where run_schedule <> 'off';

-- ── 2. run trigger ──────────────────────────────────────────────────────────
alter table runs add column if not exists trigger text not null default 'manual';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'runs_trigger_check') then
    alter table runs add constraint runs_trigger_check check (trigger in ('manual', 'scheduled'));
  end if;
end $$;
create index if not exists runs_project_trigger_idx on runs (project_id, trigger, created_at desc);

-- ── 3. run_changes ──────────────────────────────────────────────────────────
create table if not exists run_changes (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null unique references runs(id) on delete cascade,
  previous_run_id uuid references runs(id) on delete set null,
  project_id uuid not null references projects(id) on delete cascade,
  org_id uuid not null references orgs(id) on delete cascade,
  significant boolean not null default false,
  summary jsonb not null default '{}'::jsonb,
  alerted_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists run_changes_project_idx on run_changes (project_id, created_at desc);

alter table run_changes enable row level security;
drop policy if exists "run_changes_select_members" on run_changes;
create policy "run_changes_select_members" on run_changes for select to authenticated using (is_org_member(org_id));
revoke insert, update, delete on run_changes from authenticated, anon;
grant select on run_changes to authenticated;
grant select, insert, update, delete on run_changes to service_role;

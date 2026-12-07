-- Phase 3 (Delta 3 + 4, action and proof). Idempotent.
--
--  1. actions: a gap turned into tracked work. It names the prompts it should move, the competitor
--     it is up against, the evidence it came from (brand and competitor rates), a source-driven fix
--     brief, an owner, a status and a ship date. Members of the workspace can read, create and update
--     actions; owners and admins can delete them. org_id is always taken from the brand, never trusted.
--  2. action_measurements: the proof. When an action is marked shipped the app records a baseline from
--     the last 30 days of answers (no spend) and queues re-measures at +7, +14 and +28 days. A re-measure
--     is a Small run of the action's prompts, paid from the workspace's credits (runs.trigger = 'remeasure').
--     Written by the service role only; members read their own.

-- ── 1. actions ──────────────────────────────────────────────────────────────
create table if not exists actions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references orgs(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  fix_type text not null default 'other' check (fix_type in ('get_listed', 'page_change', 'schema', 'content', 'other')),
  status text not null default 'todo' check (status in ('todo', 'doing', 'shipped', 'dismissed')),
  owner_id uuid references auth.users(id) on delete set null,
  due_date date,
  prompt_ids uuid[] not null default '{}' check (cardinality(prompt_ids) <= 10),
  competitor text check (competitor is null or char_length(competitor) <= 120),
  evidence jsonb not null default '{}'::jsonb,
  brief jsonb not null default '[]'::jsonb,
  notes text check (notes is null or char_length(notes) <= 2000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  shipped_at timestamptz
);
create index if not exists actions_project_idx on actions (project_id, status, created_at desc);

create or replace function actions_before_write() returns trigger
language plpgsql as $$
begin
  -- The workspace always follows the brand, so an action can never point across workspaces.
  new.org_id := (select org_id from projects where id = new.project_id);
  if new.org_id is null then raise exception 'Unknown brand.' using errcode = '23503'; end if;
  if tg_op = 'UPDATE' and new.project_id is distinct from old.project_id then
    raise exception 'An action cannot be moved to another brand.' using errcode = '23514';
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists actions_before_write on actions;
create trigger actions_before_write before insert or update on actions
  for each row execute function actions_before_write();

alter table actions enable row level security;
drop policy if exists "actions_select_members" on actions;
drop policy if exists "actions_insert_members" on actions;
drop policy if exists "actions_update_members" on actions;
drop policy if exists "actions_delete_admins" on actions;
create policy "actions_select_members" on actions for select to authenticated using (is_org_member(org_id));
create policy "actions_insert_members" on actions for insert to authenticated with check (is_org_member(org_id_for_project(project_id)));
create policy "actions_update_members" on actions for update to authenticated using (is_org_member(org_id)) with check (is_org_member(org_id));
create policy "actions_delete_admins" on actions for delete to authenticated using (is_org_admin(org_id));
grant select, insert, update, delete on actions to authenticated;
grant select, insert, update, delete on actions to service_role;

-- ── 2. action_measurements ──────────────────────────────────────────────────
create table if not exists action_measurements (
  id uuid primary key default gen_random_uuid(),
  action_id uuid not null references actions(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  org_id uuid not null references orgs(id) on delete cascade,
  kind text not null check (kind in ('baseline', 'remeasure')),
  offset_days int not null default 0,
  due_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending', 'running', 'done', 'skipped')),
  run_id uuid references runs(id) on delete set null,
  measured_at timestamptz,
  result jsonb,
  note text,
  created_at timestamptz not null default now(),
  unique (action_id, kind, offset_days)
);
create index if not exists action_measurements_due_idx on action_measurements (status, due_at);
create index if not exists action_measurements_run_idx on action_measurements (run_id);

alter table action_measurements enable row level security;
drop policy if exists "action_measurements_select_members" on action_measurements;
create policy "action_measurements_select_members" on action_measurements for select to authenticated using (is_org_member(org_id));
revoke insert, update, delete on action_measurements from authenticated, anon;
grant select on action_measurements to authenticated;
grant select, insert, update, delete on action_measurements to service_role;

-- ── 3. re-measure runs ──────────────────────────────────────────────────────
alter table runs drop constraint if exists runs_trigger_check;
alter table runs add constraint runs_trigger_check check (trigger in ('manual', 'scheduled', 'remeasure'));

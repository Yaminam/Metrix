-- Row Level Security — every org-scoped table is gated on org_members.
-- Reference tables (engines, plan_limits) are readable by any authenticated
-- user and writable only by the service role (bypasses RLS), since pricing
-- and engine catalog changes are admin/deploy actions, not user actions.

-- ─────────────────────────────────────────────────────────────────────────
-- Helper functions (security definer to avoid RLS recursion on org_members)
-- ─────────────────────────────────────────────────────────────────────────

create or replace function is_org_member(target_org_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from org_members
    where org_id = target_org_id and user_id = auth.uid()
  );
$$;

create or replace function is_org_admin(target_org_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from org_members
    where org_id = target_org_id
      and user_id = auth.uid()
      and role in ('owner', 'admin')
  );
$$;

create or replace function org_id_for_project(target_project_id uuid)
returns uuid
language sql
security definer
set search_path = public
stable
as $$
  select org_id from projects where id = target_project_id;
$$;

create or replace function org_id_for_prompt(target_prompt_id uuid)
returns uuid
language sql
security definer
set search_path = public
stable
as $$
  select p.org_id
  from prompts pr
  join projects p on p.id = pr.project_id
  where pr.id = target_prompt_id;
$$;

create or replace function org_id_for_check(target_check_id uuid)
returns uuid
language sql
security definer
set search_path = public
stable
as $$
  select p.org_id
  from checks c
  join prompts pr on pr.id = c.prompt_id
  join projects p on p.id = pr.project_id
  where c.id = target_check_id;
$$;

-- ─────────────────────────────────────────────────────────────────────────
-- New-org bootstrap: creator becomes owner automatically (breaks the
-- chicken-and-egg problem of inserting into org_members under RLS).
-- ─────────────────────────────────────────────────────────────────────────

create or replace function handle_new_org()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into org_members (org_id, user_id, role)
  values (new.id, auth.uid(), 'owner');
  return new;
end;
$$;

create trigger on_org_created
  after insert on orgs
  for each row execute function handle_new_org();

-- ─────────────────────────────────────────────────────────────────────────
-- orgs
-- ─────────────────────────────────────────────────────────────────────────

alter table orgs enable row level security;

create policy "orgs_select_members" on orgs
  for select using (is_org_member(id));

create policy "orgs_insert_any_authenticated" on orgs
  for insert with check (auth.uid() is not null);

create policy "orgs_update_admins" on orgs
  for update using (is_org_admin(id));

-- ─────────────────────────────────────────────────────────────────────────
-- org_members
-- ─────────────────────────────────────────────────────────────────────────

alter table org_members enable row level security;

create policy "org_members_select_members" on org_members
  for select using (is_org_member(org_id));

create policy "org_members_insert_admins" on org_members
  for insert with check (is_org_admin(org_id));

create policy "org_members_update_admins" on org_members
  for update using (is_org_admin(org_id));

create policy "org_members_delete_admins" on org_members
  for delete using (is_org_admin(org_id));

-- ─────────────────────────────────────────────────────────────────────────
-- projects
-- ─────────────────────────────────────────────────────────────────────────

alter table projects enable row level security;

create policy "projects_select_members" on projects
  for select using (is_org_member(org_id));

create policy "projects_insert_members" on projects
  for insert with check (is_org_member(org_id));

create policy "projects_update_members" on projects
  for update using (is_org_member(org_id));

create policy "projects_delete_admins" on projects
  for delete using (is_org_admin(org_id));

-- ─────────────────────────────────────────────────────────────────────────
-- project_engines
-- ─────────────────────────────────────────────────────────────────────────

alter table project_engines enable row level security;

create policy "project_engines_select_members" on project_engines
  for select using (is_org_member(org_id_for_project(project_id)));

create policy "project_engines_insert_members" on project_engines
  for insert with check (is_org_member(org_id_for_project(project_id)));

create policy "project_engines_delete_members" on project_engines
  for delete using (is_org_member(org_id_for_project(project_id)));

-- ─────────────────────────────────────────────────────────────────────────
-- competitors
-- ─────────────────────────────────────────────────────────────────────────

alter table competitors enable row level security;

create policy "competitors_select_members" on competitors
  for select using (is_org_member(org_id_for_project(project_id)));

create policy "competitors_insert_members" on competitors
  for insert with check (is_org_member(org_id_for_project(project_id)));

create policy "competitors_update_members" on competitors
  for update using (is_org_member(org_id_for_project(project_id)));

create policy "competitors_delete_members" on competitors
  for delete using (is_org_member(org_id_for_project(project_id)));

-- ─────────────────────────────────────────────────────────────────────────
-- prompts
-- ─────────────────────────────────────────────────────────────────────────

alter table prompts enable row level security;

create policy "prompts_select_members" on prompts
  for select using (is_org_member(org_id_for_project(project_id)));

create policy "prompts_insert_members" on prompts
  for insert with check (is_org_member(org_id_for_project(project_id)));

create policy "prompts_update_members" on prompts
  for update using (is_org_member(org_id_for_project(project_id)));

create policy "prompts_delete_members" on prompts
  for delete using (is_org_member(org_id_for_project(project_id)));

-- ─────────────────────────────────────────────────────────────────────────
-- checks (read-only for org members — writes come from the backend
-- scheduler via the service role, which bypasses RLS entirely)
-- ─────────────────────────────────────────────────────────────────────────

alter table checks enable row level security;

create policy "checks_select_members" on checks
  for select using (is_org_member(org_id_for_prompt(prompt_id)));

-- ─────────────────────────────────────────────────────────────────────────
-- check_results (read-only for org members, same reasoning as checks)
-- ─────────────────────────────────────────────────────────────────────────

alter table check_results enable row level security;

create policy "check_results_select_members" on check_results
  for select using (is_org_member(org_id_for_check(check_id)));

-- ─────────────────────────────────────────────────────────────────────────
-- usage_counters (read-only for org members, writes via service role only)
-- ─────────────────────────────────────────────────────────────────────────

alter table usage_counters enable row level security;

create policy "usage_counters_select_members" on usage_counters
  for select using (is_org_member(org_id));

-- ─────────────────────────────────────────────────────────────────────────
-- engines / plan_limits — readable by any authenticated user
-- ─────────────────────────────────────────────────────────────────────────

alter table engines enable row level security;

create policy "engines_select_authenticated" on engines
  for select using (auth.uid() is not null);

alter table plan_limits enable row level security;

create policy "plan_limits_select_authenticated" on plan_limits
  for select using (auth.uid() is not null);

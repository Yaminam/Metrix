-- Security hardening from the codebase audit. Idempotent.
--
--  1. report_shares: bind project to org, add an expiry, admins only.
--  2. orgs: database-enforced "one free workspace per user".
--  3. org_members: only owners may create, change or remove owner rows;
--     the last owner cannot be removed or demoted from a client session.
--  4. Function grants: internal metrics helpers are no longer callable by
--     customers; RLS helper functions are no longer callable by anon.

-- ── 1. report_shares ─────────────────────────────────────────────────────
alter table report_shares add column if not exists expires_at timestamptz;

drop policy if exists "report_shares_insert_members" on report_shares;
drop policy if exists "report_shares_update_members" on report_shares;
drop policy if exists "report_shares_insert_admins" on report_shares;
drop policy if exists "report_shares_update_admins" on report_shares;

-- The project must belong to the org named on the row, otherwise a member of
-- org A could point a share at a project of org B.
create policy "report_shares_insert_admins" on report_shares
  for insert with check (
    is_org_admin(org_id)
    and org_id_for_project(project_id) = org_id
  );

create policy "report_shares_update_admins" on report_shares
  for update
  using (is_org_admin(org_id))
  with check (
    is_org_admin(org_id)
    and org_id_for_project(project_id) = org_id
  );

-- ── 2. One free workspace per user ───────────────────────────────────────
-- Mirrors createOrg() in src/app/dashboard/actions.ts, which only checks in
-- the app. Client sessions only (auth.uid() is null for the service role,
-- which staff use to create orgs).
create or replace function enforce_single_trial_org()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  existing int;
begin
  if auth.uid() is null then
    return new;
  end if;

  -- Serialise concurrent inserts by the same user.
  perform pg_advisory_xact_lock(hashtextextended('trial-org:' || auth.uid()::text, 0));

  select count(*) into existing
  from org_members m
  join orgs o on o.id = m.org_id
  where m.user_id = auth.uid()
    and o.plan = 'trial';

  if existing >= 1 then
    raise exception 'The free plan allows one workspace. Upgrade or delete your existing one to create another.'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

drop trigger if exists orgs_single_trial on orgs;
create trigger orgs_single_trial
  before insert on orgs
  for each row execute function enforce_single_trial_org();

-- ── 3. org_members: owner rows belong to owners ──────────────────────────
create or replace function is_org_owner(target_org_id uuid)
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
      and role = 'owner'
  );
$$;

drop policy if exists "org_members_insert_admins" on org_members;
drop policy if exists "org_members_update_admins" on org_members;
drop policy if exists "org_members_delete_admins" on org_members;

create policy "org_members_insert_admins" on org_members
  for insert with check (
    is_org_admin(org_id)
    and (role <> 'owner' or is_org_owner(org_id))
  );

-- Touching an existing owner row, or writing an owner role, needs an owner.
create policy "org_members_update_admins" on org_members
  for update
  using (
    is_org_admin(org_id)
    and (role <> 'owner' or is_org_owner(org_id))
  )
  with check (
    is_org_admin(org_id)
    and (role <> 'owner' or is_org_owner(org_id))
  );

create policy "org_members_delete_admins" on org_members
  for delete using (
    is_org_admin(org_id)
    and (role <> 'owner' or is_org_owner(org_id))
  );

-- A client session cannot leave an org without an owner. Service-role paths
-- (auth.uid() is null: account deletion, staff tools) and org deletion
-- cascades (the org row is already gone) are unaffected.
create or replace function protect_last_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  if old.role = 'owner'
     and (tg_op = 'DELETE' or new.role <> 'owner')
     and exists (select 1 from orgs where id = old.org_id)
     and not exists (
       select 1 from org_members
       where org_id = old.org_id and role = 'owner' and user_id <> old.user_id
     ) then
    raise exception 'An organization must keep at least one owner.'
      using errcode = 'check_violation';
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists org_members_protect_last_owner on org_members;
create trigger org_members_protect_last_owner
  before update or delete on org_members
  for each row execute function protect_last_owner();

-- ── 4. Function grants ───────────────────────────────────────────────────
-- Internal helpers of the metrics_* functions (which are security definer and
-- call them as the function owner). Customers never call them directly, and
-- metrics_own_domains had no membership check.
revoke all on function metrics_own_domains(uuid) from public, anon, authenticated;
revoke all on function metrics_allowed(uuid) from public, anon, authenticated;
grant execute on function metrics_own_domains(uuid) to service_role;
grant execute on function metrics_allowed(uuid) to service_role;

-- RLS helper functions are evaluated with the caller's privileges inside
-- policies, so signed-in users keep execute. Anonymous visitors do not need
-- them and they leak which org owns a project, prompt or check.
revoke all on function is_org_member(uuid) from public, anon;
revoke all on function is_org_admin(uuid) from public, anon;
revoke all on function is_org_owner(uuid) from public, anon;
revoke all on function org_id_for_project(uuid) from public, anon;
revoke all on function org_id_for_prompt(uuid) from public, anon;
revoke all on function org_id_for_check(uuid) from public, anon;
grant execute on function is_org_member(uuid) to authenticated, service_role;
grant execute on function is_org_admin(uuid) to authenticated, service_role;
grant execute on function is_org_owner(uuid) to authenticated, service_role;
grant execute on function org_id_for_project(uuid) to authenticated, service_role;
grant execute on function org_id_for_prompt(uuid) to authenticated, service_role;
grant execute on function org_id_for_check(uuid) to authenticated, service_role;

-- Phase 1 foundations (Delta-4 review). Idempotent.
--
--  1. Trial length. orgs.trial_ends_at was never written, so a trial never ended and the trial
--     emails (lib/billing/trial-emails.ts) never went out. Every org created on the trial plan now
--     gets trial_ends_at = now() + 7 days from a trigger: signed-in users may only insert
--     (id, name, slug) on orgs (0063), so the app cannot set it itself. Existing trial orgs with no
--     end date get seven days from today rather than from their creation date, so nobody is cut
--     off without the "ending soon" email first.
--  2. Brands cannot change workspace. projects_update_members (0002) has no WITH CHECK, so the
--     USING test is reused on the new row: a member of two workspaces could move a brand, with its
--     prompts, answers and share links, from one to the other. No app path moves a brand, so
--     org_id is simply frozen for signed-in users. The service role (staff tooling) is unaffected.

-- ── 1. trial end date ───────────────────────────────────────────────────────
create or replace function set_trial_ends_at() returns trigger
language plpgsql as $$
begin
  if new.plan = 'trial' and new.trial_ends_at is null then
    new.trial_ends_at := now() + interval '7 days';
  end if;
  return new;
end $$;

drop trigger if exists orgs_set_trial_ends_at on orgs;
create trigger orgs_set_trial_ends_at before insert on orgs
  for each row execute function set_trial_ends_at();

update orgs set trial_ends_at = now() + interval '7 days'
  where plan = 'trial' and trial_ends_at is null;

-- ── 2. freeze projects.org_id ───────────────────────────────────────────────
create or replace function prevent_project_org_move() returns trigger
language plpgsql as $$
begin
  if new.org_id is distinct from old.org_id and current_user in ('authenticated', 'anon') then
    raise exception 'A brand cannot be moved to another workspace.' using errcode = '23514';
  end if;
  return new;
end $$;

drop trigger if exists projects_prevent_org_move on projects;
create trigger projects_prevent_org_move before update of org_id on projects
  for each row execute function prevent_project_org_move();

drop policy if exists "projects_update_members" on projects;
create policy "projects_update_members" on projects
  for update using (is_org_member(org_id)) with check (is_org_member(org_id));

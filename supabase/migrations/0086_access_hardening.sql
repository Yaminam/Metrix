-- Access hardening. Idempotent: safe to run twice.
--
--  1. Old report share links (created before 0063 gave them an expiry) never expired. Give each one the
--     same 90-day lifetime new links get, counted from creation, with a 7-day grace so a link in active
--     use is not cut off the moment this runs. Snapshot links with a token but no expiry get the same.
--     (0085 owns the insert-time rules for report_shares; this only backfills existing rows.)
--  2. Removing someone from a workspace takes back what they handed out: the API keys they created, the
--     client-portal access they granted and their unaccepted invitations. The app does this in
--     removeMember (lib/team/revoke-grants.ts); this trigger covers every other path that deletes an
--     org_members row (staff tools, account deletion).
--  3. accept_org_invite re-checks, at acceptance time, what create_org_invite checked at sending time:
--     the workspace is on a paid plan (and not suspended) and the person who sent the invitation is
--     still an owner or admin there. Otherwise a link sent before a downgrade or by a since-removed
--     admin would still add members.
--  4. Demoting an owner/admin to member takes back the same grants as removal (members cannot hand
--     out keys, client access or invitations, so nothing they created should outlive the demotion).
--  5. Seats: plan_limits.max_members (null = unlimited). Trial is 1 (the owner; team members are a
--     paid feature), paid plans stay unlimited as the pricing page promises. Enforced on every insert
--     into org_members under a per-workspace lock, and reported cleanly by accept_org_invite.

-- ── 1. Backfill share expiry ────────────────────────────────────────────────
update report_shares
   set expires_at = greatest(created_at + interval '90 days', now() + interval '7 days')
 where expires_at is null;

update report_snapshots
   set share_expires_at = greatest(coalesce(created_at, now()) + interval '90 days', now() + interval '7 days')
 where share_token is not null and share_expires_at is null;

-- ── 2. Revoke a departing member's grants ───────────────────────────────────
create or replace function revoke_member_grants_on_leave()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update api_keys set revoked_at = now()
   where org_id = old.org_id and created_by = old.user_id and revoked_at is null;
  update client_access set revoked_at = now()
   where org_id = old.org_id and invited_by = old.user_id and revoked_at is null;
  update org_invites set revoked_at = now()
   where org_id = old.org_id and invited_by = old.user_id and accepted_at is null and revoked_at is null;
  return old;
end;
$$;

revoke all on function revoke_member_grants_on_leave() from public, anon, authenticated;

drop trigger if exists org_members_revoke_grants on org_members;
create trigger org_members_revoke_grants
  after delete on org_members
  for each row execute function revoke_member_grants_on_leave();

-- ── 4. Demotion revokes the same grants ─────────────────────────────────────
create or replace function revoke_member_grants_on_demotion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.role in ('owner', 'admin') and new.role not in ('owner', 'admin') then
    update api_keys set revoked_at = now()
     where org_id = new.org_id and created_by = new.user_id and revoked_at is null;
    update client_access set revoked_at = now()
     where org_id = new.org_id and invited_by = new.user_id and revoked_at is null;
    update org_invites set revoked_at = now()
     where org_id = new.org_id and invited_by = new.user_id and accepted_at is null and revoked_at is null;
  end if;
  return new;
end;
$$;

revoke all on function revoke_member_grants_on_demotion() from public, anon, authenticated;

drop trigger if exists org_members_revoke_grants_on_demotion on org_members;
create trigger org_members_revoke_grants_on_demotion
  after update of role on org_members
  for each row execute function revoke_member_grants_on_demotion();

-- ── 5. Seat limits ──────────────────────────────────────────────────────────
alter table plan_limits add column if not exists max_members int check (max_members is null or max_members >= 1);
update plan_limits set max_members = 1 where plan = 'trial';
update plan_limits set max_members = null where plan in ('starter', 'pro', 'advanced');

-- Seats a workspace may have on its current plan (null = unlimited).
create or replace function org_seat_limit(p_org uuid) returns int
language sql stable security definer set search_path = public as $$
  select pl.max_members from plan_limits pl join orgs o on o.plan = pl.plan where o.id = p_org
$$;

revoke all on function org_seat_limit(uuid) from public, anon, authenticated;
grant execute on function org_seat_limit(uuid) to service_role;

create or replace function enforce_member_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_max int;
  v_count int;
begin
  -- Serialise joins per workspace so parallel accepts cannot all see a free seat.
  perform pg_advisory_xact_lock(hashtextextended('org-seats:' || new.org_id::text, 0));
  v_max := org_seat_limit(new.org_id);
  if v_max is null then
    return new;
  end if;
  select count(*) into v_count from org_members where org_id = new.org_id;
  if v_count >= v_max then
    raise exception 'seat_limit: this workspace''s plan allows % member(s)', v_max using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function enforce_member_limit() from public, anon, authenticated;

drop trigger if exists org_members_seat_limit on org_members;
create trigger org_members_seat_limit
  before insert on org_members
  for each row execute function enforce_member_limit();

-- ── 3. accept_org_invite (latest definition: 0060) with plan and inviter checks ──
create or replace function accept_org_invite(
  p_user_id uuid,
  p_token_hash text default null,
  p_invite_id uuid default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inv org_invites%rowtype;
  v_email text;
  v_confirmed timestamptz;
  v_plan text;
  v_suspended timestamptz;
begin
  if p_token_hash is null and p_invite_id is null then
    return jsonb_build_object('ok', false, 'error', 'invite_invalid');
  end if;

  select * into v_inv from org_invites
   where (p_token_hash is not null and token_hash = p_token_hash)
      or (p_token_hash is null and id = p_invite_id)
   for update;

  if not found or v_inv.accepted_at is not null or v_inv.revoked_at is not null then
    return jsonb_build_object('ok', false, 'error', 'invite_invalid');
  end if;
  if v_inv.expires_at <= now() then
    return jsonb_build_object('ok', false, 'error', 'invite_expired');
  end if;

  select lower(email), email_confirmed_at into v_email, v_confirmed from auth.users where id = p_user_id;
  if v_email is null or v_confirmed is null then
    return jsonb_build_object('ok', false, 'error', 'invite_unconfirmed');
  end if;
  if v_email <> v_inv.email then
    return jsonb_build_object('ok', false, 'error', 'invite_email_mismatch');
  end if;

  select plan, suspended_at into v_plan, v_suspended from orgs where id = v_inv.org_id;
  if not found or v_plan is null or v_suspended is not null then
    return jsonb_build_object('ok', false, 'error', 'invite_invalid');
  end if;
  -- Same rule as create_org_invite and reportsAllowed(): team members are a paid feature.
  if v_plan = 'trial' then
    return jsonb_build_object('ok', false, 'error', 'invite_plan_required');
  end if;
  -- The inviter must still be an owner or admin of this workspace.
  if v_inv.invited_by is null or not exists (
    select 1 from org_members
     where org_id = v_inv.org_id and user_id = v_inv.invited_by and role in ('owner', 'admin')
  ) then
    return jsonb_build_object('ok', false, 'error', 'invite_invalid');
  end if;

  -- Seat limit (enforce_member_limit also refuses the insert; this gives a clean error).
  if not exists (select 1 from org_members where org_id = v_inv.org_id and user_id = p_user_id)
     and org_seat_limit(v_inv.org_id) is not null
     and (select count(*) from org_members where org_id = v_inv.org_id) >= org_seat_limit(v_inv.org_id) then
    return jsonb_build_object('ok', false, 'error', 'invite_seat_limit');
  end if;

  -- Already a member (for example added by staff meanwhile): keep the higher
  -- existing role and just close the invite.
  insert into org_members (org_id, user_id, role)
  values (v_inv.org_id, p_user_id, v_inv.role)
  on conflict (org_id, user_id) do nothing;

  update org_invites set accepted_at = now(), accepted_by = p_user_id where id = v_inv.id;
  return jsonb_build_object('ok', true, 'org_id', v_inv.org_id, 'role', v_inv.role);
end;
$$;

revoke all on function accept_org_invite(uuid, text, uuid) from public, anon, authenticated;
grant execute on function accept_org_invite(uuid, text, uuid) to service_role;

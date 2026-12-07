-- Team invitations.
--
-- Until now a workspace could not add a second person: the pricing copy promised
-- "unlimited team members" on paid plans, but there was no way to invite anyone,
-- and the only path onto org_members was a raw insert that any admin could do
-- for any user id, with no consent from the person being added.
--
--  1. org_invites: one pending invite per (org, email). Only a SHA-256 of the
--     token is stored, so a database read never yields a usable link.
--  2. create_org_invite / accept_org_invite: security definer, service_role
--     only. The app authorizes the caller first; the functions re-check the
--     rules that must hold no matter which code path calls them (paid plan,
--     inviter is an owner/admin, invited email matches the accepting account's
--     confirmed email, single use, expiry, revocation).
--  3. Direct client inserts into org_members are removed. Membership is now
--     created only by accepting an invite (or by the existing definer paths:
--     workspace creation and staff tools).
--
-- Idempotent: safe to run twice.

create table if not exists org_invites (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references orgs(id) on delete cascade,
  email text not null check (email = lower(email) and length(email) between 3 and 254),
  role text not null check (role in ('admin', 'member')),
  token_hash text not null unique,
  invited_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  accepted_by uuid references auth.users(id) on delete set null,
  revoked_at timestamptz
);

create unique index if not exists org_invites_one_pending
  on org_invites(org_id, email)
  where accepted_at is null and revoked_at is null;
create index if not exists org_invites_email_idx on org_invites(email) where accepted_at is null and revoked_at is null;

alter table org_invites enable row level security;

drop policy if exists "org_invites_select_admins" on org_invites;
create policy "org_invites_select_admins" on org_invites
  for select using (is_org_admin(org_id));

-- Clients read only (owners and admins see their pending list, without the hash
-- being useful). Every write goes through the service role after authorization.
revoke all on org_invites from anon, authenticated;
grant select (id, org_id, email, role, invited_by, created_at, expires_at, accepted_at, revoked_at) on org_invites to authenticated;

-- ── Membership is created by accepting an invite, not by a raw insert ──────
drop policy if exists "org_members_insert_admins" on org_members;

-- ── create_org_invite ──────────────────────────────────────────────────────
-- Returns the invite id, or raises with a stable message the app maps to copy.
create or replace function create_org_invite(
  p_org_id uuid,
  p_email text,
  p_role text,
  p_token_hash text,
  p_invited_by uuid
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(p_email));
  v_plan text;
  v_id uuid;
begin
  if p_role not in ('admin', 'member') then
    raise exception 'invite_role_invalid';
  end if;
  if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' or length(v_email) > 254 then
    raise exception 'invite_email_invalid';
  end if;
  if not exists (
    select 1 from org_members
    where org_id = p_org_id and user_id = p_invited_by and role in ('owner', 'admin')
  ) then
    raise exception 'invite_forbidden';
  end if;

  select plan into v_plan from orgs where id = p_org_id;
  if v_plan is null then raise exception 'invite_forbidden'; end if;
  if v_plan = 'trial' then raise exception 'invite_plan_required'; end if;

  if exists (
    select 1 from org_members m join auth.users u on u.id = m.user_id
    where m.org_id = p_org_id and lower(u.email) = v_email
  ) then
    raise exception 'invite_already_member';
  end if;

  if (select count(*) from org_invites
      where org_id = p_org_id and accepted_at is null and revoked_at is null and expires_at > now()) >= 50
     and not exists (select 1 from org_invites where org_id = p_org_id and email = v_email and accepted_at is null and revoked_at is null) then
    raise exception 'invite_limit';
  end if;

  -- A resend replaces the old token: the previous link stops working.
  update org_invites set revoked_at = now()
   where org_id = p_org_id and email = v_email and accepted_at is null and revoked_at is null;

  insert into org_invites (org_id, email, role, token_hash, invited_by)
  values (p_org_id, v_email, p_role, p_token_hash, p_invited_by)
  returning id into v_id;
  return v_id;
end;
$$;

-- ── accept_org_invite ──────────────────────────────────────────────────────
-- Accept by token hash (link) or by invite id (dashboard list). Returns
-- {ok, org_id} or {ok:false, error}. Never raises for an expected failure so
-- the app can show one neutral message and not reveal which check failed.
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
  if not exists (select 1 from orgs where id = v_inv.org_id) then
    return jsonb_build_object('ok', false, 'error', 'invite_invalid');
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

-- ── Pending invites for the signed-in account's own email ───────────────────
create or replace function pending_invites_for_user(p_user_id uuid)
returns table (id uuid, org_id uuid, org_name text, role text, expires_at timestamptz)
language sql
security definer
set search_path = public
stable
as $$
  select i.id, i.org_id, o.name, i.role, i.expires_at
  from org_invites i
  join orgs o on o.id = i.org_id
  join auth.users u on u.id = p_user_id
  where lower(u.email) = i.email
    and u.email_confirmed_at is not null
    and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
  order by i.created_at desc
  limit 20;
$$;

revoke all on function create_org_invite(uuid, text, text, text, uuid) from public, anon, authenticated;
revoke all on function accept_org_invite(uuid, text, uuid) from public, anon, authenticated;
revoke all on function pending_invites_for_user(uuid) from public, anon, authenticated;
grant execute on function create_org_invite(uuid, text, text, text, uuid) to service_role;
grant execute on function accept_org_invite(uuid, text, uuid) to service_role;
grant execute on function pending_invites_for_user(uuid) to service_role;

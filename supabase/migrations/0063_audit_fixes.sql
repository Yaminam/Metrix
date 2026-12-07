-- Fixes from the second security review. Idempotent, safe to run twice.
--
--  F2  Trial credits are deny-by-default: a workspace created any way other than the app's
--      guarded createOrg (for example straight through the REST API) starts with zero credits.
--  F3  Only owners can delete a workspace, and a workspace delete can no longer erase the
--      payment records: they are archived first (kept 8 years for GST).
--  F7  A membership row cannot be re-pointed at another user or workspace from a browser session.
--  F16 Creating or re-activating a report share link needs a paid plan in the database as well.
--
-- (F5 and F13 were fixed in 0062, which has not been applied anywhere yet.)

-- ── F2. Trial credits: default deny ──────────────────────────────────────
-- credits_ensure_grant (0062) already gives a blocked trial org 0 credits. Only the DEFAULT changes,
-- so every existing org keeps exactly its current value (guard-blocked orgs stay blocked, everyone
-- else stays unblocked) and only orgs created from now on start blocked. The app's trial guard
-- (src/lib/trial-guard.ts) flips the flag to false with the service role when it allows the grant.
alter table orgs alter column trial_credits_blocked set default true;

-- Customers can insert only (id, name, slug) and update only (name): they can never set the flag.
-- Re-asserted here so a table-level grant added later cannot reopen it.
revoke insert, update on orgs from authenticated, anon;
grant insert (id, name, slug) on orgs to authenticated;
grant update (name) on orgs to authenticated;

-- ── F3. Only owners delete a workspace; billing records survive the delete ─
drop policy if exists "orgs_delete_admins" on orgs;
drop policy if exists "orgs_delete_owners" on orgs;
create policy "orgs_delete_owners" on orgs for delete using (is_org_owner(id));

create table if not exists deleted_org_billing_archive (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  org_name text,
  deleted_at timestamptz not null default now(),
  deleted_by uuid,
  orders jsonb not null default '[]'::jsonb,
  payments jsonb not null default '[]'::jsonb,
  terms jsonb not null default '[]'::jsonb,
  credit_summary jsonb not null default '{}'::jsonb,
  retain_until date not null default ((now() at time zone 'utc')::date + 2922) -- 8 years
);
create index if not exists deleted_org_billing_archive_org_idx on deleted_org_billing_archive (org_id);
alter table deleted_org_billing_archive enable row level security;
revoke all on deleted_org_billing_archive from public, anon, authenticated;
grant select, insert, delete on deleted_org_billing_archive to service_role;

create or replace function archive_org_billing() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- Only workspaces that ever dealt in money leave a record; an empty trial leaves nothing behind.
  if exists (select 1 from razorpay_orders where org_id = old.id and status in ('paid', 'refunded'))
     or exists (select 1 from subscription_payments where org_id = old.id)
     or exists (select 1 from subscription_terms where org_id = old.id) then
    insert into deleted_org_billing_archive (org_id, org_name, deleted_by, orders, payments, terms, credit_summary)
    values (
      old.id, old.name, auth.uid(),
      coalesce((select jsonb_agg(to_jsonb(x)) from razorpay_orders x where x.org_id = old.id), '[]'::jsonb),
      coalesce((select jsonb_agg(to_jsonb(x)) from subscription_payments x where x.org_id = old.id), '[]'::jsonb),
      coalesce((select jsonb_agg(to_jsonb(x)) from subscription_terms x where x.org_id = old.id), '[]'::jsonb),
      jsonb_build_object(
        'plan', old.plan, 'paid_plan', old.paid_plan, 'paid_through', old.paid_through,
        'granted', coalesce((select sum(credits) from credit_ledger where org_id = old.id and kind = 'grant'), 0),
        'addons', coalesce((select sum(credits) from credit_ledger where org_id = old.id and kind = 'addon'), 0),
        'ledger_rows', (select count(*) from credit_ledger where org_id = old.id)
      )
    );
  end if;
  return old;
end $$;

drop trigger if exists orgs_archive_billing on orgs;
create trigger orgs_archive_billing before delete on orgs for each row execute function archive_org_billing();

-- ── F7. Membership rows cannot be moved by a browser session ────────────
-- Admins may change a member's role (owner rules from 0051 still apply) and nothing else.
revoke update on org_members from authenticated, anon;
grant update (role) on org_members to authenticated;

-- Same convention as protect_last_owner: auth.uid() is null for the service role and staff tools.
create or replace function org_members_keep_keys() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if new.user_id is distinct from old.user_id or new.org_id is distinct from old.org_id then
    raise exception 'A membership cannot be moved to another person or workspace.' using errcode = 'check_violation';
  end if;
  return new;
end $$;

drop trigger if exists org_members_keep_keys on org_members;
create trigger org_members_keep_keys before update on org_members for each row execute function org_members_keep_keys();

-- ── F16. Report share links need a paid plan in the database too ───────
-- Same rule as reportsAllowed() in src/lib/reports/plan-gate.ts: any plan except the free trial.
create or replace function org_is_paid(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from orgs where id = p_org and plan is not null and plan <> 'trial')
$$;
revoke all on function org_is_paid(uuid) from public, anon;
grant execute on function org_is_paid(uuid) to authenticated, service_role;

drop policy if exists "report_shares_insert_admins" on report_shares;
drop policy if exists "report_shares_update_admins" on report_shares;

create policy "report_shares_insert_admins" on report_shares
  for insert with check (
    is_org_admin(org_id)
    and org_id_for_project(project_id) = org_id
    and org_is_paid(org_id)
  );

-- A workspace that dropped back to the free plan can still REVOKE a link it created earlier;
-- it cannot create one or switch one back on.
create policy "report_shares_update_admins" on report_shares
  for update
  using (is_org_admin(org_id))
  with check (
    is_org_admin(org_id)
    and org_id_for_project(project_id) = org_id
    and (org_is_paid(org_id) or revoked_at is not null)
  );

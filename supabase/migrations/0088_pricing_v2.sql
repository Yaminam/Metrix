-- Pricing v2 (Oct 2026).
--
--  * New "agency" plan. Staff assign it (Change plan on the org); it is never sold online, so the Dodo,
--    Razorpay and subscription-term plan lists stay as they are. Credits are granted per deal by staff,
--    so its monthly allowance is 0.
--  * Every paid plan tracks 1 brand per workspace. Extra workspaces ("Competitor Strength" on the
--    pricing page) are the new lever: Trial and Starter 1 workspace, Pro 3, Advanced 5, Agency unlimited.
--  * Seats per workspace: Starter 1, Pro 3, Advanced 5, Agency unlimited.
--  * The answer model is set by the plan (Starter fast, Pro better, Advanced latest); the per-brand
--    "upgraded" override is retired.

-- ── 1. Allow 'agency' where a plan is stored ────────────────────────────────
do $$
declare r record;
begin
  for r in
    select c.conrelid::regclass as tbl, c.conname
      from pg_constraint c
     where c.contype = 'c'
       and c.conrelid in ('orgs'::regclass, 'plan_limits'::regclass, 'billing_accounts'::regclass)
       and pg_get_constraintdef(c.oid) like '%''trial''%''advanced''%'
       and pg_get_constraintdef(c.oid) not like '%paid_plan%'
  loop
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
  end loop;
end $$;

alter table orgs add constraint orgs_plan_check
  check (plan in ('trial', 'starter', 'pro', 'advanced', 'agency'));
alter table plan_limits add constraint plan_limits_plan_check
  check (plan in ('trial', 'starter', 'pro', 'advanced', 'agency'));
alter table billing_accounts add constraint billing_accounts_plan_check
  check (plan in ('trial', 'starter', 'pro', 'advanced', 'agency'));

-- ── 2. New limits: workspaces per account, brands per workspace ─────────────
alter table plan_limits add column if not exists max_orgs int check (max_orgs is null or max_orgs >= 1);
alter table plan_limits add column if not exists max_projects_per_org int check (max_projects_per_org is null or max_projects_per_org >= 1);

update plan_limits set max_projects = 1, max_orgs = 1, max_projects_per_org = 1, max_members = 1 where plan = 'trial';
update plan_limits set max_projects = 1, max_orgs = 1, max_projects_per_org = 1, max_members = 1 where plan = 'starter';
update plan_limits set max_projects = 3, max_orgs = 3, max_projects_per_org = 1, max_members = 3 where plan = 'pro';
update plan_limits set max_projects = 5, max_orgs = 5, max_projects_per_org = 1, max_members = 5 where plan = 'advanced';

insert into plan_limits (plan, max_projects, max_prompts, max_engines_per_project, monthly_price_usd, allowed_engines,
                         credits_per_month, priority_prompts, max_members, max_orgs, max_projects_per_org)
values ('agency', 25, 10000, 6, 0, null, 0, 1000, null, null, null)
on conflict (plan) do update set
  max_projects = excluded.max_projects, max_prompts = excluded.max_prompts,
  max_engines_per_project = excluded.max_engines_per_project, monthly_price_usd = excluded.monthly_price_usd,
  allowed_engines = excluded.allowed_engines, credits_per_month = excluded.credits_per_month,
  priority_prompts = excluded.priority_prompts, max_members = excluded.max_members,
  max_orgs = excluded.max_orgs, max_projects_per_org = excluded.max_projects_per_org;

-- ── 3. Workspace limit (replaces "trial = one workspace") ───────────────────
-- Same function and trigger name (orgs_single_trial, 0051) so nothing else has to change. Staff inserts
-- (service role, no auth.uid()) still bypass it.
create or replace function enforce_single_trial_org() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_max int; v_count int;
begin
  if auth.uid() is null then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('trial-org:' || new.billing_account_id::text, 0));
  select pl.max_orgs into v_max from plan_limits pl join billing_accounts a on a.plan = pl.plan where a.id = new.billing_account_id;
  if v_max is null then return new; end if;
  select count(*) into v_count from orgs where billing_account_id = new.billing_account_id;
  if v_count >= v_max then
    if v_max = 1 then
      raise exception 'Your plan includes one workspace. Upgrade for more, or delete your existing one to create another.'
        using errcode = 'check_violation';
    end if;
    raise exception 'Your plan includes % workspaces. Upgrade or delete one to create another.', v_max
      using errcode = 'check_violation';
  end if;
  return new;
end $$;

-- ── 4. Brand limit: per account AND per workspace ───────────────────────────
create or replace function enforce_project_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_acc uuid; v_max int; v_per_org int; v_count int;
begin
  select o.billing_account_id into v_acc from orgs o where o.id = new.org_id;
  perform pg_advisory_xact_lock(hashtextextended('plan-limits:' || coalesce(v_acc, new.org_id)::text, 0));
  select pl.max_projects, pl.max_projects_per_org into v_max, v_per_org
    from plan_limits pl join billing_accounts a on a.plan = pl.plan where a.id = v_acc;
  if v_per_org is not null then
    select count(*) into v_count from projects where org_id = new.org_id;
    if v_count >= v_per_org then
      raise exception 'plan_limit_projects: each workspace tracks % brand(s). Create another workspace to track another brand.', v_per_org
        using errcode = 'P0001';
    end if;
  end if;
  if v_max is null then return new; end if;
  select count(*) into v_count from projects p join orgs o on o.id = p.org_id where o.billing_account_id = v_acc;
  if v_count >= v_max then
    raise exception 'plan_limit_projects: your plan allows up to % brand(s)', v_max using errcode = 'P0001';
  end if;
  return new;
end $$;

revoke execute on function enforce_single_trial_org(), enforce_project_limit() from public, anon, authenticated;

-- ── 5. The plan picks the model; per-brand overrides are retired ────────────
update project_engines set model_tier = null where model_tier is not null;

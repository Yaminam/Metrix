-- Credit and quota hardening found in a loophole review.
--
-- 1. Failed answers the provider still billed (an empty answer, an answer that could not be saved) were
--    free: their cost was dropped. check_jobs.failed_cost_usd now keeps it, and run_totals counts it toward
--    the run's charge (capped by the hold in the app), its cost ceiling and so the day's use. provider_spend
--    counts it toward the global spend cap and provider budgets. A call that failed before the provider
--    reported usage (timeout, 5xx, dropped connection) is estimated; failed_cost_estimated_usd keeps that part.
-- 2. credits_reserve enforces the daily limit (with the account's first-run exemption) under the account's
--    credit lock, so two runs started at once on different brands cannot both slip past it, and refuses an
--    account on a billing hold. The app passes the limit (null = none, e.g. trials).
-- 3. Plan-limit triggers (brands, prompts, engines, priority prompts) counted then inserted without a lock,
--    so parallel inserts could all pass. Each now takes an advisory lock on the billing account first.
-- 4. An "upgraded" model tier picked on Pro survived a downgrade: the trigger only checked it when the tier
--    changed. It is now checked on every write; a stale choice is dropped instead of blocking the write.
-- 5. A late answer, arriving after a stuck run was ended by force and settled, was saved for free. Answers
--    can now only be saved while their run is active and unsettled.
-- 6. Fan-out generation is limited to one per prompt per UTC day by a lease row, inserted before the model
--    is called (the old check read then wrote, so parallel clicks all passed).
-- 7. trial_grants.domain_hash: trials per company email domain are limited (catch-all mailboxes).

-- ── 0. Billing hold (0083 adds the same column; idempotent here so either order works) ──────────────
alter table billing_accounts add column if not exists billing_hold boolean not null default false;

-- ── 1. What failed attempts really cost ───────────────────────────────────────────────────────────────
alter table check_jobs add column if not exists failed_cost_usd numeric not null default 0;
-- The part of failed_cost_usd that is an estimate, not a cost the provider reported: a call that failed
-- after it was sent (timeout, 5xx, dropped connection) is priced at its input plus the full output cap
-- (lib/engines/failure-cost.ts). Already included in failed_cost_usd; kept apart so staff can tell them apart.
alter table check_jobs add column if not exists failed_cost_estimated_usd numeric not null default 0;

-- estimated_credits: the part of `credits` that is only an estimate (a call that failed without a reported
-- cost, e.g. a provider outage). It counts toward the cost ceiling and spend cap, but the customer is not
-- charged for it (finalizeRun subtracts it): an outage on our provider's side is not the customer's fault.
drop function if exists run_totals(uuid);
create or replace function run_totals(p_run uuid) returns table (
  pending int, running int, done int, failed int, ok_checks int, credits numeric, cost_usd numeric, estimated_credits numeric
)
language sql stable security definer set search_path = public as $$
  select
    (select count(*)::int from check_jobs where run_id = p_run and status = 'pending'),
    (select count(*)::int from check_jobs where run_id = p_run and status = 'running'),
    (select count(*)::int from check_jobs where run_id = p_run and status = 'done'),
    (select count(*)::int from check_jobs where run_id = p_run and status = 'failed'),
    (select count(*)::int from checks where run_id = p_run and status = 'success'),
    (select coalesce(sum(credits), 0) from checks where run_id = p_run and status = 'success')
      + (select coalesce(sum(round(failed_cost_usd / 0.01, 2)), 0) from check_jobs where run_id = p_run and failed_cost_usd > 0),
    (select coalesce(sum(cost_usd), 0) from checks where run_id = p_run and status = 'success')
      + (select coalesce(sum(failed_cost_usd), 0) from check_jobs where run_id = p_run and failed_cost_usd > 0),
    (select coalesce(sum(round(failed_cost_estimated_usd / 0.01, 2)), 0) from check_jobs where run_id = p_run and failed_cost_estimated_usd > 0)
$$;
revoke all on function run_totals(uuid) from public, anon, authenticated;
grant execute on function run_totals(uuid) to service_role;

create or replace function provider_spend(p_from timestamptz) returns table (engine_id text, answers bigint, cost_usd numeric)
language sql stable security definer set search_path = public as $$
  select s.engine_id, sum(s.answers)::bigint, coalesce(sum(s.cost), 0)
  from (
    select c.engine_id::text as engine_id, count(*) as answers, coalesce(sum(c.cost_usd), 0) as cost
      from checks c where c.run_at >= p_from and c.status = 'success' group by c.engine_id
    union all
    select j.engine_id::text, 0, coalesce(sum(j.failed_cost_usd), 0)
      from check_jobs j where j.created_at >= p_from and j.failed_cost_usd > 0 group by j.engine_id
  ) s
  group by s.engine_id
$$;
revoke all on function provider_spend(timestamptz) from public, anon, authenticated;
grant execute on function provider_spend(timestamptz) to service_role;

-- ── 2. credits_reserve: daily limit and billing hold under the account lock ──────────────────────────
-- Latest definition: 0076. New trailing parameter, so the old signature is dropped (only the app calls it).
drop function if exists credits_reserve(uuid, uuid, numeric);
create or replace function credits_reserve(p_org uuid, p_run uuid, p_credits numeric, p_daily_limit numeric default null) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_acc uuid := billing_account_of(p_org);
  v_org uuid;
  v_bal numeric; v_period date; v_allow numeric; v_a numeric; v_b numeric; v_take numeric; r record;
  v_today numeric;
begin
  perform pg_advisory_xact_lock(hashtext('credits:' || v_acc::text));
  if coalesce((select billing_hold from billing_accounts where id = v_acc), false) then
    raise exception 'billing_hold: billing for this account is on hold' using errcode = 'P0001';
  end if;
  select coalesce((select org_id from runs where id = p_run), billing_org_or_null(p_org)) into v_org;
  v_bal := credits_ensure_grant(p_org);
  v_period := credit_period_start(v_acc);
  if p_credits <= 0 or v_bal < p_credits then return false; end if;

  -- Daily limit, counted across every workspace on the account: what active runs hold plus what ended runs
  -- were charged, for runs started today (UTC). The account's first run is exempt: nothing else holding
  -- credits and nothing ever charged. Checked here, under the lock, so concurrent starts are serialised.
  if p_daily_limit is not null then
    if exists (
      select 1 from runs rr join orgs o on o.id = rr.org_id
       where (o.billing_account_id = v_acc or rr.org_id = p_org) and rr.id <> p_run
         and ((rr.status in ('queued', 'running') and rr.credits_reserved > 0) or rr.credits_used > 0)
    ) then
      select coalesce(sum(case when rr.status in ('queued', 'running') then rr.credits_reserved else rr.credits_used end), 0) into v_today
        from runs rr join orgs o on o.id = rr.org_id
       where (o.billing_account_id = v_acc or rr.org_id = p_org) and rr.id <> p_run
         and rr.created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc';
      if v_today + p_credits > p_daily_limit + 0.000000001 then
        raise exception 'daily_limit: today''s run limit for this plan is % credits', p_daily_limit using errcode = 'P0001';
      end if;
    end if;
  end if;

  v_allow := credits_allowance_sum(v_acc, v_period);
  v_a := least(greatest(v_allow, 0), p_credits);
  v_b := p_credits - v_a;
  if v_a > 0 then
    insert into credit_ledger (account_id, org_id, period_start, kind, credits, run_id, note)
      values (v_acc, v_org, v_period, 'reserve', -v_a, p_run, 'held for run');
  end if;
  if v_b > 0 then
    for r in
      select a.id, a.credits + coalesce((select sum(u.credits) from credit_ledger u where u.addon_id = a.id), 0) as rem
      from credit_ledger a
      where a.account_id = v_acc and a.kind = 'addon' and (a.expires_at is null or a.expires_at > now())
      order by a.expires_at nulls last, a.created_at, a.id
    loop
      exit when v_b <= 0;
      continue when r.rem <= 0;
      v_take := least(r.rem, v_b);
      insert into credit_ledger (account_id, org_id, period_start, kind, credits, run_id, addon_id, note)
        values (v_acc, v_org, v_period, 'addon_hold', -v_take, p_run, r.id, 'held for run');
      v_b := v_b - v_take;
    end loop;
  end if;
  update runs set credits_reserved = p_credits where id = p_run;
  return true;
end $$;
revoke all on function credits_reserve(uuid, uuid, numeric, numeric) from public, anon, authenticated;
grant execute on function credits_reserve(uuid, uuid, numeric, numeric) to service_role;

-- ── 3. Plan-limit triggers: lock the account, then count (latest definitions: 0076, 0038, 0047) ───────
create or replace function enforce_project_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_acc uuid; v_max int; v_count int;
begin
  select o.billing_account_id into v_acc from orgs o where o.id = new.org_id;
  -- Serialise concurrent inserts on the account, so two parallel inserts cannot both pass the count.
  perform pg_advisory_xact_lock(hashtextextended('plan-limits:' || coalesce(v_acc, new.org_id)::text, 0));
  select pl.max_projects into v_max from plan_limits pl join billing_accounts a on a.plan = pl.plan where a.id = v_acc;
  if v_max is null then return new; end if;
  select count(*) into v_count from projects p join orgs o on o.id = p.org_id where o.billing_account_id = v_acc;
  if v_count >= v_max then
    raise exception 'plan_limit_projects: your plan allows up to % brand(s)', v_max using errcode = 'P0001';
  end if;
  return new;
end $$;

create or replace function enforce_prompt_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_acc uuid; v_max int; v_count int;
begin
  select o.billing_account_id into v_acc from projects p join orgs o on o.id = p.org_id where p.id = new.project_id;
  if v_acc is null then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('plan-limits:' || v_acc::text, 0));
  select pl.max_prompts into v_max from plan_limits pl join billing_accounts a on a.plan = pl.plan where a.id = v_acc;
  if v_max is null then return new; end if;
  select count(*) into v_count from prompts pr join projects pj on pj.id = pr.project_id join orgs o on o.id = pj.org_id
    where o.billing_account_id = v_acc;
  if v_count >= v_max then
    raise exception 'plan_limit_prompts: your plan allows up to % prompts across all brands', v_max using errcode = 'P0001';
  end if;
  return new;
end $$;

-- The upgraded model tier costs more per check. Only Pro and Advanced may use it (canPickUpgradedTier in
-- the app). Checked on EVERY insert and update, not only when the tier changes, so a choice made before a
-- downgrade cannot survive it: a stale "upgraded" is reset to the plan default (null) instead of blocking
-- unrelated writes, and setting it afresh is refused.
create or replace function enforce_engine_rules() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_acc uuid; v_plan text; v_max int; v_allowed text[]; v_count int;
begin
  select p.org_id, o.billing_account_id, coalesce(a.plan, o.plan) into v_org, v_acc, v_plan
    from projects p join orgs o on o.id = p.org_id left join billing_accounts a on a.id = o.billing_account_id
   where p.id = new.project_id;
  if v_org is null then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('plan-limits:' || coalesce(v_acc, v_org)::text, 0));
  select pl.max_engines_per_project, pl.allowed_engines into v_max, v_allowed from plan_limits pl where pl.plan = v_plan;

  if tg_op = 'INSERT' or new.engine_id is distinct from old.engine_id then
    if v_allowed is not null and not (new.engine_id = any (v_allowed)) then
      raise exception 'plan_limit_engines: your plan only includes % — upgrade to unlock the other engines', array_to_string(v_allowed, ' and ') using errcode = 'P0001';
    end if;
  end if;

  if tg_op = 'INSERT' then
    -- BEFORE INSERT fires even for ON CONFLICT re-inserts; an engine already enabled isn't "adding one".
    if exists (select 1 from project_engines where project_id = new.project_id and engine_id = new.engine_id) then
      if new.model_tier = 'upgraded' and coalesce(v_plan, 'trial') not in ('pro', 'advanced') then
        raise exception 'plan_limit_model: the upgraded model is available on Pro and Advanced' using errcode = 'P0001';
      end if;
      return new;
    end if;
    if v_max is not null then
      select count(*) into v_count from project_engines where project_id = new.project_id;
      if v_count >= v_max then
        raise exception 'plan_limit_engines: your plan allows up to % engines per brand', v_max using errcode = 'P0001';
      end if;
    end if;
  end if;

  if new.model_tier = 'upgraded' and coalesce(v_plan, 'trial') not in ('pro', 'advanced') then
    if tg_op = 'UPDATE' and old.model_tier = 'upgraded' then
      new.model_tier := null;
    else
      raise exception 'plan_limit_model: the upgraded model is available on Pro and Advanced' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;

create or replace function enforce_priority_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_acc uuid; v_plan text; v_max int; v_count int;
begin
  if not new.is_priority then return new; end if;
  select p.org_id, o.billing_account_id, coalesce(a.plan, o.plan) into v_org, v_acc, v_plan
    from projects p join orgs o on o.id = p.org_id left join billing_accounts a on a.id = o.billing_account_id
   where p.id = new.project_id;
  if v_org is not null then
    perform pg_advisory_xact_lock(hashtextextended('plan-limits:' || coalesce(v_acc, v_org)::text, 0));
  end if;
  select pl.priority_prompts into v_max from plan_limits pl where pl.plan = v_plan;
  select count(*) into v_count from prompts where project_id = new.project_id and is_priority and id is distinct from new.id;
  if v_max is not null and v_count >= v_max then
    raise exception 'plan_limit_priority: your plan allows % priority prompts. Upgrade to add more.', v_max using errcode = 'P0001';
  end if;
  return new;
end $$;

revoke execute on function enforce_project_limit(), enforce_prompt_limit(), enforce_engine_rules(), enforce_priority_limit()
  from public, anon, authenticated;

-- Drop "upgraded" choices the current plan no longer allows (back to the plan default).
update project_engines pe set model_tier = null
  from projects p join orgs o on o.id = p.org_id left join billing_accounts a on a.id = o.billing_account_id
 where pe.project_id = p.id and pe.model_tier = 'upgraded' and coalesce(a.plan, o.plan) not in ('pro', 'advanced');

-- ── 5. Answers are saved only while their run is active and unsettled ────────────────────────────────
create or replace function checks_require_active_run() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.run_id is null then return new; end if;
  if not exists (select 1 from runs where id = new.run_id and status in ('queued', 'running'))
     or exists (select 1 from credit_ledger where run_id = new.run_id and kind in ('release', 'debit', 'addon_release', 'addon_debit')) then
    raise exception 'run_not_active: answers are only saved while their run is active' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists checks_require_active_run on checks;
create trigger checks_require_active_run before insert on checks for each row execute function checks_require_active_run();
revoke execute on function checks_require_active_run() from public, anon, authenticated;

-- ── 6. Fan-out: one generation per prompt per UTC day ────────────────────────────────────────────────
create table if not exists fanout_leases (
  prompt_id uuid not null references prompts(id) on delete cascade,
  day date not null,
  created_at timestamptz not null default now(),
  primary key (prompt_id, day)
);
alter table fanout_leases enable row level security;
-- No policies: only the service role (the server action) reads or writes leases.
revoke all on fanout_leases from public, anon, authenticated;
grant select, insert, delete on fanout_leases to service_role;

-- ── 7. Trials per company email domain ───────────────────────────────────────────────────────────────
alter table trial_grants add column if not exists domain_hash text;
create index if not exists trial_grants_domain_idx on trial_grants (domain_hash, created_at desc) where domain_hash is not null and allowed;

-- Billing hardening found in a loophole review.
--
-- 1. Upgrade credits are prorated. An upgrade used to top the running cycle up to the new plan's FULL
--    monthly allowance while Dodo charges only the prorated price difference: upgrading on the last day
--    of a cycle and downgrading at renewal bought a month of top-plan credits for a day's price.
--    dodo_sync_plan now adds (new - old allowance) x (days left in the cycle / cycle length), and
--    credits_ensure_grant no longer "restores" such a cycle to a full grant of the new plan.
-- 2. Staff-only billing columns (internal notes, review flags and reasons, the Dodo customer id) are no
--    longer readable by customers or their workspace members. Column-level SELECT replaces table SELECT.

-- ── 1a. credits_ensure_grant: no full "restore" in a cycle that had a prorated upgrade ──
create or replace function credits_ensure_grant(p_org uuid) returns numeric
language plpgsql security definer set search_path = public as $$
declare
  v_acc uuid := billing_account_of(p_org);
  v_org uuid := billing_org_or_null(p_org);
  a billing_accounts%rowtype;
  t subscription_terms;
  v_period date;
  v_credits int;
  v_net numeric;
  v_today date := (now() at time zone 'utc')::date;
begin
  select * into a from billing_accounts where id = v_acc;
  if not found then return 0; end if;
  v_period := credit_period_start(v_acc);
  if v_period is null then return 0; end if;

  if a.plan = 'trial' then
    select credits_per_month into v_credits from plan_limits where plan = 'trial';
    if coalesce(a.trial_credits_blocked, false) then v_credits := 0; end if;
    insert into credit_ledger (account_id, org_id, period_start, kind, credits, note)
      values (v_acc, v_org, v_period, 'grant', coalesce(v_credits, 0), 'plan allowance')
      on conflict (account_id, period_start) where kind = 'grant' and not legacy do nothing;
    -- An account that was checked while still blocked holds a zero grant. When the service role later
    -- unblocks it (the trial guard allowing the grant, or staff restoring it) the allowance is restored
    -- here, up to one full grant, so an unblocked trial never stays at zero.
    if coalesce(v_credits, 0) > 0 then
      select coalesce(sum(credits), 0) into v_net from credit_ledger
        where account_id = v_acc and period_start = v_period and not legacy
          and (kind in ('grant', 'reversal') or (kind = 'topup' and ref like 'regrant:%'));
      if v_net < v_credits then
        insert into credit_ledger (account_id, org_id, period_start, kind, credits, ref, note)
          values (v_acc, v_org, v_period, 'topup', v_credits - v_net, 'regrant:trial:' || v_period, 'trial allowance restored after the account was unblocked')
          on conflict (account_id, ref) where ref is not null and not legacy do nothing;
      end if;
    end if;
  elsif exists (select 1 from subscription_terms where account_id = v_acc and not legacy) then
    select * into t from billing_active_term(v_acc, v_today);
    -- Grace, lapse or a voided term: no new grant. Unused credits stay usable.
    if t.id is not null then
      select credits_per_month into v_credits from plan_limits where plan = t.plan;
      insert into credit_ledger (account_id, org_id, period_start, kind, credits, note)
        values (v_acc, v_org, v_period, 'grant', coalesce(v_credits, 0), 'plan allowance')
        on conflict (account_id, period_start) where kind = 'grant' and not legacy do nothing;
      -- A refunded purchase leaves its (reversed) grant in the cycle, and the one-grant-per-cycle rule blocks
      -- a second grant row when the customer buys again inside the same cycle. Restore the allowance up to
      -- ONE full grant, counting reversals, so credits issued for a cycle never exceed what was paid for.
      select coalesce(sum(credits), 0) into v_net from credit_ledger
        where account_id = v_acc and period_start = v_period and not legacy
          and (kind in ('grant', 'reversal') or (kind = 'topup' and ref like 'regrant:%'));
      -- A cycle that already got a prorated upgrade top-up is not "restored" to a full grant of the
      -- new plan: that would hand out a whole month of the higher plan for a few days' price (0080).
      if v_net < coalesce(v_credits, 0) and not exists (
        select 1 from credit_ledger where account_id = v_acc and period_start = v_period and not legacy and ref like 'upgrade:%'
      ) then
        insert into credit_ledger (account_id, org_id, period_start, kind, credits, ref, note)
          values (v_acc, v_org, v_period, 'topup', coalesce(v_credits, 0) - v_net, 'regrant:' || t.id, 'allowance restored after a refunded purchase')
          on conflict (account_id, ref) where ref is not null and not legacy do nothing;
      end if;
    end if;
  else
    select credits_per_month into v_credits from plan_limits where plan = a.plan;
    insert into credit_ledger (account_id, org_id, period_start, kind, credits, note)
      values (v_acc, v_org, v_period, 'grant', coalesce(v_credits, 0), 'plan allowance')
      on conflict (account_id, period_start) where kind = 'grant' and not legacy do nothing;
  end if;
  return credits_balance(v_acc);
end $$;


-- ── 1b. dodo_sync_plan: switch the running term's plan and add a prorated top-up ──
create or replace function dodo_sync_plan(p_account uuid, p_plan text, p_cycle text) returns text
language plpgsql security definer set search_path = public as $$
declare
  t subscription_terms;
  v_new uuid;
  v_today date := (now() at time zone 'utc')::date;
  v_period date;
  v_cycle_end date;
  v_old numeric;
  v_newc numeric;
  v_topup numeric;
begin
  if p_plan not in ('starter', 'pro', 'advanced') or p_cycle not in ('monthly', 'annual') then return 'bad_plan'; end if;
  perform pg_advisory_xact_lock(hashtext('credits:' || p_account::text));
  select * into t from billing_active_term(p_account, v_today);
  if t.id is null or t.source <> 'dodo' then return 'no_term'; end if;
  if t.plan = p_plan and t.cycle = p_cycle then return 'unchanged'; end if;
  if t.cycle <> p_cycle then
    update billing_accounts set billing_review = true,
      billing_review_reason = coalesce(billing_review_reason, 'Dodo subscription changed billing period mid-term (' || t.cycle || ' to ' || p_cycle || ')')
      where id = p_account;
    return 'cycle_changed';
  end if;

  -- The running cycle keeps the allowance it was granted on the old plan.
  perform credits_ensure_grant(p_account);
  v_period := credit_period_start(p_account);

  update subscription_terms set voided_at = now(), void_reason = 'plan changed to ' || p_plan where id = t.id;
  insert into subscription_terms (account_id, org_id, plan, cycle, months, term_start, term_end, source, ref)
    values (t.account_id, t.org_id, p_plan, t.cycle, t.months, t.term_start, t.term_end, 'dodo', 'plan_change:' || coalesce(t.ref, t.id::text))
    returning id into v_new;
  update billing_accounts set paid_plan = p_plan, plan = p_plan where id = p_account;

  -- Prorated top-up for the rest of this cycle only; the next cycles are granted at the new plan.
  select credits_per_month into v_old from plan_limits where plan = t.plan;
  select credits_per_month into v_newc from plan_limits where plan = p_plan;
  v_cycle_end := least(t.term_end, (v_period + interval '1 month')::date);
  if v_period is not null and v_cycle_end > v_period and coalesce(v_newc, 0) > coalesce(v_old, 0) then
    v_topup := round((v_newc - v_old) * greatest(0, v_cycle_end - v_today)::numeric / (v_cycle_end - v_period), 2);
    if v_topup > 0 then
      insert into credit_ledger (account_id, org_id, period_start, kind, credits, ref, note)
        values (p_account, t.org_id, v_period, 'topup', v_topup, 'upgrade:' || v_new,
                'prorated upgrade ' || t.plan || ' to ' || p_plan || ' (' || (v_cycle_end - v_today) || ' of ' || (v_cycle_end - v_period) || ' days)')
        on conflict (account_id, ref) where ref is not null and not legacy do nothing;
    end if;
  end if;
  return 'changed';
end $$;

revoke all on function dodo_sync_plan(uuid, text, text) from public, anon, authenticated;
grant execute on function dodo_sync_plan(uuid, text, text) to service_role;

-- ── 2. Staff-only billing columns ──
-- billing_accounts: customers read their plan and dates, not staff notes, review flags or Dodo ids.
revoke select on billing_accounts from authenticated, anon;
grant select (id, owner_id, plan, paid_plan, billing_cycle, subscription_source, subscription_started_on, paid_through,
              grace_days, payment_reminders_from, trial_ends_at, trial_email_stage, trial_credits_blocked, created_at)
  on billing_accounts to authenticated;

-- orgs keeps a synced copy of the billing fields: same rule. Every other column stays readable as before.
do $$
declare
  v_cols text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into v_cols
  from information_schema.columns
  where table_schema = 'public' and table_name = 'orgs'
    and column_name not in ('billing_notes', 'billing_review', 'billing_review_reason', 'dodo_customer_id');
  execute 'revoke select on orgs from authenticated, anon';
  execute format('grant select (%s) on orgs to authenticated', v_cols);
end $$;

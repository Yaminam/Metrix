-- Dodo payment hardening found in a loophole review.
--
-- 1. billing_accounts.billing_hold: set while a chargeback is open (and kept after one is lost). Credit use
--    refuses while it is set (credits_reserve, 0084). Service role only: customers can neither read nor write it.
-- 2. dodo_reverse_payment(): a full refund or a lost chargeback takes back what the payment bought. Its term
--    is voided, the allowance of the cycle running now (or an add-on's unused credits) is reversed, and the
--    account's plan is brought back in line with the terms that remain (the free plan if none covers today).
--    Same rules as credits_reverse_for_order (0076), keyed on the Dodo payment. For the prorated charge of an
--    upgrade the upgrade itself is undone: the upgraded term is voided, the lower-plan term it replaced is put
--    back for the rest of the period and the upgrade's extra credits are reversed (the caller moves the Dodo
--    subscription back to the lower product). Cases it can't match (the plan changed again since, or the
--    period is over) still go to staff review.
-- 3. dodo_apply_payment(): a payment already on record for review stays there ('needs_review', not
--    'already_applied'), and an upgrade that replaces a running term now also replaces a Dodo term whose
--    subscription was cancelled but is still running (it used to overlap and land in review).
-- 4. dodo_webhook_events: webhook ids already handled, so a redelivered event is acknowledged without work.

-- ── 1. Billing hold ─────────────────────────────────────────────────────────
alter table billing_accounts add column if not exists billing_hold boolean not null default false;
-- Not in the column-level SELECT grant (0080), and clients have no UPDATE on billing_accounts (0076);
-- revoked explicitly so a later table-level grant can't hand it out by accident.
revoke update (billing_hold) on billing_accounts from anon, authenticated;

-- ── 2. Reverse one Dodo payment ─────────────────────────────────────────────
create or replace function dodo_reverse_payment(p_payment_id text, p_reason text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  p dodo_payments%rowtype;
  t subscription_terms;
  prev subscription_terms;
  act subscription_terms;
  a credit_ledger%rowtype;
  v_ref text := 'reversal:dodo:' || p_payment_id;
  v_reason text := coalesce(nullif(p_reason, ''), 'refund');
  -- Ends the void_reason of the upgraded term this payment's reversal voided (how a re-run finds it).
  v_undone text := ': upgrade undone, Dodo payment ' || p_payment_id;
  v_why text;
  v_period date; v_grant numeric; v_sum numeric; v_rev numeric := 0; v_rem numeric; v_spent boolean := false; v_inflight numeric := 0;
  v_old numeric;
  v_max_end date;
  v_today date := (now() at time zone 'utc')::date;
begin
  select * into p from dodo_payments where dodo_payment_id = p_payment_id;
  if not found then return jsonb_build_object('result', 'not_found'); end if;
  perform pg_advisory_xact_lock(hashtext('credits:' || p.account_id::text));
  -- One reversal per payment, whatever ends it (a refund and then a lost chargeback must not take twice).
  update dodo_payments set status = 'refunded' where id = p.id;

  if p.status = 'needs_review' then
    -- Nothing was applied for it.
    return jsonb_build_object('result', 'nothing_applied');
  end if;

  if p.kind = 'addon' then
    -- Credit add-on: take back what is left of it.
    select * into a from credit_ledger where account_id = p.account_id and kind = 'addon' and ref = 'addon:dodo:' || p_payment_id;
    if found then
      v_rem := a.credits + coalesce((select sum(u.credits) from credit_ledger u where u.addon_id = a.id), 0);
      v_rev := greatest(v_rem, 0);
      v_spent := v_rev < a.credits;
      select coalesce(-sum(l.credits), 0) into v_inflight from credit_ledger l
        where l.addon_id = a.id and l.kind = 'addon_hold'
          and not exists (select 1 from credit_ledger d where d.run_id = l.run_id and d.addon_id = a.id and d.kind in ('addon_release', 'addon_debit'));
      if v_rev > 0 then
        insert into credit_ledger (account_id, org_id, period_start, kind, credits, addon_id, ref, note)
          values (p.account_id, p.org_id, a.period_start, 'addon_reversal', -v_rev, a.id, v_ref, 'reversed: ' || v_reason)
          on conflict (account_id, ref) where ref is not null and not legacy do nothing;
      end if;
      if v_spent or v_inflight > 0 then
        update billing_accounts set billing_review = true,
          billing_review_reason = coalesce(billing_review_reason, v_reason || ': add-on ' || p_payment_id
            || case when v_spent then ' (some credits already used)' else '' end
            || case when v_inflight > 0 then ' (a run was holding some of it)' else '' end) where id = p.account_id;
      end if;
    end if;
    return jsonb_build_object('result', 'reversed', 'credits_reversed', v_rev, 'some_used', v_spent, 'run_in_flight', v_inflight > 0);
  end if;

  -- Runs that hold credits right now: their unused part comes back on settle, so a reversed allowance is
  -- capped at what is settled today (never negative) and the account is flagged to be re-checked.
  select coalesce(-sum(l.credits), 0) into v_inflight from credit_ledger l
    where l.account_id = p.account_id and l.kind in ('reserve', 'addon_hold') and not l.legacy
      and not exists (select 1 from credit_ledger d where d.run_id = l.run_id and d.kind in ('release', 'debit', 'addon_release', 'addon_debit'));

  if p.kind = 'plan_change' then
    -- The prorated difference of an upgrade: the upgrade is undone. dodo_sync_plan (0082) voided the running
    -- term whole ('plan changed to <plan>') and inserted a copy on the higher plan with the same dates (ref
    -- 'plan_change:<ref of the term it replaced>'), plus a prorated top-up ('upgrade:<copy id>'). Inverted
    -- here: the copy is voided, the replaced term is put back (the lower plan covers the rest of the period)
    -- and the extra allowance is reversed. The caller moves the Dodo subscription back to the lower product.

    -- Already undone (a refund and then a lost chargeback, or a retried webhook): report it again, take nothing twice.
    select * into t from subscription_terms
      where account_id = p.account_id and not legacy and voided_at is not null and right(coalesce(void_reason, ''), length(v_undone)) = v_undone
      order by voided_at desc limit 1;
    if t.id is not null then
      select * into prev from subscription_terms s
        where s.account_id = p.account_id and not s.legacy and s.id <> t.id and s.term_start = t.term_start and s.term_end = t.term_end
          and (s.ref = regexp_replace(t.ref, '^plan_change:', '') or s.id::text = regexp_replace(t.ref, '^plan_change:', ''))
        order by (s.voided_at is null) desc, s.created_at desc limit 1;
      return jsonb_build_object('result', 'upgrade_reversed', 'already', true, 'subscription_id', p.dodo_subscription_id,
        'from_plan', t.plan, 'plan', prev.plan, 'cycle', coalesce(prev.cycle, t.cycle),
        'credits_reversed', coalesce((select -sum(credits) from credit_ledger where account_id = p.account_id and ref = v_ref and not legacy), 0));
    end if;

    -- The upgraded term this charge paid for: on the charged plan, running today, of the same subscription.
    -- Anything else (the plan changed again since, or the period it was for is over) is left to staff.
    if p.dodo_subscription_id is null then
      v_why := 'no subscription on the payment';
    else
      select * into t from subscription_terms s
        where s.account_id = p.account_id and not s.legacy and s.voided_at is null and s.source = 'dodo'
          and s.plan = p.plan and s.cycle = p.cycle and s.ref like 'plan_change:%'
          and s.term_start <= v_today and s.term_end > v_today
          and exists (select 1 from dodo_payments dp where dp.dodo_payment_id = regexp_replace(s.ref, '^(plan_change:)+', '')
                        and dp.dodo_subscription_id = p.dodo_subscription_id)
        order by s.created_at desc limit 1;
      if t.id is null then
        v_why := 'no running upgraded term for it';
      else
        select * into prev from subscription_terms s
          where s.account_id = p.account_id and not s.legacy and s.voided_at is not null and s.void_reason = 'plan changed to ' || t.plan
            and s.term_start = t.term_start and s.term_end = t.term_end
            and (s.ref = regexp_replace(t.ref, '^plan_change:', '') or s.id::text = regexp_replace(t.ref, '^plan_change:', ''))
          order by s.created_at desc limit 1;
        if prev.id is null then v_why := 'the term it upgraded was not found'; end if;
      end if;
    end if;

    if v_why is null then
      begin
        update subscription_terms set voided_at = now(), void_reason = v_reason || v_undone where id = t.id;
        update subscription_terms set voided_at = null, void_reason = null where id = prev.id;
      exception when unique_violation or sqlstate '23P01' then
        v_why := 'the term it upgraded could not be put back';
      end;
    end if;
    if v_why is not null then
      update billing_accounts set billing_review = true,
        billing_review_reason = coalesce(billing_review_reason, v_reason || ': upgrade charge ' || p_payment_id || ' (plan change not undone: ' || v_why || ')')
        where id = p.account_id;
      return jsonb_build_object('result', 'review', 'why', v_why);
    end if;

    -- The extra allowance in the cycle running now: the upgrade's top-up when this is the cycle of the
    -- upgrade (its marker row stays, so credits_ensure_grant still won't "restore" the cycle to a full grant),
    -- or in a later cycle of an annual term the part of its grant above the lower plan's. Capped at what is unspent.
    v_period := billing_cycle_start(t.term_start, billing_cycle_index(t.term_start, t.months, v_today));
    select credits_per_month into v_old from plan_limits where plan = prev.plan;
    select coalesce(sum(credits), 0) into v_grant from credit_ledger
      where account_id = p.account_id and not legacy and period_start = v_period and kind = 'topup' and ref = 'upgrade:' || t.id;
    v_grant := v_grant + greatest(coalesce((select sum(credits) from credit_ledger where account_id = p.account_id and not legacy
      and period_start = v_period and kind = 'grant'), 0) - coalesce(v_old, 0), 0);
    if v_grant > 0 then
      v_sum := credits_allowance_sum(p.account_id, v_period);
      v_rev := least(v_grant, greatest(v_sum, 0));
      v_spent := v_rev < v_grant;
      if v_rev > 0 then
        insert into credit_ledger (account_id, org_id, period_start, kind, credits, ref, note)
          values (p.account_id, p.org_id, v_period, 'reversal', -v_rev, v_ref, 'upgrade reversed: ' || v_reason)
          on conflict (account_id, ref) where ref is not null and not legacy do nothing;
      end if;
    end if;
  else
    -- The term this payment bought, or the copy an upgrade made of it (ref 'plan_change:<ref>', 0078).
    select * into t from subscription_terms
      where account_id = p.account_id and not legacy and regexp_replace(coalesce(ref, ''), '^(plan_change:)+', '') = p_payment_id
      order by (voided_at is null) desc, created_at desc limit 1;
    if t.id is null then
      update billing_accounts set billing_review = true, billing_review_reason = coalesce(billing_review_reason, v_reason || ': Dodo payment has no term: ' || p_payment_id) where id = p.account_id;
      return jsonb_build_object('result', 'no_term');
    end if;
    update subscription_terms set voided_at = coalesce(voided_at, now()), void_reason = coalesce(void_reason, v_reason || ' of Dodo payment ' || p_payment_id) where id = t.id;
    -- The allowance that belongs to this payment is the one for the cycle running now (or the term's last
    -- cycle if it has ended), plus any upgrade top-up written into that cycle, less what an undone upgrade
    -- already took back from it.
    v_period := billing_cycle_start(t.term_start, billing_cycle_index(t.term_start, t.months, least(v_today, t.term_end)));
    if v_period < t.term_start or v_period >= t.term_end then v_period := null; end if;
    if v_period is not null then
      select coalesce(sum(credits), 0) into v_grant from credit_ledger
        where account_id = p.account_id and not legacy and period_start = v_period
          and (kind = 'grant' or (kind = 'topup' and ref like 'upgrade:%')
               or (kind = 'reversal' and ref in (select 'reversal:dodo:' || dp.dodo_payment_id from dodo_payments dp
                                                 where dp.account_id = p.account_id and dp.kind = 'plan_change')));
    end if;
    if v_period is not null and coalesce(v_grant, 0) > 0 then
      v_sum := credits_allowance_sum(p.account_id, v_period);
      v_rev := least(v_grant, greatest(v_sum, 0));
      v_spent := v_rev < v_grant;
      if v_rev > 0 then
        insert into credit_ledger (account_id, org_id, period_start, kind, credits, ref, note)
          values (p.account_id, p.org_id, v_period, 'reversal', -v_rev, v_ref, 'reversed: ' || v_reason)
          on conflict (account_id, ref) where ref is not null and not legacy do nothing;
      end if;
    end if;
  end if;

  -- Bring the plan in line with the terms that are left (the one running today, else one paid for later,
  -- which is how subscription_apply_term records an early renewal). None: back to the free plan at once,
  -- as when staff cancel a subscription (no grace for a term that was taken back).
  select * into act from billing_active_term(p.account_id, v_today);
  if act.id is null then
    select * into act from subscription_terms where account_id = p.account_id and voided_at is null and not legacy and term_start > v_today
      order by term_start limit 1;
  end if;
  select max(term_end) into v_max_end from subscription_terms where account_id = p.account_id and voided_at is null and not legacy;
  if act.id is not null then
    update billing_accounts set plan = act.plan, paid_plan = act.plan, billing_cycle = act.cycle, subscription_source = act.source,
      paid_through = v_max_end where id = p.account_id;
  else
    update billing_accounts set plan = 'trial', paid_plan = null, billing_cycle = null, subscription_source = null,
      paid_through = null, subscription_started_on = null, payment_reminders_from = null where id = p.account_id;
  end if;

  if p.kind = 'plan_change' then
    if v_spent or v_inflight > 0 then
      update billing_accounts set billing_review = true,
        billing_review_reason = coalesce(billing_review_reason, v_reason || ': upgrade charge ' || p_payment_id || ' (upgrade undone)'
          || case when v_spent then ' (some credits already used)' else '' end
          || case when v_inflight > 0 then ' (a run was in progress: re-check the balance after it finishes)' else '' end)
        where id = p.account_id;
    end if;
    return jsonb_build_object('result', 'upgrade_reversed', 'subscription_id', p.dodo_subscription_id, 'from_plan', t.plan, 'plan', prev.plan,
      'cycle', prev.cycle, 'credits_reversed', v_rev, 'some_used', v_spent, 'run_in_flight', v_inflight > 0);
  end if;

  update billing_accounts set billing_review = true,
    billing_review_reason = coalesce(billing_review_reason, v_reason || ': plan payment ' || p_payment_id || ' (term voided)'
      || case when v_spent then ' (some credits already used)' else '' end
      || case when v_inflight > 0 then ' (a run was in progress: re-check the balance after it finishes)' else '' end)
    where id = p.account_id;
  return jsonb_build_object('result', 'reversed', 'credits_reversed', v_rev, 'some_used', v_spent, 'run_in_flight', v_inflight > 0, 'subscription_id', p.dodo_subscription_id);
end $$;

revoke execute on function dodo_reverse_payment(text, text) from public, anon, authenticated;
grant execute on function dodo_reverse_payment(text, text) to service_role;

-- ── 3. dodo_apply_payment (latest: 0079) ────────────────────────────────────
create or replace function dodo_apply_payment(
  p_payment_id text, p_account uuid, p_org uuid, p_user uuid, p_kind text,
  p_plan text, p_cycle text, p_addon_key text, p_credits numeric,
  p_subscription_id text, p_period_from date,
  p_total bigint, p_tax bigint, p_currency text,
  p_replace_legacy boolean default false
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_existing dodo_payments%rowtype;
  v_months int;
  v_res jsonb;
  v_period date;
  v_org uuid;
begin
  if p_payment_id is null or p_payment_id = '' then return jsonb_build_object('result', 'no_payment'); end if;
  if p_kind not in ('plan', 'addon') then return jsonb_build_object('result', 'bad_kind'); end if;
  if not exists (select 1 from billing_accounts where id = p_account) then return jsonb_build_object('result', 'account_missing'); end if;

  perform pg_advisory_xact_lock(hashtext('credits:' || p_account::text));
  select * into v_existing from dodo_payments where dodo_payment_id = p_payment_id;
  -- A payment held for review stays held: only staff apply it.
  if found and v_existing.status = 'needs_review' then return jsonb_build_object('result', 'needs_review', 'kind', v_existing.kind); end if;
  if found then return jsonb_build_object('result', 'already_applied', 'kind', v_existing.kind); end if;
  -- Name the workspace only while it is still on this account.
  v_org := case when exists (select 1 from orgs where id = p_org and billing_account_id = p_account) then p_org else null end;

  if p_kind = 'plan' then
    if p_plan not in ('starter', 'pro', 'advanced') or p_cycle not in ('monthly', 'annual') or p_period_from is null then
      return jsonb_build_object('result', 'bad_plan');
    end if;
    v_months := case when p_cycle = 'annual' then 12 else 1 end;

    -- The billing period already has its term: this is a plan-change charge (the prorated upgrade
    -- difference), not a new term. Record it and make sure the running term is on the new plan.
    if exists (select 1 from subscription_terms where account_id = p_account and voided_at is null and not legacy
               and source = 'dodo' and term_start = p_period_from) then
      insert into dodo_payments (account_id, org_id, user_id, dodo_payment_id, dodo_subscription_id, kind, plan, cycle, total_amount, tax, currency, note)
        values (p_account, v_org, p_user, p_payment_id, p_subscription_id, 'plan_change', p_plan, p_cycle, coalesce(p_total, 0), p_tax, coalesce(p_currency, 'USD'), 'plan change charge');
      return jsonb_build_object('result', 'applied', 'kind', 'plan_change', 'sync', dodo_sync_plan(p_account, p_plan, p_cycle));
    end if;

    -- An upgrade bought over a running term replaces it: that term ends where the new one starts (or is
    -- voided if it had not started yet), so the two never overlap. That covers terms paid another way (staff
    -- or legacy Razorpay) and a Dodo term whose subscription was cancelled but is still running; terms of
    -- this payment's own subscription are never touched.
    if p_replace_legacy then
      update subscription_terms st set voided_at = now(), void_reason = 'replaced by Dodo upgrade ' || p_payment_id
        where st.account_id = p_account and st.voided_at is null and not st.legacy and st.term_start >= p_period_from
          and not exists (select 1 from dodo_payments dp where dp.dodo_payment_id = regexp_replace(coalesce(st.ref, ''), '^(plan_change:)+', '')
                          and dp.dodo_subscription_id = p_subscription_id);
      update subscription_terms st set term_end = p_period_from
        where st.account_id = p_account and st.voided_at is null and not st.legacy
          and st.term_start < p_period_from and st.term_end > p_period_from
          and not exists (select 1 from dodo_payments dp where dp.dodo_payment_id = regexp_replace(coalesce(st.ref, ''), '^(plan_change:)+', '')
                          and dp.dodo_subscription_id = p_subscription_id);
    end if;

    v_res := subscription_apply_term(p_account, p_plan, p_cycle, v_months, 'dodo', p_payment_id, p_period_from);
    if v_res ->> 'result' <> 'applied' then
      -- Money moved but no term could be written (for example it overlaps a term paid another way): staff decide.
      insert into dodo_payments (account_id, org_id, user_id, dodo_payment_id, dodo_subscription_id, kind, plan, cycle, total_amount, tax, currency, status, note)
        values (p_account, v_org, p_user, p_payment_id, p_subscription_id, 'plan', p_plan, p_cycle, coalesce(p_total, 0), p_tax, coalesce(p_currency, 'USD'), 'needs_review', v_res ->> 'result');
      update billing_accounts set billing_review = true,
        billing_review_reason = coalesce(billing_review_reason, 'Dodo payment ' || p_payment_id || ' not applied: ' || (v_res ->> 'result'))
        where id = p_account;
      return jsonb_build_object('result', v_res ->> 'result');
    end if;

    insert into dodo_payments (account_id, org_id, user_id, dodo_payment_id, dodo_subscription_id, kind, plan, cycle, total_amount, tax, currency, period_from, period_to)
      values (p_account, v_org, p_user, p_payment_id, p_subscription_id, 'plan', p_plan, p_cycle, coalesce(p_total, 0), p_tax, coalesce(p_currency, 'USD'),
              (v_res ->> 'term_start')::date, (v_res ->> 'term_end')::date);
    insert into subscription_payments (account_id, org_id, months_covered, amount_usd, method, note, period_from, period_to, recorded_by)
      values (p_account, v_org, v_months, case when coalesce(p_currency, 'USD') = 'USD' then coalesce(p_total, 0) / 100.0 else null end,
              'dodo', 'Dodo ' || p_payment_id, (v_res ->> 'term_start')::date, (v_res ->> 'term_end')::date, 'dodo');
    return jsonb_build_object('result', 'applied', 'kind', 'plan', 'period_from', v_res ->> 'term_start', 'period_to', v_res ->> 'term_end');
  end if;

  -- Credit add-on.
  if coalesce(p_credits, 0) <= 0 then return jsonb_build_object('result', 'unsupported_addon'); end if;
  perform credits_ensure_grant(p_account);
  select credit_period_start(p_account) into v_period;
  insert into credit_ledger (account_id, org_id, period_start, kind, credits, expires_at, ref, note)
    values (p_account, v_org, v_period, 'addon', p_credits, now() + interval '12 months', 'addon:dodo:' || p_payment_id,
            'Dodo add-on ' || coalesce(p_addon_key, '') || ' (' || p_payment_id || ')');
  insert into dodo_payments (account_id, org_id, user_id, dodo_payment_id, kind, addon_key, credits, total_amount, tax, currency)
    values (p_account, v_org, p_user, p_payment_id, 'addon', p_addon_key, p_credits, coalesce(p_total, 0), p_tax, coalesce(p_currency, 'USD'));
  return jsonb_build_object('result', 'applied', 'kind', 'addon', 'credits', p_credits);
end $$;

revoke execute on function dodo_apply_payment(text, uuid, uuid, uuid, text, text, text, text, numeric, text, date, bigint, bigint, text, boolean) from public, anon, authenticated;
grant execute on function dodo_apply_payment(text, uuid, uuid, uuid, text, text, text, text, numeric, text, date, bigint, bigint, text, boolean) to service_role;

-- ── 4. Webhook ids already handled ──────────────────────────────────────────
create table if not exists dodo_webhook_events (
  id text primary key,
  received_at timestamptz not null default now()
);
alter table dodo_webhook_events enable row level security;
revoke all on dodo_webhook_events from anon, authenticated;
grant select, insert, delete on dodo_webhook_events to service_role;

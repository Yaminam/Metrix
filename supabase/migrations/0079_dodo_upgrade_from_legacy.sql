-- Upgrading from a plan that was NOT paid through Dodo (a staff-recorded term, a legacy Razorpay term or a
-- staff comp): the customer starts a Dodo subscription on the higher plan today, and the old term is cut
-- short at that date so the two never overlap. dodo_apply_payment gains p_replace_legacy for that.
-- A downgrade or a same-plan auto-renew from such a term needs nothing new: its first charge is deferred to
-- the day the old term ends.

drop function if exists dodo_apply_payment(text, uuid, uuid, uuid, text, text, text, text, numeric, text, date, bigint, bigint, text);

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

    -- An upgrade bought over a term paid another way (staff or legacy Razorpay) replaces it: that term ends
    -- where the new one starts (or is voided if it had not started yet), so the two never overlap.
    if p_replace_legacy then
      update subscription_terms set voided_at = now(), void_reason = 'replaced by Dodo upgrade ' || p_payment_id
        where account_id = p_account and voided_at is null and not legacy and source <> 'dodo' and term_start >= p_period_from;
      update subscription_terms set term_end = p_period_from
        where account_id = p_account and voided_at is null and not legacy and source <> 'dodo'
          and term_start < p_period_from and term_end > p_period_from;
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

revoke all on function dodo_apply_payment(text, uuid, uuid, uuid, text, text, text, text, numeric, text, date, bigint, bigint, text, boolean) from public, anon, authenticated;
grant execute on function dodo_apply_payment(text, uuid, uuid, uuid, text, text, text, text, numeric, text, date, bigint, bigint, text, boolean) to service_role;

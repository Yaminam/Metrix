-- Fix for 0080's prorated upgrade top-up.
--
-- On the last day of a cycle the prorated amount rounds to 0, and 0080 then wrote no top-up row at all.
-- That row is also the marker that stops credits_ensure_grant from "restoring" the cycle to a full grant
-- of the new plan, so an upgrade on the last day still received the whole higher allowance. The marker
-- is now always written (0 credits when nothing is owed), and the cycle's end comes from the term's
-- cycle schedule (billing_cycle_index / billing_cycle_start), not from "start + 1 month".

create or replace function dodo_sync_plan(p_account uuid, p_plan text, p_cycle text) returns text
language plpgsql security definer set search_path = public as $$
declare
  t subscription_terms;
  v_new uuid;
  v_today date := (now() at time zone 'utc')::date;
  v_idx int;
  v_period date;
  v_cycle_end date;
  v_old numeric;
  v_newc numeric;
  v_topup numeric := 0;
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
  v_idx := billing_cycle_index(t.term_start, t.months, least(v_today, t.term_end));
  v_period := billing_cycle_start(t.term_start, v_idx);
  v_cycle_end := case when v_idx + 1 < t.months then billing_cycle_start(t.term_start, v_idx + 1) else t.term_end end;

  update subscription_terms set voided_at = now(), void_reason = 'plan changed to ' || p_plan where id = t.id;
  insert into subscription_terms (account_id, org_id, plan, cycle, months, term_start, term_end, source, ref)
    values (t.account_id, t.org_id, p_plan, t.cycle, t.months, t.term_start, t.term_end, 'dodo', 'plan_change:' || coalesce(t.ref, t.id::text))
    returning id into v_new;
  update billing_accounts set paid_plan = p_plan, plan = p_plan where id = p_account;

  -- Prorated top-up for the rest of this cycle only; the next cycles are granted at the new plan.
  select credits_per_month into v_old from plan_limits where plan = t.plan;
  select credits_per_month into v_newc from plan_limits where plan = p_plan;
  if v_cycle_end > v_period and coalesce(v_newc, 0) > coalesce(v_old, 0) then
    v_topup := round((v_newc - v_old) * greatest(0, v_cycle_end - v_today)::numeric / (v_cycle_end - v_period), 2);
  end if;
  -- Always written, even at 0: it marks the cycle as upgraded so it is never "restored" to a full grant.
  insert into credit_ledger (account_id, org_id, period_start, kind, credits, ref, note)
    values (p_account, t.org_id, v_period, 'topup', greatest(v_topup, 0), 'upgrade:' || v_new,
            'prorated upgrade ' || t.plan || ' to ' || p_plan || ' (' || greatest(0, v_cycle_end - v_today) || ' of ' || (v_cycle_end - v_period) || ' days)')
    on conflict (account_id, ref) where ref is not null and not legacy do nothing;
  return 'changed';
end $$;

revoke all on function dodo_sync_plan(uuid, text, text) from public, anon, authenticated;
grant execute on function dodo_sync_plan(uuid, text, text) to service_role;

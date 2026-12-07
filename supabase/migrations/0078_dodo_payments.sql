-- Dodo Payments replaces Razorpay.
--
--  1. 'dodo' becomes a payment source for subscriptions, terms and recorded payments.
--  2. dodo_subscriptions mirrors Dodo's view of each account's subscription (re-fetched from the API on
--     every webhook, never taken from a webhook body). Every paid plan is a Dodo subscription that renews
--     on its own; turning auto-renew off is "cancel at next billing date".
--  3. dodo_payments records every Dodo payment applied to an account (plan terms, plan-change charges,
--     credit add-ons). The Dodo payment id is the idempotency key.
--  4. dodo_apply_payment() turns one payment into a term or add-on credits, once.
--     dodo_sync_plan() follows an immediate plan change (an upgrade) onto the running term.
--  5. Razorpay tables and functions are kept untouched as read-only history; nothing writes to them now.
--
-- Plan changes: an upgrade is applied by Dodo at once and charges the prorated difference (the renewal
-- date does not move); a downgrade is scheduled by Dodo for the next billing date, where the renewal
-- payment simply starts a term on the lower plan.

-- ── 1. Sources ──────────────────────────────────────────────────────────────
alter table orgs drop constraint if exists orgs_subscription_source_check;
alter table orgs add constraint orgs_subscription_source_check
  check (subscription_source in ('manual', 'stripe', 'razorpay', 'dodo'));

alter table billing_accounts drop constraint if exists billing_accounts_subscription_source_check;
alter table billing_accounts add constraint billing_accounts_subscription_source_check
  check (subscription_source in ('manual', 'stripe', 'razorpay', 'dodo'));

alter table subscription_terms drop constraint if exists subscription_terms_source_check;
alter table subscription_terms add constraint subscription_terms_source_check
  check (source in ('manual', 'razorpay', 'dodo'));

-- The Dodo customer that pays for this account (created on first checkout).
alter table billing_accounts add column if not exists dodo_customer_id text;
create unique index if not exists billing_accounts_dodo_customer on billing_accounts (dodo_customer_id) where dodo_customer_id is not null;

-- ── 2. Subscriptions ────────────────────────────────────────────────────────
create table if not exists dodo_subscriptions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references billing_accounts(id) on delete cascade,
  org_id uuid references orgs(id) on delete set null,
  user_id uuid references auth.users(id) on delete set null,
  dodo_subscription_id text not null unique,
  dodo_customer_id text,
  product_id text,
  plan text check (plan in ('starter', 'pro', 'advanced')),
  cycle text check (cycle in ('monthly', 'annual')),
  status text not null,
  next_billing_date timestamptz,
  previous_billing_date timestamptz,
  cancel_at_next_billing_date boolean not null default false,
  -- A downgrade Dodo will apply at the next billing date.
  scheduled_plan text check (scheduled_plan in ('starter', 'pro', 'advanced')),
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists dodo_subscriptions_account_idx on dodo_subscriptions (account_id, created_at desc);

alter table dodo_subscriptions enable row level security;
drop policy if exists "dodo_subscriptions_select" on dodo_subscriptions;
create policy "dodo_subscriptions_select" on dodo_subscriptions for select to authenticated using (can_view_billing_account(account_id));
revoke insert, update, delete on dodo_subscriptions from authenticated, anon;
grant select on dodo_subscriptions to authenticated;
grant select, insert, update, delete on dodo_subscriptions to service_role;

-- ── 3. Payments ─────────────────────────────────────────────────────────────
create table if not exists dodo_payments (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references billing_accounts(id) on delete cascade,
  org_id uuid references orgs(id) on delete set null,
  user_id uuid references auth.users(id) on delete set null,
  dodo_payment_id text not null unique,
  dodo_subscription_id text,
  kind text not null check (kind in ('plan', 'plan_change', 'addon')),
  plan text check (plan in ('starter', 'pro', 'advanced')),
  cycle text check (cycle in ('monthly', 'annual')),
  addon_key text,
  credits numeric,
  -- Smallest currency unit, as Dodo reports it (tax included).
  total_amount bigint not null default 0,
  tax bigint,
  currency text not null default 'USD',
  status text not null default 'paid' check (status in ('paid', 'needs_review', 'refunded', 'partially_refunded', 'disputed')),
  period_from date,
  period_to date,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists dodo_payments_account_idx on dodo_payments (account_id, created_at desc);

alter table dodo_payments enable row level security;
drop policy if exists "dodo_payments_select" on dodo_payments;
create policy "dodo_payments_select" on dodo_payments for select to authenticated using (is_billing_account_owner(account_id));
revoke insert, update, delete on dodo_payments from authenticated, anon;
grant select on dodo_payments to authenticated;
grant select, insert, update, delete on dodo_payments to service_role;

-- ── 4. Terms accept 'dodo' as a source ──────────────────────────────────────
create or replace function subscription_apply_term(
  p_org uuid, p_plan text, p_cycle text, p_months int, p_source text,
  p_ref text default null, p_from date default null, p_replace boolean default false
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_acc uuid := billing_account_of(p_org);
  v_org uuid := billing_org_or_null(p_org);
  g billing_accounts%rowtype;
  act subscription_terms;
  v_today date := (now() at time zone 'utc')::date;
  v_from date; v_to date; v_started date; v_paid_through date; v_max_end date; v_renewal boolean; v_had_terms boolean;
begin
  if p_plan not in ('starter', 'pro', 'advanced') then return jsonb_build_object('result', 'bad_plan'); end if;
  if p_cycle not in ('monthly', 'annual') then return jsonb_build_object('result', 'bad_cycle'); end if;
  if p_source not in ('manual', 'razorpay', 'dodo') then return jsonb_build_object('result', 'bad_source'); end if;
  if p_months is null or p_months < 1 or p_months > 24 then return jsonb_build_object('result', 'bad_months'); end if;
  if v_acc is null then return jsonb_build_object('result', 'org_missing'); end if;

  perform pg_advisory_xact_lock(hashtext('credits:' || v_acc::text));
  select * into g from billing_accounts where id = v_acc for update;
  if not found then return jsonb_build_object('result', 'org_missing'); end if;

  if p_replace then delete from subscription_terms where account_id = v_acc and not legacy; end if;

  -- Coverage comes from LIVE (non-voided) terms only. A refund voids its term but leaves paid_through
  -- alone (staff decide about the plan), so that stale date must never push a repurchase into the future:
  -- with terms on record and none live, the new term starts today. Only an account with no terms at all
  -- (a legacy, manually placed subscription) still falls back to paid_through.
  select exists (select 1 from subscription_terms where account_id = v_acc and not legacy) into v_had_terms;
  select max(term_end) into v_max_end from subscription_terms where account_id = v_acc and voided_at is null and not legacy;
  if v_max_end is null and not v_had_terms then v_max_end := g.paid_through; end if;

  if p_from is not null then
    v_from := p_from;
  else
    select * into act from billing_active_term(v_acc, v_today);
    if act.id is not null and not (act.plan = p_plan and act.cycle = p_cycle) then
      return jsonb_build_object('result', 'mid_term_change');
    end if;
    v_renewal := v_max_end is not null and g.paid_plan = p_plan and g.billing_cycle = p_cycle
                 and g.subscription_source in ('manual', 'razorpay', 'dodo');
    v_from := case when v_renewal then greatest(v_max_end, v_today) else v_today end;
  end if;
  v_to := (v_from + make_interval(months => p_months))::date;

  begin
    insert into subscription_terms (account_id, org_id, plan, cycle, months, term_start, term_end, source, ref)
      values (v_acc, v_org, p_plan, p_cycle, p_months, v_from, v_to, p_source, p_ref);
  exception when exclusion_violation then
    return jsonb_build_object('result', 'term_overlap');
  end;

  v_started := case
    when p_replace then v_from
    when p_from is not null then coalesce(g.subscription_started_on, v_from)
    when v_renewal then coalesce(g.subscription_started_on, v_today)
    else v_today end;
  v_paid_through := case
    when p_replace then v_to
    when v_had_terms then (select max(term_end) from subscription_terms where account_id = v_acc and voided_at is null and not legacy)
    else greatest(v_to, coalesce(g.paid_through, v_to)) end;

  update billing_accounts set
    paid_plan = p_plan,
    billing_cycle = p_cycle,
    subscription_source = p_source,
    subscription_started_on = v_started,
    paid_through = v_paid_through,
    plan = p_plan,
    payment_reminders_from = case when v_renewal or p_from is not null then payment_reminders_from else null end
  where id = v_acc;

  -- The cycle that is running now gets its allowance immediately, in the same transaction.
  if v_from <= v_today and v_today <= v_to then
    perform credits_ensure_grant(p_org);
  end if;

  return jsonb_build_object(
    'result', 'applied', 'term_start', v_from, 'term_end', v_to, 'paid_through', v_paid_through,
    'cycle_start', credit_period_start(v_acc)
  );
end $$;

-- ── 5. Follow an immediate plan change onto the running term ───────────────
-- The term keeps its dates (the renewal date does not move on an upgrade); only its plan changes.
-- The old term is voided and a new one with the same range is written, so history shows both.
create or replace function dodo_sync_plan(p_account uuid, p_plan text, p_cycle text) returns text
language plpgsql security definer set search_path = public as $$
declare
  t subscription_terms;
  v_today date := (now() at time zone 'utc')::date;
begin
  if p_plan not in ('starter', 'pro', 'advanced') or p_cycle not in ('monthly', 'annual') then return 'bad_plan'; end if;
  perform pg_advisory_xact_lock(hashtext('credits:' || p_account::text));
  select * into t from billing_active_term(p_account, v_today);
  if t.id is null or t.source <> 'dodo' then return 'no_term'; end if;
  if t.plan = p_plan and t.cycle = p_cycle then return 'unchanged'; end if;
  if t.cycle <> p_cycle then
    -- A billing-period switch mid-term is not something we rewrite automatically.
    update billing_accounts set billing_review = true,
      billing_review_reason = coalesce(billing_review_reason, 'Dodo subscription changed billing period mid-term (' || t.cycle || ' to ' || p_cycle || ')')
      where id = p_account;
    return 'cycle_changed';
  end if;

  update subscription_terms set voided_at = now(), void_reason = 'plan changed to ' || p_plan where id = t.id;
  insert into subscription_terms (account_id, org_id, plan, cycle, months, term_start, term_end, source, ref)
    values (t.account_id, t.org_id, p_plan, t.cycle, t.months, t.term_start, t.term_end, 'dodo', 'plan_change:' || coalesce(t.ref, t.id::text));
  update billing_accounts set paid_plan = p_plan, plan = p_plan where id = p_account;
  -- An upgrade tops the running cycle up to the new plan's allowance (credits_ensure_grant restores up to one full grant).
  perform credits_ensure_grant(p_account);
  return 'changed';
end $$;

-- ── 6. Apply one Dodo payment, once ─────────────────────────────────────────
-- Called with values the server has just fetched from Dodo's API. p_period_from is the start of the
-- billing period the payment pays for (the subscription's previous_billing_date).
create or replace function dodo_apply_payment(
  p_payment_id text, p_account uuid, p_org uuid, p_user uuid, p_kind text,
  p_plan text, p_cycle text, p_addon_key text, p_credits numeric,
  p_subscription_id text, p_period_from date,
  p_total bigint, p_tax bigint, p_currency text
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

revoke all on function dodo_sync_plan(uuid, text, text) from public, anon, authenticated;
revoke all on function dodo_apply_payment(text, uuid, uuid, uuid, text, text, text, text, numeric, text, date, bigint, bigint, text) from public, anon, authenticated;
grant execute on function dodo_sync_plan(uuid, text, text) to service_role;
grant execute on function dodo_apply_payment(text, uuid, uuid, uuid, text, text, text, text, numeric, text, date, bigint, bigint, text) to service_role;

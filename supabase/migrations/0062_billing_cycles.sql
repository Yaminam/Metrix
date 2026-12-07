-- Billing cycles: credits belong to a cycle anchored to the customer's PAID TERM,
-- not to the calendar month. Idempotent.
--
--  1. credit_ledger: add-on rows with an expiry, a reference key, reversal kinds.
--  2. subscription_terms: one row per paid term (the audit trail behind paid_through).
--  3. credit_period_start / credits_ensure_grant: cycles come from terms; a grant is
--     only ever created while a term is active (never in grace, lapse or after a void).
--  4. Add-on credits: valid 12 months, spent after the monthly allowance, oldest first.
--  5. subscription_apply_term: the ONE function that extends coverage (Razorpay and staff).
--  6. Refund / dispute reversal, and an audit function that finds drift.
--  7. Backfill for orgs that are already paid.
--
-- Decisions (owner): add-ons 12 months; grace keeps unused credits usable but issues no
-- new grant; mid-term plan changes are refused here (tables allow proration later).

-- ── 1. Ledger ───────────────────────────────────────────────────────────────
alter table credit_ledger add column if not exists expires_at timestamptz;
alter table credit_ledger add column if not exists ref text;
alter table credit_ledger add column if not exists addon_id uuid references credit_ledger(id) on delete cascade;

alter table credit_ledger drop constraint if exists credit_ledger_kind_check;
alter table credit_ledger add constraint credit_ledger_kind_check check (kind in (
  'grant', 'topup', 'reserve', 'release', 'debit', 'refund', 'reversal',
  'addon', 'addon_hold', 'addon_release', 'addon_debit', 'addon_reversal'
));

create unique index if not exists credit_ledger_ref_unique on credit_ledger (org_id, ref) where ref is not null;
create index if not exists credit_ledger_addon_idx on credit_ledger (addon_id) where addon_id is not null;

alter table orgs add column if not exists billing_review boolean not null default false;
alter table orgs add column if not exists billing_review_reason text;
revoke update (billing_review, billing_review_reason) on orgs from authenticated, anon;

-- ── 2. Paid terms ───────────────────────────────────────────────────────────
create table if not exists subscription_terms (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references orgs(id) on delete cascade,
  plan text not null check (plan in ('starter', 'pro', 'advanced')),
  cycle text not null check (cycle in ('monthly', 'annual')),
  months int not null check (months between 1 and 24),
  term_start date not null,
  term_end date not null,
  source text not null check (source in ('manual', 'razorpay')),
  ref text,
  voided_at timestamptz,
  void_reason text,
  created_at timestamptz not null default now(),
  check (term_end > term_start)
);
create unique index if not exists subscription_terms_org_start on subscription_terms (org_id, term_start) where voided_at is null;
create index if not exists subscription_terms_org_idx on subscription_terms (org_id, term_start desc);
create index if not exists subscription_terms_ref_idx on subscription_terms (ref) where ref is not null;

-- No two live terms of one org may overlap. Half-open ranges, so a renewal that starts
-- the day the previous term ends is contiguous, not overlapping.
create or replace function subscription_terms_no_overlap() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.voided_at is null and exists (
    select 1 from subscription_terms t
    where t.org_id = new.org_id and t.id <> new.id and t.voided_at is null
      and t.term_start < new.term_end and t.term_end > new.term_start
  ) then
    raise exception 'subscription terms overlap' using errcode = '23P01';
  end if;
  return new;
end $$;
drop trigger if exists subscription_terms_no_overlap on subscription_terms;
create trigger subscription_terms_no_overlap before insert or update of term_start, term_end, voided_at on subscription_terms
  for each row execute function subscription_terms_no_overlap();

alter table subscription_terms enable row level security;
drop policy if exists "subscription_terms_select_members" on subscription_terms;
create policy "subscription_terms_select_members" on subscription_terms for select to authenticated using (is_org_member(org_id));
revoke all on subscription_terms from public, anon, authenticated;
grant select on subscription_terms to authenticated;
grant select, insert, update, delete on subscription_terms to service_role;

-- ── 3. Cycle arithmetic (pure) ──────────────────────────────────────────────
-- Cycle n starts at term_start + n months, always computed from the anchor, so a
-- term that starts on the 31st gives 31 Jan, 28/29 Feb, 31 Mar (no drift).
create or replace function billing_cycle_start(p_term_start date, p_n int) returns date
language sql immutable as $$ select (p_term_start + make_interval(months => p_n))::date $$;

-- Which cycle of the term contains p_on. Capped to the term's own cycles, so the last
-- day of a term is still its last cycle (a renewal starts the next one).
create or replace function billing_cycle_index(p_term_start date, p_months int, p_on date) returns int
language sql immutable as $$
  select least(p_months - 1, greatest(0,
    case when billing_cycle_start(p_term_start, m.n) > p_on then m.n - 1 else m.n end))
  from (select ((extract(year from p_on) - extract(year from p_term_start)) * 12
              + extract(month from p_on) - extract(month from p_term_start))::int as n) m
$$;

-- The live (non-voided) term covering a date. On the day one term ends and the next
-- begins, the later term wins.
create or replace function billing_active_term(p_org uuid, p_on date default (now() at time zone 'utc')::date)
returns subscription_terms
language sql stable security definer set search_path = public as $$
  select * from subscription_terms
  where org_id = p_org and voided_at is null and term_start <= p_on and term_end >= p_on
  order by term_start desc limit 1
$$;

-- ── 4. Credit period and grant ──────────────────────────────────────────────
create or replace function credit_period_start(p_org uuid) returns date
language plpgsql stable security definer set search_path = public as $$
declare
  o orgs%rowtype;
  t subscription_terms;
  v_today date := (now() at time zone 'utc')::date;
begin
  select * into o from orgs where id = p_org;
  if not found then return null; end if;
  -- Trial (and a lapsed paid org that reconcile moved back to trial): one period from creation.
  if o.plan = 'trial' then return o.created_at::date; end if;

  -- Latest live term that has started; if it has ended, this is its last cycle (nothing new is granted).
  select * into t from subscription_terms
    where org_id = p_org and voided_at is null and term_start <= v_today
    order by term_start desc limit 1;
  if t.id is null then
    -- Only voided terms: keep the last cycle so a refunded org cannot fall back to calendar grants.
    select * into t from subscription_terms where org_id = p_org and term_start <= v_today order by term_start desc limit 1;
  end if;
  if t.id is null then
    -- No terms at all (a plan set by staff without a subscription): the old calendar month.
    return date_trunc('month', now())::date;
  end if;
  return billing_cycle_start(t.term_start, billing_cycle_index(t.term_start, t.months, least(v_today, t.term_end)));
end $$;

-- Spendable pieces of the ledger.
create or replace function credits_allowance_sum(p_org uuid, p_period date) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(credits), 0) from credit_ledger
  where org_id = p_org and period_start = p_period
    and kind in ('grant', 'topup', 'reserve', 'release', 'debit', 'refund', 'reversal')
$$;

create or replace function credits_addon_remaining(p_org uuid, p_at timestamptz default now()) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(a.credits + coalesce((select sum(u.credits) from credit_ledger u where u.addon_id = a.id), 0)), 0)
  from credit_ledger a
  where a.org_id = p_org and a.kind = 'addon' and (a.expires_at is null or a.expires_at > p_at)
$$;

create or replace function credits_balance(p_org uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select credits_allowance_sum(p_org, credit_period_start(p_org)) + credits_addon_remaining(p_org)
$$;

-- Makes sure the current cycle has its allowance (only while a term is active), returns the spendable balance.
create or replace function credits_ensure_grant(p_org uuid) returns numeric
language plpgsql security definer set search_path = public as $$
declare
  o orgs%rowtype;
  t subscription_terms;
  v_period date;
  v_credits int;
  v_net numeric;
  v_today date := (now() at time zone 'utc')::date;
begin
  select * into o from orgs where id = p_org;
  if not found then return 0; end if;
  v_period := credit_period_start(p_org);
  if v_period is null then return 0; end if;

  if o.plan = 'trial' then
    select credits_per_month into v_credits from plan_limits where plan = 'trial';
    if coalesce(o.trial_credits_blocked, false) then v_credits := 0; end if;
    insert into credit_ledger (org_id, period_start, kind, credits, note)
      values (p_org, v_period, 'grant', coalesce(v_credits, 0), 'plan allowance')
      on conflict (org_id, period_start) where kind = 'grant' do nothing;
    -- A workspace that was checked while still blocked holds a zero grant. When the service role later
    -- unblocks it (the trial guard allowing the grant, or staff restoring it) the allowance is restored
    -- here, up to one full grant, so an unblocked trial never stays at zero.
    if coalesce(v_credits, 0) > 0 then
      select coalesce(sum(credits), 0) into v_net from credit_ledger
        where org_id = p_org and period_start = v_period
          and (kind in ('grant', 'reversal') or (kind = 'topup' and ref like 'regrant:%'));
      if v_net < v_credits then
        insert into credit_ledger (org_id, period_start, kind, credits, ref, note)
          values (p_org, v_period, 'topup', v_credits - v_net, 'regrant:trial:' || v_period, 'trial allowance restored after the workspace was unblocked')
          on conflict (org_id, ref) where ref is not null do nothing;
      end if;
    end if;
  elsif exists (select 1 from subscription_terms where org_id = p_org) then
    select * into t from billing_active_term(p_org, v_today);
    -- Grace, lapse or a voided term: no new grant. Unused credits stay usable.
    if t.id is not null then
      select credits_per_month into v_credits from plan_limits where plan = t.plan;
      insert into credit_ledger (org_id, period_start, kind, credits, note)
        values (p_org, v_period, 'grant', coalesce(v_credits, 0), 'plan allowance')
        on conflict (org_id, period_start) where kind = 'grant' do nothing;
      -- A refunded purchase leaves its (reversed) grant in the cycle, and the one-grant-per-cycle rule blocks
      -- a second grant row when the customer buys again inside the same cycle. Restore the allowance up to
      -- ONE full grant, counting reversals, so credits issued for a cycle never exceed what was paid for.
      select coalesce(sum(credits), 0) into v_net from credit_ledger
        where org_id = p_org and period_start = v_period
          and (kind in ('grant', 'reversal') or (kind = 'topup' and ref like 'regrant:%'));
      if v_net < coalesce(v_credits, 0) then
        insert into credit_ledger (org_id, period_start, kind, credits, ref, note)
          values (p_org, v_period, 'topup', coalesce(v_credits, 0) - v_net, 'regrant:' || t.id, 'allowance restored after a refunded purchase')
          on conflict (org_id, ref) where ref is not null do nothing;
      end if;
    end if;
  else
    select credits_per_month into v_credits from plan_limits where plan = o.plan;
    insert into credit_ledger (org_id, period_start, kind, credits, note)
      values (p_org, v_period, 'grant', coalesce(v_credits, 0), 'plan allowance')
      on conflict (org_id, period_start) where kind = 'grant' do nothing;
  end if;
  return credits_balance(p_org);
end $$;

-- What the meter shows: allowance left, add-on credits left, when the allowance resets.
create or replace function credits_breakdown(p_org uuid)
returns table (allowance_remaining numeric, addon_remaining numeric, next_addon_expiry timestamptz,
               cycle_start date, next_reset date, term_active boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  o orgs%rowtype;
  t subscription_terms;
  v_today date := (now() at time zone 'utc')::date;
  v_idx int;
begin
  select * into o from orgs where id = p_org;
  if not found then return; end if;
  cycle_start := credit_period_start(p_org);
  allowance_remaining := credits_allowance_sum(p_org, cycle_start);
  addon_remaining := credits_addon_remaining(p_org);
  select min(a.expires_at) into next_addon_expiry from credit_ledger a
    where a.org_id = p_org and a.kind = 'addon' and a.expires_at > now()
      and a.credits + coalesce((select sum(u.credits) from credit_ledger u where u.addon_id = a.id), 0) > 0;
  term_active := false;
  next_reset := null;
  if o.plan <> 'trial' then
    select * into t from billing_active_term(p_org, v_today);
    if t.id is not null then
      term_active := true;
      v_idx := billing_cycle_index(t.term_start, t.months, v_today);
      next_reset := case when v_idx + 1 < t.months then billing_cycle_start(t.term_start, v_idx + 1) else t.term_end end;
    elsif not exists (select 1 from subscription_terms where org_id = p_org) then
      next_reset := (date_trunc('month', now()) + interval '1 month')::date;
    end if;
  end if;
  return next;
end $$;

-- ── 5. Reserve and settle: allowance first, then add-ons (soonest expiry first) ─
create or replace function credits_reserve(p_org uuid, p_run uuid, p_credits numeric) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_bal numeric; v_period date; v_allow numeric; v_a numeric; v_b numeric; v_take numeric; r record;
begin
  perform pg_advisory_xact_lock(hashtext('credits:' || p_org::text));
  v_bal := credits_ensure_grant(p_org);
  v_period := credit_period_start(p_org);
  if p_credits <= 0 or v_bal < p_credits then return false; end if;

  v_allow := credits_allowance_sum(p_org, v_period);
  v_a := least(greatest(v_allow, 0), p_credits);
  v_b := p_credits - v_a;
  if v_a > 0 then
    insert into credit_ledger (org_id, period_start, kind, credits, run_id, note) values (p_org, v_period, 'reserve', -v_a, p_run, 'held for run');
  end if;
  if v_b > 0 then
    for r in
      select a.id, a.credits + coalesce((select sum(u.credits) from credit_ledger u where u.addon_id = a.id), 0) as rem
      from credit_ledger a
      where a.org_id = p_org and a.kind = 'addon' and (a.expires_at is null or a.expires_at > now())
      order by a.expires_at nulls last, a.created_at, a.id
    loop
      exit when v_b <= 0;
      continue when r.rem <= 0;
      v_take := least(r.rem, v_b);
      insert into credit_ledger (org_id, period_start, kind, credits, run_id, addon_id, note)
        values (p_org, v_period, 'addon_hold', -v_take, p_run, r.id, 'held for run');
      v_b := v_b - v_take;
    end loop;
  end if;
  update runs set credits_reserved = p_credits where id = p_run;
  return true;
end $$;

-- Ends a run: returns what was held and charges what was actually used. Idempotent.
-- Rule at a cycle boundary (a hold made in cycle A that settles after cycle B began):
--   1. usage is charged to cycle A first, but never below zero of A's allowance;
--   2. whatever A cannot cover comes from cycle B's allowance, then add-ons (soonest expiry first);
--   3. only an overrun beyond everything spendable is booked against B (the cycle it happens in).
-- Inside one cycle (A = B) this is the same as before: allowance, add-ons, then the overrun.
create or replace function credits_settle(p_org uuid, p_run uuid, p_actual numeric) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_held numeric; v_period date; v_cur date; v_allow numeric; v_da numeric; v_rest numeric; v_take numeric; r record;
begin
  perform pg_advisory_xact_lock(hashtext('credits:' || p_org::text));
  if exists (select 1 from credit_ledger where run_id = p_run and kind in ('release', 'debit', 'addon_release', 'addon_debit')) then return; end if;

  select period_start into v_period from credit_ledger
    where run_id = p_run and kind in ('reserve', 'addon_hold') order by created_at, id limit 1;
  if v_period is null then v_period := credit_period_start(p_org); end if;
  v_cur := credit_period_start(p_org);

  select coalesce(-sum(credits), 0) into v_held from credit_ledger where run_id = p_run and kind = 'reserve';
  if v_held > 0 then
    insert into credit_ledger (org_id, period_start, kind, credits, run_id, note) values (p_org, v_period, 'release', v_held, p_run, 'run hold released');
  end if;
  for r in
    select addon_id, -sum(credits) as held from credit_ledger where run_id = p_run and kind = 'addon_hold' group by addon_id having -sum(credits) > 0
  loop
    insert into credit_ledger (org_id, period_start, kind, credits, run_id, addon_id, note) values (p_org, v_period, 'addon_release', r.held, p_run, r.addon_id, 'run hold released');
  end loop;

  if p_actual > 0 then
    v_allow := credits_allowance_sum(p_org, v_period);
    v_da := least(p_actual, greatest(v_allow, 0));
    if v_da > 0 then
      insert into credit_ledger (org_id, period_start, kind, credits, run_id, note) values (p_org, v_period, 'debit', -v_da, p_run, 'run usage');
    end if;
    v_rest := p_actual - v_da;

    -- The hold's own cycle is used up and a newer cycle has begun: continue in the current one.
    if v_rest > 0 and v_cur is distinct from v_period then
      perform credits_ensure_grant(p_org);
      v_allow := credits_allowance_sum(p_org, v_cur);
      v_da := least(v_rest, greatest(v_allow, 0));
      if v_da > 0 then
        insert into credit_ledger (org_id, period_start, kind, credits, run_id, note) values (p_org, v_cur, 'debit', -v_da, p_run, 'run usage (next cycle)');
        v_rest := v_rest - v_da;
      end if;
    end if;

    if v_rest > 0 then
      for r in
        select a.id, a.credits + coalesce((select sum(u.credits) from credit_ledger u where u.addon_id = a.id), 0) as rem
        from credit_ledger a
        where a.org_id = p_org and a.kind = 'addon' and (a.expires_at is null or a.expires_at > now())
        order by a.expires_at nulls last, a.created_at, a.id
      loop
        exit when v_rest <= 0;
        continue when r.rem <= 0;
        v_take := least(r.rem, v_rest);
        insert into credit_ledger (org_id, period_start, kind, credits, run_id, addon_id, note) values (p_org, v_cur, 'addon_debit', -v_take, p_run, r.id, 'run usage');
        v_rest := v_rest - v_take;
      end loop;
      -- An overrun beyond everything spendable goes against the current allowance, as before.
      if v_rest > 0 then
        insert into credit_ledger (org_id, period_start, kind, credits, run_id, note) values (p_org, v_cur, 'debit', -v_rest, p_run, 'run usage');
      end if;
    end if;
  end if;
  update runs set credits_used = greatest(p_actual, 0) where id = p_run;
end $$;

-- ── 6. The one function that extends coverage ───────────────────────────────
-- Razorpay and staff-recorded payments both come through here, so the terms, the org's
-- paid_through and the credit grant can never disagree.
--   p_from null    : automatic. Renewal of the same plan and cycle continues from the end of the
--                    current term (or from today if it lapsed); anything else starts today.
--                    A different plan or cycle while a term is still live is refused ('mid_term_change').
--   p_from given   : staff placement (a back-fill or an explicit start).
--   p_replace true : staff correction: replaces every term with this one.
create or replace function subscription_apply_term(
  p_org uuid, p_plan text, p_cycle text, p_months int, p_source text,
  p_ref text default null, p_from date default null, p_replace boolean default false
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  g orgs%rowtype;
  act subscription_terms;
  v_today date := (now() at time zone 'utc')::date;
  v_from date; v_to date; v_started date; v_paid_through date; v_max_end date; v_renewal boolean; v_had_terms boolean;
begin
  if p_plan not in ('starter', 'pro', 'advanced') then return jsonb_build_object('result', 'bad_plan'); end if;
  if p_cycle not in ('monthly', 'annual') then return jsonb_build_object('result', 'bad_cycle'); end if;
  if p_source not in ('manual', 'razorpay') then return jsonb_build_object('result', 'bad_source'); end if;
  if p_months is null or p_months < 1 or p_months > 24 then return jsonb_build_object('result', 'bad_months'); end if;

  perform pg_advisory_xact_lock(hashtext('credits:' || p_org::text));
  select * into g from orgs where id = p_org for update;
  if not found then return jsonb_build_object('result', 'org_missing'); end if;

  if p_replace then delete from subscription_terms where org_id = p_org; end if;

  -- Coverage comes from LIVE (non-voided) terms only. A refund voids its term but leaves orgs.paid_through
  -- alone (staff decide about the plan), so that stale date must never push a repurchase into the future:
  -- with terms on record and none live, the new term starts today. Only an org with no terms at all
  -- (a legacy, manually placed subscription) still falls back to paid_through.
  select exists (select 1 from subscription_terms where org_id = p_org) into v_had_terms;
  select max(term_end) into v_max_end from subscription_terms where org_id = p_org and voided_at is null;
  if v_max_end is null and not v_had_terms then v_max_end := g.paid_through; end if;

  if p_from is not null then
    v_from := p_from;
  else
    select * into act from billing_active_term(p_org, v_today);
    if act.id is not null and not (act.plan = p_plan and act.cycle = p_cycle) then
      return jsonb_build_object('result', 'mid_term_change');
    end if;
    v_renewal := v_max_end is not null and g.paid_plan = p_plan and g.billing_cycle = p_cycle
                 and g.subscription_source in ('manual', 'razorpay');
    v_from := case when v_renewal then greatest(v_max_end, v_today) else v_today end;
  end if;
  v_to := (v_from + make_interval(months => p_months))::date;

  begin
    insert into subscription_terms (org_id, plan, cycle, months, term_start, term_end, source, ref)
      values (p_org, p_plan, p_cycle, p_months, v_from, v_to, p_source, p_ref);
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
    when v_had_terms then (select max(term_end) from subscription_terms where org_id = p_org and voided_at is null)
    else greatest(v_to, coalesce(g.paid_through, v_to)) end;

  update orgs set
    paid_plan = p_plan,
    billing_cycle = p_cycle,
    subscription_source = p_source,
    subscription_started_on = v_started,
    paid_through = v_paid_through,
    plan = p_plan,
    payment_reminders_from = case when v_renewal or p_from is not null then payment_reminders_from else null end
  where id = p_org;

  -- The cycle that is running now gets its allowance immediately, in the same transaction.
  if v_from <= v_today and v_today <= v_to then
    perform credits_ensure_grant(p_org);
  end if;

  return jsonb_build_object(
    'result', 'applied', 'term_start', v_from, 'term_end', v_to, 'paid_through', v_paid_through,
    'cycle_start', credit_period_start(p_org)
  );
end $$;

-- ── 7. Razorpay: apply through the shared function; add-ons expire after 12 months ─
create or replace function razorpay_apply_order(
  p_order_id text,
  p_payment_id text,
  p_amount_paise bigint
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  o razorpay_orders%rowtype;
  g orgs%rowtype;
  v_months int;
  v_res jsonb;
  v_from date;
  v_to date;
  v_credits numeric;
  v_period date;
begin
  select * into o from razorpay_orders where razorpay_order_id = p_order_id for update;
  if not found then return jsonb_build_object('result', 'not_found'); end if;

  if o.status = 'paid' then
    return jsonb_build_object('result', 'already_applied', 'kind', o.kind);
  end if;
  if o.status = 'refunded' then
    return jsonb_build_object('result', 'refunded');
  end if;
  if p_amount_paise is distinct from o.amount_paise then
    return jsonb_build_object('result', 'amount_mismatch');
  end if;
  if p_payment_id is null or p_payment_id = '' then
    return jsonb_build_object('result', 'no_payment');
  end if;
  if exists (select 1 from razorpay_orders where razorpay_payment_id = p_payment_id and id <> o.id) then
    return jsonb_build_object('result', 'payment_reused');
  end if;

  perform pg_advisory_xact_lock(hashtext('credits:' || o.org_id::text));
  select * into g from orgs where id = o.org_id for update;
  if not found then return jsonb_build_object('result', 'org_missing'); end if;

  if o.kind = 'plan' then
    v_months := case when o.cycle = 'annual' then 12 else 1 end;
    v_res := subscription_apply_term(o.org_id, o.plan, o.cycle, v_months, 'razorpay', o.razorpay_order_id);
    if v_res ->> 'result' <> 'applied' then
      -- Money moved but nothing was applied (for example a plan change mid-term): staff decide.
      return jsonb_build_object('result', v_res ->> 'result');
    end if;
    v_from := (v_res ->> 'term_start')::date;
    v_to := (v_res ->> 'term_end')::date;

    insert into subscription_payments
      (org_id, months_covered, amount_usd, method, note, period_from, period_to, recorded_by,
       amount_inr_paise, razorpay_order_id, razorpay_payment_id)
    values
      (o.org_id, v_months, null, 'razorpay', 'Razorpay ' || p_payment_id, v_from, v_to, 'razorpay',
       o.amount_paise, o.razorpay_order_id, p_payment_id);
  else
    v_credits := coalesce((o.notes ->> 'credits')::numeric, 0);
    if v_credits <= 0 then
      return jsonb_build_object('result', 'unsupported_addon');
    end if;
    perform credits_ensure_grant(o.org_id);
    select credit_period_start(o.org_id) into v_period;
    insert into credit_ledger (org_id, period_start, kind, credits, expires_at, ref, note)
    values (o.org_id, v_period, 'addon', v_credits, now() + interval '12 months', 'addon:' || o.razorpay_order_id,
            'Razorpay add-on ' || o.addon_key || ' (' || p_payment_id || ')');
  end if;

  update razorpay_orders set status = 'paid', razorpay_payment_id = p_payment_id, paid_at = now() where id = o.id;

  return jsonb_build_object(
    'result', 'applied',
    'kind', o.kind,
    'org_id', o.org_id,
    'plan', o.plan,
    'months', v_months,
    'period_from', v_from,
    'period_to', v_to,
    'credits', v_credits
  );
end $$;

-- ── 8. Refund and dispute reversal ──────────────────────────────────────────
-- Removes the UNUSED part of what an order granted. Credits already spent stay spent
-- (used credits are non-refundable) and the org is flagged for staff instead. Idempotent
-- per order and reason. A refunded plan order also voids its term, so no further monthly
-- grants are issued from it; the plan itself is left for staff to decide.
create or replace function credits_reverse_for_order(p_order_id text, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  o razorpay_orders%rowtype;
  t subscription_terms;
  a credit_ledger%rowtype;
  v_ref text;
  v_period date; v_grant numeric; v_sum numeric; v_rev numeric := 0; v_rem numeric; v_spent boolean := false; v_inflight numeric := 0;
  v_today date := (now() at time zone 'utc')::date;
begin
  select * into o from razorpay_orders where razorpay_order_id = p_order_id;
  if not found then return jsonb_build_object('result', 'not_found'); end if;
  perform pg_advisory_xact_lock(hashtext('credits:' || o.org_id::text));
  v_ref := 'reversal:' || p_order_id || ':' || coalesce(nullif(p_reason, ''), 'refund');

  if o.kind = 'plan' then
    select * into t from subscription_terms where org_id = o.org_id and ref = p_order_id order by created_at desc limit 1;
    if t.id is null then
      update orgs set billing_review = true, billing_review_reason = coalesce(billing_review_reason, 'Refunded payment has no term: ' || p_order_id) where id = o.org_id;
      return jsonb_build_object('result', 'no_term');
    end if;
    update subscription_terms set voided_at = coalesce(voided_at, now()), void_reason = coalesce(void_reason, p_reason) where id = t.id;
    -- The grant that belongs to this order is the one for the cycle running now (or the last cycle
    -- of the term if it has ended). Earlier cycles of an annual term have already expired and other
    -- orders' terms have their own cycles, so nothing else is touched.
    select period_start, credits into v_period, v_grant from credit_ledger
      where org_id = o.org_id and kind = 'grant'
        and period_start = billing_cycle_start(t.term_start, billing_cycle_index(t.term_start, t.months, least(v_today, t.term_end)))
        and period_start >= t.term_start and period_start < t.term_end;
    -- Runs that hold credits right now: their unused part comes back on settle, so the reversal is
    -- capped at what is settled today (never negative) and the org is flagged to be re-checked.
    select coalesce(-sum(l.credits), 0) into v_inflight from credit_ledger l
      where l.org_id = o.org_id and l.kind in ('reserve', 'addon_hold')
        and not exists (select 1 from credit_ledger d where d.run_id = l.run_id and d.kind in ('release', 'debit', 'addon_release', 'addon_debit'));
    if v_period is not null then
      v_sum := credits_allowance_sum(o.org_id, v_period);
      v_rev := least(v_grant, greatest(v_sum, 0));
      v_spent := v_rev < v_grant;
      if v_rev > 0 then
        insert into credit_ledger (org_id, period_start, kind, credits, ref, note)
          values (o.org_id, v_period, 'reversal', -v_rev, v_ref, 'reversed: ' || p_reason)
          on conflict (org_id, ref) where ref is not null do nothing;
      end if;
    end if;
    update orgs set billing_review = true,
      billing_review_reason = coalesce(billing_review_reason, p_reason || ': plan payment ' || p_order_id
        || case when v_spent then ' (some credits already used)' else '' end
        || case when v_inflight > 0 then ' (a run was in progress: re-check the balance after it finishes)' else '' end)
      where id = o.org_id;
  else
    select * into a from credit_ledger where org_id = o.org_id and kind = 'addon' and ref = 'addon:' || p_order_id;
    if found then
      v_rem := a.credits + coalesce((select sum(u.credits) from credit_ledger u where u.addon_id = a.id), 0);
      v_rev := greatest(v_rem, 0);
      v_spent := v_rev < a.credits;
      select coalesce(-sum(l.credits), 0) into v_inflight from credit_ledger l
        where l.addon_id = a.id and l.kind = 'addon_hold'
          and not exists (select 1 from credit_ledger d where d.run_id = l.run_id and d.addon_id = a.id and d.kind in ('addon_release', 'addon_debit'));
      if v_rev > 0 then
        insert into credit_ledger (org_id, period_start, kind, credits, addon_id, ref, note)
          values (o.org_id, a.period_start, 'addon_reversal', -v_rev, a.id, v_ref, 'reversed: ' || p_reason)
          on conflict (org_id, ref) where ref is not null do nothing;
      end if;
      if v_spent or v_inflight > 0 then
        update orgs set billing_review = true,
          billing_review_reason = coalesce(billing_review_reason, p_reason || ': add-on ' || p_order_id
            || case when v_spent then ' (some credits already used)' else '' end
            || case when v_inflight > 0 then ' (a run was holding some of it)' else '' end) where id = o.org_id;
      end if;
    end if;
  end if;
  return jsonb_build_object('result', 'reversed', 'credits_reversed', v_rev, 'some_used', v_spent, 'run_in_flight', v_inflight > 0);
end $$;

create or replace function razorpay_mark_order(p_order_id text, p_status text, p_payment_id text default null)
returns text
language plpgsql security definer set search_path = public as $$
declare o razorpay_orders%rowtype;
begin
  if p_status not in ('failed', 'refunded') then return 'bad_status'; end if;
  select * into o from razorpay_orders where razorpay_order_id = p_order_id for update;
  if not found then return 'not_found'; end if;
  if p_status = 'failed' then
    if o.status <> 'created' then return 'unchanged'; end if;
    update razorpay_orders set status = 'failed' where id = o.id;
    return 'failed';
  end if;
  if o.status <> 'paid' then return 'unchanged'; end if;
  update razorpay_orders set status = 'refunded' where id = o.id;
  perform credits_reverse_for_order(p_order_id, 'refund');
  return 'refunded';
end $$;

-- Disputes: opening one flags the org for review; losing one reverses like a refund.
create or replace function razorpay_dispute(p_payment_id text, p_stage text) returns text
language plpgsql security definer set search_path = public as $$
declare o razorpay_orders%rowtype;
begin
  if p_stage not in ('created', 'lost') then return 'bad_stage'; end if;
  select * into o from razorpay_orders where razorpay_payment_id = p_payment_id for update;
  if not found then return 'not_found'; end if;
  if p_stage = 'created' then
    update orgs set billing_review = true, billing_review_reason = coalesce(billing_review_reason, 'Payment dispute opened: ' || o.razorpay_order_id) where id = o.org_id;
    return 'flagged';
  end if;
  if o.status = 'paid' then update razorpay_orders set status = 'refunded' where id = o.id; end if;
  perform credits_reverse_for_order(o.razorpay_order_id, 'dispute_lost');
  return 'reversed';
end $$;

-- ── 9. Audit: finds credits that were granted without paying for them ──────
create or replace function credits_audit(p_org uuid default null)
returns table (org_id uuid, problem text, detail text, period_start date, expected numeric, actual numeric)
language sql stable security definer set search_path = public as $$
  -- More allowance granted inside a term than the term paid for.
  select t.org_id, 'over_grant'::text, 'term ' || t.term_start || ' to ' || t.term_end, t.term_start,
         (t.months * coalesce(pl.credits_per_month, 0))::numeric,
         coalesce((select sum(l.credits) from credit_ledger l
                   where l.org_id = t.org_id and l.kind = 'grant' and l.period_start >= t.term_start and l.period_start < t.term_end), 0)
  from subscription_terms t left join plan_limits pl on pl.plan = t.plan
  where t.voided_at is null and (p_org is null or t.org_id = p_org)
    and coalesce((select sum(l.credits) from credit_ledger l
                  where l.org_id = t.org_id and l.kind = 'grant' and l.period_start >= t.term_start and l.period_start < t.term_end), 0)
        > t.months * coalesce(pl.credits_per_month, 0)
  union all
  -- A grant that is not the start of any cycle of any term (two grants in one cycle, or a grant outside every term).
  -- Grants that predate the org's first term (the trial and the old calendar months) are history, not drift.
  select l.org_id, 'grant_off_cycle', 'grant at ' || l.period_start, l.period_start, 0::numeric, l.credits
  from credit_ledger l
  where l.kind = 'grant' and (p_org is null or l.org_id = p_org)
    and exists (select 1 from subscription_terms x where x.org_id = l.org_id)
    and l.period_start >= (select min(x.term_start) from subscription_terms x where x.org_id = l.org_id)
    and not exists (
      select 1 from subscription_terms x, generate_series(0, x.months - 1) gs(n)
      where x.org_id = l.org_id and billing_cycle_start(x.term_start, gs.n) = l.period_start)
  union all
  -- An add-on spent below zero.
  select a.org_id, 'addon_overdrawn', 'add-on ' || a.id, a.period_start, 0::numeric,
         a.credits + coalesce((select sum(u.credits) from credit_ledger u where u.addon_id = a.id), 0)
  from credit_ledger a
  where a.kind = 'addon' and (p_org is null or a.org_id = p_org)
    and a.credits + coalesce((select sum(u.credits) from credit_ledger u where u.addon_id = a.id), 0) < 0
$$;

-- ── 10. Grants ──────────────────────────────────────────────────────────────
revoke all on function
  billing_cycle_start(date, int), billing_cycle_index(date, int, date), billing_active_term(uuid, date),
  credit_period_start(uuid), credits_allowance_sum(uuid, date), credits_addon_remaining(uuid, timestamptz),
  credits_balance(uuid), credits_ensure_grant(uuid), credits_breakdown(uuid),
  credits_reserve(uuid, uuid, numeric), credits_settle(uuid, uuid, numeric),
  subscription_apply_term(uuid, text, text, int, text, text, date, boolean),
  razorpay_apply_order(text, text, bigint), razorpay_mark_order(text, text, text),
  credits_reverse_for_order(text, text), razorpay_dispute(text, text), credits_audit(uuid)
  from public, anon, authenticated;
grant execute on function
  billing_cycle_start(date, int), billing_cycle_index(date, int, date), billing_active_term(uuid, date),
  credit_period_start(uuid), credits_allowance_sum(uuid, date), credits_addon_remaining(uuid, timestamptz),
  credits_balance(uuid), credits_ensure_grant(uuid), credits_breakdown(uuid),
  credits_reserve(uuid, uuid, numeric), credits_settle(uuid, uuid, numeric),
  subscription_apply_term(uuid, text, text, int, text, text, date, boolean),
  razorpay_apply_order(text, text, bigint), razorpay_mark_order(text, text, text),
  credits_reverse_for_order(text, text), razorpay_dispute(text, text), credits_audit(uuid)
  to service_role;

-- ── 11. Backfill ────────────────────────────────────────────────────────────
-- One term per org that is already on a managed subscription, from its stored dates.
-- Monthly: the month before paid_through. Annual: the months paid so far (at most 12).
-- If the old calendar-month allowance for THIS month already exists, its rows move onto the
-- new cycle start, so the org keeps exactly the balance it had (nothing is granted twice).
do $$
declare
  o record;
  v_months int;
  v_start date;
  v_today date := (now() at time zone 'utc')::date;
  v_cycle date;
  v_cal date := date_trunc('month', now())::date;
begin
  for o in
    select id, paid_plan, billing_cycle, subscription_source, subscription_started_on, paid_through
    from orgs
    where paid_plan is not null and billing_cycle is not null and paid_through is not null
      and subscription_source in ('manual', 'razorpay')
      and not exists (select 1 from subscription_terms t where t.org_id = orgs.id)
  loop
    if o.billing_cycle = 'annual' then
      v_months := case when o.subscription_started_on is null then 12
        else least(12, greatest(1, ((extract(year from o.paid_through) - extract(year from o.subscription_started_on)) * 12
                                    + extract(month from o.paid_through) - extract(month from o.subscription_started_on))::int)) end;
    else
      v_months := 1;
    end if;
    v_start := (o.paid_through - make_interval(months => v_months))::date;
    insert into subscription_terms (org_id, plan, cycle, months, term_start, term_end, source, ref)
      values (o.id, o.paid_plan, o.billing_cycle, v_months, v_start, o.paid_through, o.subscription_source, 'backfill');

    if v_start <= v_today and v_today <= o.paid_through then
      v_cycle := billing_cycle_start(v_start, billing_cycle_index(v_start, v_months, v_today));
      if v_cycle <> v_cal
         and exists (select 1 from credit_ledger l where l.org_id = o.id and l.kind = 'grant' and l.period_start = v_cal)
         and not exists (select 1 from credit_ledger l where l.org_id = o.id and l.kind = 'grant' and l.period_start = v_cycle) then
        update credit_ledger set period_start = v_cycle where org_id = o.id and period_start = v_cal;
      end if;
      perform credits_ensure_grant(o.id);
    end if;
  end loop;
end $$;

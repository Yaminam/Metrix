-- Razorpay payments (Orders + Standard Checkout, one payment per billing period).
--
-- Renewal stays on the existing model: orgs.paid_through + grace + reminders.
-- Razorpay only records a payment and extends coverage exactly like a staff
-- recorded payment does. Everything here is written by the server (service
-- role) after a verified payment; browsers can only read their own org's rows.

-- ── 1. A subscription can now be managed by Razorpay as well as by staff.
alter table orgs drop constraint if exists orgs_subscription_source_check;
alter table orgs
  add constraint orgs_subscription_source_check
  check (subscription_source in ('manual', 'stripe', 'razorpay'));

-- ── 2. Orders we created at Razorpay. The stored amount is the source of truth:
-- a payment is only applied if Razorpay reports exactly this amount.
create table if not exists razorpay_orders (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references orgs(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  kind text not null check (kind in ('plan', 'addon')),
  plan text check (plan in ('starter', 'pro', 'advanced')),
  cycle text check (cycle in ('monthly', 'annual')),
  addon_key text,
  amount_paise bigint not null check (amount_paise > 0),
  gst_paise bigint not null default 0 check (gst_paise >= 0),
  currency text not null default 'INR' check (currency = 'INR'),
  razorpay_order_id text not null unique,
  razorpay_payment_id text unique,
  status text not null default 'created' check (status in ('created', 'paid', 'failed', 'refunded')),
  notes jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  check ((kind = 'plan' and plan is not null and cycle is not null) or (kind = 'addon' and addon_key is not null))
);
create index if not exists razorpay_orders_org_idx on razorpay_orders (org_id, created_at desc);

alter table razorpay_orders enable row level security;
drop policy if exists "razorpay_orders_select_members" on razorpay_orders;
create policy "razorpay_orders_select_members" on razorpay_orders
  for select to authenticated using (is_org_member(org_id));

-- Members read; nothing else. (Default grants include write and TRUNCATE.)
revoke all on razorpay_orders from public, anon, authenticated;
grant select on razorpay_orders to authenticated;

-- ── 3. The payment ledger also records how a payment arrived.
alter table subscription_payments
  add column if not exists amount_inr_paise bigint,
  add column if not exists razorpay_order_id text,
  add column if not exists razorpay_payment_id text;
create unique index if not exists subscription_payments_razorpay_payment_key
  on subscription_payments (razorpay_payment_id) where razorpay_payment_id is not null;

-- ── 4. Apply a paid order. One transaction, safe to call any number of times
-- (the checkout callback and the webhook race): the order row is locked, and
-- an order that is already paid is a no-op.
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
  v_from date;
  v_to date;
  v_started date;
  v_renewal boolean;
  v_credits numeric;
  v_period date;
  v_today date := (now() at time zone 'utc')::date;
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
    -- Same plan and cycle already managed: extend from the current end date
    -- (or from today if it lapsed). Anything else starts a fresh term today.
    v_renewal := g.paid_plan = o.plan and g.billing_cycle = o.cycle and g.paid_through is not null
                 and g.subscription_source in ('manual', 'razorpay');
    if v_renewal then
      v_from := greatest(g.paid_through, v_today);
      v_started := coalesce(g.subscription_started_on, v_today);
    else
      v_from := v_today;
      v_started := v_today;
    end if;
    v_to := (v_from + make_interval(months => v_months))::date;

    update orgs set
      paid_plan = o.plan,
      billing_cycle = o.cycle,
      subscription_source = 'razorpay',
      subscription_started_on = v_started,
      paid_through = v_to,
      plan = o.plan,
      payment_reminders_from = case when v_renewal then payment_reminders_from else null end
    where id = o.org_id;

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
    insert into credit_ledger (org_id, period_start, kind, credits, note)
    values (o.org_id, v_period, 'topup', v_credits, 'Razorpay add-on ' || o.addon_key || ' (' || p_payment_id || ')');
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

-- ── 5. Mark an order failed or refunded (never overwrites a paid order as failed).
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
  return 'refunded';
end $$;

revoke all on function razorpay_apply_order(text, text, bigint), razorpay_mark_order(text, text, text) from public, anon, authenticated;
grant execute on function razorpay_apply_order(text, text, bigint), razorpay_mark_order(text, text, text) to service_role;

-- Billing accounts: the plan, paid term, credits and payments belong to a PERSON, not to a workspace.
--
--  1. billing_accounts: one per person (the owner). Holds every billing field that used to live on orgs.
--     orgs.billing_account_id points at the account that pays for the workspace.
--  2. orgs keeps a COPY of the account's billing fields, kept in sync both ways by triggers, so the
--     ~40 feature gates that read orgs.plan keep working unchanged, and so do writes made by staff
--     tools and crons (a write to one workspace's billing field lands on the account and every
--     workspace on it).
--  3. credit_ledger, subscription_terms, subscription_payments, billing_reminders, razorpay_orders and
--     razorpay_subscriptions are keyed by account_id. org_id stays as "which workspace" and is set to
--     null when a workspace is deleted, so deleting a workspace never touches the subscription.
--  4. Credit and term functions keep their signatures. Each one accepts a workspace id OR a billing
--     account id (uuids never collide) and works on the account's single pool.
--  5. Brand and prompt limits count across every workspace on the account.
--  6. The trial is per account: a free account may own one workspace, a paid account any number.
--  7. Data move. Every workspace goes to its owner's account. When one person owns several
--     workspaces, the account takes the plan of the best one (highest plan, then latest paid-through),
--     the later paid-through date is kept, the other workspaces' unused allowance becomes an add-on
--     on the account, every payment stays as history, and accounts that had two or more paid
--     workspaces are flagged for staff review.
--
-- Rows from a merged-away workspace that must not count towards the pool (its allowance rows and its
-- terms) are kept as history with legacy = true.

-- ── 1. Accounts ─────────────────────────────────────────────────────────────
create table if not exists billing_accounts (
  id uuid primary key default gen_random_uuid(),
  -- Null once the person is deleted: the account stays as the billing record.
  owner_id uuid unique references auth.users(id) on delete set null,
  plan text not null default 'trial' check (plan in ('trial', 'starter', 'pro', 'advanced')),
  paid_plan text check (paid_plan in ('starter', 'pro', 'advanced')),
  billing_cycle text check (billing_cycle in ('monthly', 'annual')),
  subscription_source text check (subscription_source in ('manual', 'stripe', 'razorpay')),
  subscription_started_on date,
  paid_through date,
  grace_days int not null default 7 check (grace_days between 0 and 60),
  payment_reminders_from date,
  billing_notes text,
  trial_ends_at timestamptz,
  trial_email_stage text check (trial_email_stage in ('ending', 'expired')),
  trial_credits_blocked boolean not null default true,
  billing_review boolean not null default false,
  billing_review_reason text,
  created_at timestamptz not null default now()
);

alter table billing_accounts enable row level security;
revoke all on billing_accounts from anon, authenticated;
grant select on billing_accounts to authenticated;

create or replace function billing_accounts_defaults() returns trigger language plpgsql as $$
begin
  if new.plan = 'trial' and new.trial_ends_at is null then
    new.trial_ends_at := now() + interval '7 days';
  end if;
  return new;
end $$;
drop trigger if exists billing_accounts_defaults on billing_accounts;
create trigger billing_accounts_defaults before insert on billing_accounts
  for each row execute function billing_accounts_defaults();

alter table orgs add column if not exists billing_account_id uuid references billing_accounts(id) on delete restrict;
create index if not exists orgs_billing_account_idx on orgs (billing_account_id);

-- ── 2. Billing tables gain account_id (+ legacy for merged-away history) ────
alter table credit_ledger add column if not exists account_id uuid references billing_accounts(id) on delete cascade;
alter table credit_ledger add column if not exists legacy boolean not null default false;
alter table subscription_terms add column if not exists account_id uuid references billing_accounts(id) on delete cascade;
alter table subscription_terms add column if not exists legacy boolean not null default false;
alter table subscription_payments add column if not exists account_id uuid references billing_accounts(id) on delete cascade;
alter table billing_reminders add column if not exists account_id uuid references billing_accounts(id) on delete cascade;
alter table razorpay_orders add column if not exists account_id uuid references billing_accounts(id) on delete cascade;
alter table razorpay_subscriptions add column if not exists account_id uuid references billing_accounts(id) on delete cascade;
alter table razorpay_subscriptions add column if not exists legacy boolean not null default false;

-- ── 3. Data move ────────────────────────────────────────────────────────────
-- Runs with the OLD credit functions still in place: a merged-away workspace's unused allowance is
-- measured the way it was measured until now.
do $$
declare
  r record;
  v_rem numeric; v_held numeric; v_reset date; v_exp timestamptz;
  v_today date := (now() at time zone 'utc')::date;
  v_best date; v_start date; v_months int; v_acc billing_accounts%rowtype;
begin
  -- Who pays for each workspace: its earliest owner (then admin, then member).
  create temp table _bill_owner on commit drop as
  select o.id as org_id,
         (select m.user_id from org_members m where m.org_id = o.id
           order by case m.role when 'owner' then 0 when 'admin' then 1 else 2 end, m.created_at, m.user_id limit 1) as user_id,
         null::uuid as acc
  from orgs o where o.billing_account_id is null;

  insert into billing_accounts (owner_id, trial_ends_at)
    select distinct b.user_id, now() from _bill_owner b
    where b.user_id is not null and not exists (select 1 from billing_accounts x where x.owner_id = b.user_id);
  update _bill_owner b set acc = a.id from billing_accounts a where a.owner_id = b.user_id;
  -- A workspace with nobody in it gets an account of its own.
  update _bill_owner set acc = gen_random_uuid() where acc is null;
  insert into billing_accounts (id, owner_id, trial_ends_at)
    select acc, null, now() from _bill_owner where user_id is null;
  update orgs o set billing_account_id = b.acc from _bill_owner b where b.org_id = o.id;

  -- The workspace whose subscription becomes the account's: highest plan, then latest paid-through.
  create temp table _bill_rank on commit drop as
  select o.id as org_id, o.billing_account_id as acc,
         row_number() over (partition by o.billing_account_id
           order by case o.plan when 'advanced' then 3 when 'pro' then 2 when 'starter' then 1 else 0 end desc,
                    o.paid_through desc nulls last, o.created_at, o.id) as rn
  from orgs o where o.id in (select org_id from _bill_owner);

  update billing_accounts a set
    plan = o.plan, paid_plan = o.paid_plan, billing_cycle = o.billing_cycle, subscription_source = o.subscription_source,
    subscription_started_on = o.subscription_started_on, paid_through = o.paid_through, grace_days = o.grace_days,
    payment_reminders_from = o.payment_reminders_from, billing_notes = o.billing_notes, trial_ends_at = o.trial_ends_at,
    trial_email_stage = o.trial_email_stage, trial_credits_blocked = o.trial_credits_blocked,
    billing_review = o.billing_review, billing_review_reason = o.billing_review_reason, created_at = o.created_at
  from _bill_rank k join orgs o on o.id = k.org_id
  where k.rn = 1 and a.id = k.acc;

  update credit_ledger x set account_id = o.billing_account_id from orgs o where o.id = x.org_id and x.account_id is null;
  update subscription_terms x set account_id = o.billing_account_id from orgs o where o.id = x.org_id and x.account_id is null;
  update subscription_payments x set account_id = o.billing_account_id from orgs o where o.id = x.org_id and x.account_id is null;
  update billing_reminders x set account_id = o.billing_account_id from orgs o where o.id = x.org_id and x.account_id is null;
  update razorpay_orders x set account_id = o.billing_account_id from orgs o where o.id = x.org_id and x.account_id is null;
  update razorpay_subscriptions x set account_id = o.billing_account_id from orgs o where o.id = x.org_id and x.account_id is null;

  -- Merged-away workspaces.
  for r in
    select k.org_id, k.acc, o.name, o.plan, o.paid_through, o.billing_review, o.billing_review_reason
    from _bill_rank k join orgs o on o.id = k.org_id where k.rn > 1
  loop
    -- Unused allowance (counting credits a run is holding right now, which settle will charge to the pool).
    select b.allowance_remaining, b.next_reset into v_rem, v_reset from credits_breakdown(r.org_id) b;
    select coalesce(-sum(l.credits), 0) into v_held from credit_ledger l
      where l.org_id = r.org_id and l.kind = 'reserve' and l.period_start = credit_period_start(r.org_id)
        and not exists (select 1 from credit_ledger d where d.run_id = l.run_id and d.kind in ('release', 'debit'));
    v_rem := coalesce(v_rem, 0) + v_held;
    if v_rem > 0 then
      v_exp := greatest(coalesce(v_reset, r.paid_through, v_today)::timestamptz, now() + interval '30 days');
      insert into credit_ledger (account_id, org_id, period_start, kind, credits, expires_at, ref, note)
        values (r.acc, r.org_id, v_today, 'addon', v_rem, v_exp, 'merge:' || r.org_id,
                'Unused allowance from workspace "' || r.name || '", moved into the account');
    end if;
    update credit_ledger set legacy = true
      where org_id = r.org_id and kind in ('grant', 'topup', 'reserve', 'release', 'debit', 'refund', 'reversal');
    update subscription_terms set legacy = true where org_id = r.org_id;
    update razorpay_subscriptions set legacy = true
      where org_id = r.org_id and status in ('created', 'authenticated', 'active', 'pending', 'halted', 'paused');
    if found then
      update billing_accounts set billing_review = true,
        billing_review_reason = concat_ws('; ', billing_review_reason, 'Workspace "' || r.name || '" still has its own auto-renew: cancel it in Razorpay')
        where id = r.acc;
    end if;
    delete from billing_reminders where org_id = r.org_id;
    if r.billing_review then
      update billing_accounts set billing_review = true,
        billing_review_reason = concat_ws('; ', billing_review_reason, r.billing_review_reason) where id = r.acc;
    end if;
  end loop;

  -- Accounts that had two or more paid workspaces: keep the later paid-through date and flag for staff.
  for r in
    select k.acc, count(*) as paid_count, max(o.paid_through) as best_through,
           string_agg(o.name || ' (' || o.plan || coalesce(', paid through ' || o.paid_through, '') || ')', ', ' order by k.rn) as names
    from _bill_rank k join orgs o on o.id = k.org_id
    where o.plan <> 'trial'
    group by k.acc having count(*) >= 2
  loop
    select * into v_acc from billing_accounts where id = r.acc;
    v_best := r.best_through;
    if v_best is not null and v_best > coalesce(v_acc.paid_through, '-infinity'::date) then
      select max(term_end) into v_start from subscription_terms
        where account_id = r.acc and not legacy and voided_at is null;
      if v_start is not null and v_acc.paid_plan is not null then
        v_start := greatest(v_start, v_today);
        if v_start < v_best then
          v_months := least(24, greatest(1, ceil(extract(epoch from (v_best::timestamp - v_start::timestamp)) / (30.44 * 86400))::int));
          insert into subscription_terms (account_id, org_id, plan, cycle, months, term_start, term_end, source, ref)
            values (r.acc, (select org_id from _bill_rank where acc = r.acc and rn = 1), v_acc.paid_plan,
                    coalesce(v_acc.billing_cycle, 'monthly'), v_months, v_start, v_best, 'manual', 'merge-extension');
        end if;
      end if;
      update billing_accounts set paid_through = v_best where id = r.acc;
    end if;
    update billing_accounts set billing_review = true,
      billing_review_reason = concat_ws('; ', billing_review_reason,
        'Merged ' || r.paid_count || ' paid workspaces into one account: ' || r.names || '. Kept the highest plan and the latest paid-through date; check whether a refund is due')
      where id = r.acc;
  end loop;

  -- Every workspace now shows its account's billing.
  update orgs o set
    plan = a.plan, paid_plan = a.paid_plan, billing_cycle = a.billing_cycle, subscription_source = a.subscription_source,
    subscription_started_on = a.subscription_started_on, paid_through = a.paid_through, grace_days = a.grace_days,
    payment_reminders_from = a.payment_reminders_from, billing_notes = a.billing_notes, trial_ends_at = a.trial_ends_at,
    trial_email_stage = a.trial_email_stage, trial_credits_blocked = a.trial_credits_blocked,
    billing_review = a.billing_review, billing_review_reason = a.billing_review_reason
  from billing_accounts a where a.id = o.billing_account_id;
end $$;

alter table orgs alter column billing_account_id set not null;

-- ── 4. Keys: account_id required, workspace optional and kept on delete ────
do $$
declare t text;
begin
  foreach t in array array['credit_ledger', 'subscription_terms', 'subscription_payments', 'billing_reminders', 'razorpay_orders', 'razorpay_subscriptions'] loop
    execute format('alter table %I alter column account_id set not null', t);
    execute format('alter table %I alter column org_id drop not null', t);
    execute format('alter table %I drop constraint if exists %I', t, t || '_org_id_fkey');
    execute format('alter table %I add constraint %I foreign key (org_id) references orgs(id) on delete set null', t, t || '_org_id_fkey');
  end loop;
end $$;

drop index if exists credit_ledger_one_grant;
create unique index credit_ledger_one_grant on credit_ledger (account_id, period_start) where kind = 'grant' and not legacy;
drop index if exists credit_ledger_ref_unique;
create unique index credit_ledger_ref_unique on credit_ledger (account_id, ref) where ref is not null and not legacy;
create index if not exists credit_ledger_account_idx on credit_ledger (account_id, period_start);

drop index if exists subscription_terms_org_start;
create unique index subscription_terms_account_start on subscription_terms (account_id, term_start) where voided_at is null and not legacy;
create index if not exists subscription_terms_account_idx on subscription_terms (account_id, term_start desc);

create index if not exists subscription_payments_account_idx on subscription_payments (account_id, created_at desc);
create index if not exists razorpay_orders_account_idx on razorpay_orders (account_id, created_at desc);

alter table billing_reminders drop constraint if exists billing_reminders_org_id_kind_stage_due_date_key;
create unique index if not exists billing_reminders_account_key on billing_reminders (account_id, kind, stage, due_date);

drop index if exists razorpay_subscriptions_one_live;
create unique index razorpay_subscriptions_one_live on razorpay_subscriptions (account_id)
  where status in ('created', 'authenticated', 'active', 'pending', 'halted', 'paused') and not legacy;
create index if not exists razorpay_subscriptions_account_idx on razorpay_subscriptions (account_id, created_at desc);

-- A deleted workspace no longer takes billing with it, so there is nothing to archive on that path.
drop trigger if exists orgs_archive_billing on orgs;
-- The trial clock now starts with the account (billing_accounts_defaults).
drop trigger if exists orgs_set_trial_ends_at on orgs;

-- ── 5. Helpers ──────────────────────────────────────────────────────────────
-- A workspace id or a billing account id → the billing account.
create or replace function billing_account_of(p_id uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce((select billing_account_id from orgs where id = p_id), (select id from billing_accounts where id = p_id))
$$;

-- The workspace, when p_id is one (null for an account id).
create or replace function billing_org_or_null(p_id uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select id from orgs where id = p_id
$$;

create or replace function billing_ensure_account(p_user uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  select id into v_id from billing_accounts where owner_id = p_user;
  if v_id is null then
    insert into billing_accounts (owner_id) values (p_user) on conflict (owner_id) do nothing returning id into v_id;
    if v_id is null then select id into v_id from billing_accounts where owner_id = p_user; end if;
  end if;
  return v_id;
end $$;

create or replace function is_billing_account_owner(p_account uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from billing_accounts where id = p_account and owner_id = auth.uid())
$$;

create or replace function can_view_billing_account(p_account uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_billing_account_owner(p_account)
      or exists (select 1 from orgs o where o.billing_account_id = p_account and is_org_member(o.id))
$$;

-- ── 6. Keep workspaces and their account in sync ────────────────────────────
-- account → every workspace on it
create or replace function billing_accounts_mirror() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform set_config('billing.mirror', 'on', true);
  update orgs o set
    plan = new.plan, paid_plan = new.paid_plan, billing_cycle = new.billing_cycle, subscription_source = new.subscription_source,
    subscription_started_on = new.subscription_started_on, paid_through = new.paid_through, grace_days = new.grace_days,
    payment_reminders_from = new.payment_reminders_from, billing_notes = new.billing_notes, trial_ends_at = new.trial_ends_at,
    trial_email_stage = new.trial_email_stage, trial_credits_blocked = new.trial_credits_blocked,
    billing_review = new.billing_review, billing_review_reason = new.billing_review_reason
  where o.billing_account_id = new.id
    and (o.plan, o.paid_plan, o.billing_cycle, o.subscription_source, o.subscription_started_on, o.paid_through, o.grace_days,
         o.payment_reminders_from, o.billing_notes, o.trial_ends_at, o.trial_email_stage, o.trial_credits_blocked,
         o.billing_review, o.billing_review_reason)
        is distinct from
        (new.plan, new.paid_plan, new.billing_cycle, new.subscription_source, new.subscription_started_on, new.paid_through, new.grace_days,
         new.payment_reminders_from, new.billing_notes, new.trial_ends_at, new.trial_email_stage, new.trial_credits_blocked,
         new.billing_review, new.billing_review_reason);
  perform set_config('billing.mirror', 'off', true);
  return new;
end $$;
drop trigger if exists billing_accounts_mirror on billing_accounts;
create trigger billing_accounts_mirror after update on billing_accounts
  for each row execute function billing_accounts_mirror();

-- A workspace moved to another account takes that account's billing.
create or replace function orgs_billing_account_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare a billing_accounts%rowtype;
begin
  if new.billing_account_id is distinct from old.billing_account_id then
    select * into a from billing_accounts where id = new.billing_account_id;
    new.plan := a.plan; new.paid_plan := a.paid_plan; new.billing_cycle := a.billing_cycle;
    new.subscription_source := a.subscription_source; new.subscription_started_on := a.subscription_started_on;
    new.paid_through := a.paid_through; new.grace_days := a.grace_days; new.payment_reminders_from := a.payment_reminders_from;
    new.billing_notes := a.billing_notes; new.trial_ends_at := a.trial_ends_at; new.trial_email_stage := a.trial_email_stage;
    new.trial_credits_blocked := a.trial_credits_blocked; new.billing_review := a.billing_review;
    new.billing_review_reason := a.billing_review_reason;
  end if;
  return new;
end $$;
drop trigger if exists orgs_billing_account_change on orgs;
create trigger orgs_billing_account_change before update of billing_account_id on orgs
  for each row execute function orgs_billing_account_change();

-- A billing field written on a workspace (staff tools, crons, the trial guard) is written to the account.
create or replace function orgs_billing_to_account() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('billing.mirror', true) = 'on' or new.billing_account_id is distinct from old.billing_account_id then
    return new;
  end if;
  if (new.plan, new.paid_plan, new.billing_cycle, new.subscription_source, new.subscription_started_on, new.paid_through, new.grace_days,
      new.payment_reminders_from, new.billing_notes, new.trial_ends_at, new.trial_email_stage, new.trial_credits_blocked,
      new.billing_review, new.billing_review_reason)
     is distinct from
     (old.plan, old.paid_plan, old.billing_cycle, old.subscription_source, old.subscription_started_on, old.paid_through, old.grace_days,
      old.payment_reminders_from, old.billing_notes, old.trial_ends_at, old.trial_email_stage, old.trial_credits_blocked,
      old.billing_review, old.billing_review_reason) then
    update billing_accounts set
      plan = new.plan, paid_plan = new.paid_plan, billing_cycle = new.billing_cycle, subscription_source = new.subscription_source,
      subscription_started_on = new.subscription_started_on, paid_through = new.paid_through, grace_days = new.grace_days,
      payment_reminders_from = new.payment_reminders_from, billing_notes = new.billing_notes, trial_ends_at = new.trial_ends_at,
      trial_email_stage = new.trial_email_stage, trial_credits_blocked = new.trial_credits_blocked,
      billing_review = new.billing_review, billing_review_reason = new.billing_review_reason
    where id = new.billing_account_id;
  end if;
  return new;
end $$;
drop trigger if exists orgs_billing_to_account on orgs;
create trigger orgs_billing_to_account after update on orgs
  for each row execute function orgs_billing_to_account();

-- New workspace: the creator's account (created on first use). A workspace inserted by the service
-- role with no account (staff tools, tests) gets its own account seeded from the row; it is claimed
-- by the first owner added to it (org_members_billing).
create or replace function orgs_billing_account_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare a billing_accounts%rowtype;
begin
  if new.billing_account_id is null then
    if auth.uid() is not null then
      new.billing_account_id := billing_ensure_account(auth.uid());
    else
      insert into billing_accounts (owner_id, plan, paid_plan, billing_cycle, subscription_source, subscription_started_on,
        paid_through, grace_days, payment_reminders_from, billing_notes, trial_ends_at, trial_email_stage,
        trial_credits_blocked, billing_review, billing_review_reason)
      values (null, new.plan, new.paid_plan, new.billing_cycle, new.subscription_source, new.subscription_started_on,
        new.paid_through, new.grace_days, new.payment_reminders_from, new.billing_notes, new.trial_ends_at, new.trial_email_stage,
        new.trial_credits_blocked, new.billing_review, new.billing_review_reason)
      returning id into new.billing_account_id;
    end if;
  end if;
  select * into a from billing_accounts where id = new.billing_account_id;
  if not found then raise exception 'billing account % does not exist', new.billing_account_id; end if;
  new.plan := a.plan; new.paid_plan := a.paid_plan; new.billing_cycle := a.billing_cycle;
  new.subscription_source := a.subscription_source; new.subscription_started_on := a.subscription_started_on;
  new.paid_through := a.paid_through; new.grace_days := a.grace_days; new.payment_reminders_from := a.payment_reminders_from;
  new.billing_notes := a.billing_notes; new.trial_ends_at := a.trial_ends_at; new.trial_email_stage := a.trial_email_stage;
  new.trial_credits_blocked := a.trial_credits_blocked; new.billing_review := a.billing_review;
  new.billing_review_reason := a.billing_review_reason;
  return new;
end $$;
-- Named to fire before orgs_single_trial (triggers of one kind fire in name order).
drop trigger if exists orgs_billing_account_insert on orgs;
create trigger orgs_billing_account_insert before insert on orgs
  for each row execute function orgs_billing_account_insert();

-- Billing rows written with only a workspace get that workspace's account.
create or replace function billing_fill_account() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.account_id is null and new.org_id is not null then
    select billing_account_id into new.account_id from orgs where id = new.org_id;
  end if;
  return new;
end $$;
do $$
declare t text;
begin
  -- "billing_fill_account" sorts before subscription_terms_no_overlap, so the overlap check sees the account.
  foreach t in array array['credit_ledger', 'subscription_terms', 'subscription_payments', 'billing_reminders', 'razorpay_orders', 'razorpay_subscriptions'] loop
    execute format('drop trigger if exists billing_fill_account on %I', t);
    execute format('create trigger billing_fill_account before insert on %I for each row execute function billing_fill_account()', t);
  end loop;
end $$;

-- Ownership changes. The account that pays for a workspace follows its owners:
--  * the first owner added to an ownerless workspace claims it (staff-created workspaces);
--  * when the paying person leaves the workspace or stops being an owner, the next owner's account pays.
create or replace function org_members_billing() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  a billing_accounts%rowtype; v_org uuid; v_user_acc uuid; v_next uuid;
begin
  v_org := case when tg_op = 'DELETE' then old.org_id else new.org_id end;
  select b.* into a from billing_accounts b join orgs o on o.billing_account_id = b.id where o.id = v_org;
  if not found then return null; end if;  -- the workspace itself is being deleted

  if tg_op = 'INSERT' then
    if new.role = 'owner' and a.owner_id is null
       and (select count(*) from orgs where billing_account_id = a.id) = 1 then
      select id into v_user_acc from billing_accounts where owner_id = new.user_id;
      if v_user_acc is null then
        update billing_accounts set owner_id = new.user_id where id = a.id;
      elsif not exists (select 1 from credit_ledger where account_id = a.id)
        and not exists (select 1 from subscription_terms where account_id = a.id)
        and not exists (select 1 from razorpay_orders where account_id = a.id)
        and not exists (select 1 from subscription_payments where account_id = a.id) then
        update orgs set billing_account_id = v_user_acc where id = v_org;
        delete from billing_accounts where id = a.id;
      end if;
    end if;
    return null;
  end if;

  -- DELETE, or UPDATE that takes the owner role away from the paying person.
  if old.user_id is distinct from a.owner_id then return null; end if;
  if tg_op = 'UPDATE' and (old.role <> 'owner' or new.role = 'owner') then return null; end if;
  select m.user_id into v_next from org_members m
    where m.org_id = v_org and m.role = 'owner' and m.user_id <> old.user_id
    order by m.created_at, m.user_id limit 1;
  if v_next is not null then
    update orgs set billing_account_id = billing_ensure_account(v_next) where id = v_org;
  end if;
  return null;
end $$;
drop trigger if exists org_members_billing on org_members;
create trigger org_members_billing after insert or update of role or delete on org_members
  for each row execute function org_members_billing();

-- ── 7. Trial and limits per account ─────────────────────────────────────────
create or replace function enforce_single_trial_org() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  -- Serialise concurrent inserts by the same account.
  perform pg_advisory_xact_lock(hashtextextended('trial-org:' || new.billing_account_id::text, 0));
  if (select plan from billing_accounts where id = new.billing_account_id) = 'trial'
     and exists (select 1 from orgs where billing_account_id = new.billing_account_id) then
    raise exception 'The free plan allows one workspace. Upgrade or delete your existing one to create another.'
      using errcode = 'check_violation';
  end if;
  return new;
end $$;

create or replace function enforce_project_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_acc uuid; v_max int; v_count int;
begin
  select o.billing_account_id into v_acc from orgs o where o.id = new.org_id;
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
  select pl.max_prompts into v_max from plan_limits pl join billing_accounts a on a.plan = pl.plan where a.id = v_acc;
  if v_max is null then return new; end if;
  select count(*) into v_count from prompts pr join projects pj on pj.id = pr.project_id join orgs o on o.id = pj.org_id
    where o.billing_account_id = v_acc;
  if v_count >= v_max then
    raise exception 'plan_limit_prompts: your plan allows up to % prompts across all brands', v_max using errcode = 'P0001';
  end if;
  return new;
end $$;

-- ── 8. Terms and credits on the account ─────────────────────────────────────
create or replace function subscription_terms_no_overlap() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.voided_at is null and not new.legacy and exists (
    select 1 from subscription_terms t
    where t.account_id = new.account_id and t.id <> new.id and t.voided_at is null and not t.legacy
      and t.term_start < new.term_end and t.term_end > new.term_start
  ) then
    raise exception 'subscription terms overlap' using errcode = '23P01';
  end if;
  return new;
end $$;

create or replace function billing_active_term(p_org uuid, p_on date default (now() at time zone 'utc')::date)
returns subscription_terms language sql stable security definer set search_path = public as $$
  select * from subscription_terms
  where account_id = billing_account_of(p_org) and voided_at is null and not legacy and term_start <= p_on and term_end >= p_on
  order by term_start desc limit 1
$$;

create or replace function credit_period_start(p_org uuid) returns date
language plpgsql stable security definer set search_path = public as $$
declare
  v_acc uuid := billing_account_of(p_org);
  a billing_accounts%rowtype;
  t subscription_terms;
  v_today date := (now() at time zone 'utc')::date;
begin
  select * into a from billing_accounts where id = v_acc;
  if not found then return null; end if;
  -- Trial (and a lapsed paid account that reconcile moved back to trial): one period from creation.
  if a.plan = 'trial' then return a.created_at::date; end if;

  -- Latest live term that has started; if it has ended, this is its last cycle (nothing new is granted).
  select * into t from subscription_terms
    where account_id = v_acc and voided_at is null and not legacy and term_start <= v_today
    order by term_start desc limit 1;
  if t.id is null then
    -- Only voided terms: keep the last cycle so a refunded account cannot fall back to calendar grants.
    select * into t from subscription_terms where account_id = v_acc and not legacy and term_start <= v_today
      order by term_start desc limit 1;
  end if;
  if t.id is null then
    -- No terms at all (a plan set by staff without a subscription): the old calendar month.
    return date_trunc('month', now())::date;
  end if;
  return billing_cycle_start(t.term_start, billing_cycle_index(t.term_start, t.months, least(v_today, t.term_end)));
end $$;

create or replace function credits_allowance_sum(p_org uuid, p_period date) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(credits), 0) from credit_ledger
  where account_id = billing_account_of(p_org) and period_start = p_period and not legacy
    and kind in ('grant', 'topup', 'reserve', 'release', 'debit', 'refund', 'reversal')
$$;

create or replace function credits_addon_remaining(p_org uuid, p_at timestamptz default now()) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(a.credits + coalesce((select sum(u.credits) from credit_ledger u where u.addon_id = a.id), 0)), 0)
  from credit_ledger a
  where a.account_id = billing_account_of(p_org) and a.kind = 'addon' and (a.expires_at is null or a.expires_at > p_at)
$$;

create or replace function credits_breakdown(p_org uuid)
returns table (allowance_remaining numeric, addon_remaining numeric, next_addon_expiry timestamptz, cycle_start date, next_reset date, term_active boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  v_acc uuid := billing_account_of(p_org);
  a billing_accounts%rowtype;
  t subscription_terms;
  v_today date := (now() at time zone 'utc')::date;
  v_idx int;
begin
  select * into a from billing_accounts where id = v_acc;
  if not found then return; end if;
  cycle_start := credit_period_start(v_acc);
  allowance_remaining := credits_allowance_sum(v_acc, cycle_start);
  addon_remaining := credits_addon_remaining(v_acc);
  select min(x.expires_at) into next_addon_expiry from credit_ledger x
    where x.account_id = v_acc and x.kind = 'addon' and x.expires_at > now()
      and x.credits + coalesce((select sum(u.credits) from credit_ledger u where u.addon_id = x.id), 0) > 0;
  term_active := false;
  next_reset := null;
  if a.plan <> 'trial' then
    select * into t from billing_active_term(v_acc, v_today);
    if t.id is not null then
      term_active := true;
      v_idx := billing_cycle_index(t.term_start, t.months, v_today);
      next_reset := case when v_idx + 1 < t.months then billing_cycle_start(t.term_start, v_idx + 1) else t.term_end end;
    elsif not exists (select 1 from subscription_terms where account_id = v_acc and not legacy) then
      next_reset := (date_trunc('month', now()) + interval '1 month')::date;
    end if;
  end if;
  return next;
end $$;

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
      if v_net < coalesce(v_credits, 0) then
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

create or replace function credits_reserve(p_org uuid, p_run uuid, p_credits numeric) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_acc uuid := billing_account_of(p_org);
  v_org uuid;
  v_bal numeric; v_period date; v_allow numeric; v_a numeric; v_b numeric; v_take numeric; r record;
begin
  perform pg_advisory_xact_lock(hashtext('credits:' || v_acc::text));
  select coalesce((select org_id from runs where id = p_run), billing_org_or_null(p_org)) into v_org;
  v_bal := credits_ensure_grant(p_org);
  v_period := credit_period_start(v_acc);
  if p_credits <= 0 or v_bal < p_credits then return false; end if;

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

create or replace function credits_settle(p_org uuid, p_run uuid, p_actual numeric) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_acc uuid := billing_account_of(p_org);
  v_org uuid;
  v_held numeric; v_period date; v_cur date; v_allow numeric; v_da numeric; v_rest numeric; v_take numeric; r record;
begin
  perform pg_advisory_xact_lock(hashtext('credits:' || v_acc::text));
  if exists (select 1 from credit_ledger where run_id = p_run and kind in ('release', 'debit', 'addon_release', 'addon_debit')) then return; end if;
  select coalesce((select org_id from runs where id = p_run), billing_org_or_null(p_org)) into v_org;

  -- A hold made before its workspace was merged into the account is history (the merge already
  -- returned it to the pool), so only live holds are released; the usage is charged to the pool.
  select period_start into v_period from credit_ledger
    where run_id = p_run and kind in ('reserve', 'addon_hold') and not legacy order by created_at, id limit 1;
  if v_period is null then v_period := credit_period_start(v_acc); end if;
  v_cur := credit_period_start(v_acc);

  select coalesce(-sum(credits), 0) into v_held from credit_ledger where run_id = p_run and kind = 'reserve' and not legacy;
  if v_held > 0 then
    insert into credit_ledger (account_id, org_id, period_start, kind, credits, run_id, note)
      values (v_acc, v_org, v_period, 'release', v_held, p_run, 'run hold released');
  end if;
  for r in
    select addon_id, -sum(credits) as held from credit_ledger where run_id = p_run and kind = 'addon_hold' group by addon_id having -sum(credits) > 0
  loop
    insert into credit_ledger (account_id, org_id, period_start, kind, credits, run_id, addon_id, note)
      values (v_acc, v_org, v_period, 'addon_release', r.held, p_run, r.addon_id, 'run hold released');
  end loop;

  if p_actual > 0 then
    v_allow := credits_allowance_sum(v_acc, v_period);
    v_da := least(p_actual, greatest(v_allow, 0));
    if v_da > 0 then
      insert into credit_ledger (account_id, org_id, period_start, kind, credits, run_id, note)
        values (v_acc, v_org, v_period, 'debit', -v_da, p_run, 'run usage');
    end if;
    v_rest := p_actual - v_da;

    -- The hold's own cycle is used up and a newer cycle has begun: continue in the current one.
    if v_rest > 0 and v_cur is distinct from v_period then
      perform credits_ensure_grant(p_org);
      v_allow := credits_allowance_sum(v_acc, v_cur);
      v_da := least(v_rest, greatest(v_allow, 0));
      if v_da > 0 then
        insert into credit_ledger (account_id, org_id, period_start, kind, credits, run_id, note)
          values (v_acc, v_org, v_cur, 'debit', -v_da, p_run, 'run usage (next cycle)');
        v_rest := v_rest - v_da;
      end if;
    end if;

    if v_rest > 0 then
      for r in
        select a.id, a.credits + coalesce((select sum(u.credits) from credit_ledger u where u.addon_id = a.id), 0) as rem
        from credit_ledger a
        where a.account_id = v_acc and a.kind = 'addon' and (a.expires_at is null or a.expires_at > now())
        order by a.expires_at nulls last, a.created_at, a.id
      loop
        exit when v_rest <= 0;
        continue when r.rem <= 0;
        v_take := least(r.rem, v_rest);
        insert into credit_ledger (account_id, org_id, period_start, kind, credits, run_id, addon_id, note)
          values (v_acc, v_org, v_cur, 'addon_debit', -v_take, p_run, r.id, 'run usage');
        v_rest := v_rest - v_take;
      end loop;
      -- An overrun beyond everything spendable goes against the current allowance, as before.
      if v_rest > 0 then
        insert into credit_ledger (account_id, org_id, period_start, kind, credits, run_id, note)
          values (v_acc, v_org, v_cur, 'debit', -v_rest, p_run, 'run usage');
      end if;
    end if;
  end if;
  update runs set credits_used = greatest(p_actual, 0) where id = p_run;
end $$;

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
  if p_source not in ('manual', 'razorpay') then return jsonb_build_object('result', 'bad_source'); end if;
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
                 and g.subscription_source in ('manual', 'razorpay');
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

create or replace function razorpay_apply_order(p_order_id text, p_payment_id text, p_amount_paise bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  o razorpay_orders%rowtype;
  g billing_accounts%rowtype;
  v_target uuid;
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

  perform pg_advisory_xact_lock(hashtext('credits:' || o.account_id::text));
  select * into g from billing_accounts where id = o.account_id for update;
  if not found then return jsonb_build_object('result', 'org_missing'); end if;
  -- Credit the account the order was placed for; name the workspace when it is still on that account.
  v_target := case when exists (select 1 from orgs where id = o.org_id and billing_account_id = o.account_id)
                   then o.org_id else o.account_id end;

  if o.kind = 'plan' then
    v_months := case when o.cycle = 'annual' then 12 else 1 end;
    v_res := subscription_apply_term(v_target, o.plan, o.cycle, v_months, 'razorpay', o.razorpay_order_id);
    if v_res ->> 'result' <> 'applied' then
      -- Money moved but nothing was applied (for example a plan change mid-term): staff decide.
      return jsonb_build_object('result', v_res ->> 'result');
    end if;
    v_from := (v_res ->> 'term_start')::date;
    v_to := (v_res ->> 'term_end')::date;

    insert into subscription_payments
      (account_id, org_id, months_covered, amount_usd, method, note, period_from, period_to, recorded_by,
       amount_inr_paise, razorpay_order_id, razorpay_payment_id)
    values
      (o.account_id, billing_org_or_null(v_target), v_months, null, 'razorpay', 'Razorpay ' || p_payment_id, v_from, v_to, 'razorpay',
       o.amount_paise, o.razorpay_order_id, p_payment_id);
  else
    v_credits := coalesce((o.notes ->> 'credits')::numeric, 0);
    if v_credits <= 0 then
      return jsonb_build_object('result', 'unsupported_addon');
    end if;
    perform credits_ensure_grant(v_target);
    select credit_period_start(o.account_id) into v_period;
    insert into credit_ledger (account_id, org_id, period_start, kind, credits, expires_at, ref, note)
    values (o.account_id, billing_org_or_null(v_target), v_period, 'addon', v_credits, now() + interval '12 months', 'addon:' || o.razorpay_order_id,
            'Razorpay add-on ' || o.addon_key || ' (' || p_payment_id || ')');
  end if;

  update razorpay_orders set status = 'paid', razorpay_payment_id = p_payment_id, paid_at = now() where id = o.id;

  return jsonb_build_object(
    'result', 'applied',
    'kind', o.kind,
    'org_id', o.org_id,
    'account_id', o.account_id,
    'plan', o.plan,
    'months', v_months,
    'period_from', v_from,
    'period_to', v_to,
    'credits', v_credits
  );
end $$;

create or replace function credits_reverse_for_order(p_order_id text, p_reason text)
returns jsonb language plpgsql security definer set search_path = public as $$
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
  perform pg_advisory_xact_lock(hashtext('credits:' || o.account_id::text));
  v_ref := 'reversal:' || p_order_id || ':' || coalesce(nullif(p_reason, ''), 'refund');

  if o.kind = 'plan' then
    select * into t from subscription_terms where account_id = o.account_id and ref = p_order_id order by created_at desc limit 1;
    if t.id is null then
      update billing_accounts set billing_review = true, billing_review_reason = coalesce(billing_review_reason, 'Refunded payment has no term: ' || p_order_id) where id = o.account_id;
      return jsonb_build_object('result', 'no_term');
    end if;
    update subscription_terms set voided_at = coalesce(voided_at, now()), void_reason = coalesce(void_reason, p_reason) where id = t.id;
    -- The grant that belongs to this order is the one for the cycle running now (or the last cycle
    -- of the term if it has ended). Earlier cycles of an annual term have already expired and other
    -- orders' terms have their own cycles, so nothing else is touched.
    select period_start, credits into v_period, v_grant from credit_ledger
      where account_id = o.account_id and kind = 'grant' and not legacy
        and period_start = billing_cycle_start(t.term_start, billing_cycle_index(t.term_start, t.months, least(v_today, t.term_end)))
        and period_start >= t.term_start and period_start < t.term_end;
    -- Runs that hold credits right now: their unused part comes back on settle, so the reversal is
    -- capped at what is settled today (never negative) and the account is flagged to be re-checked.
    select coalesce(-sum(l.credits), 0) into v_inflight from credit_ledger l
      where l.account_id = o.account_id and l.kind in ('reserve', 'addon_hold') and not l.legacy
        and not exists (select 1 from credit_ledger d where d.run_id = l.run_id and d.kind in ('release', 'debit', 'addon_release', 'addon_debit'));
    if v_period is not null then
      v_sum := credits_allowance_sum(o.account_id, v_period);
      v_rev := least(v_grant, greatest(v_sum, 0));
      v_spent := v_rev < v_grant;
      if v_rev > 0 then
        insert into credit_ledger (account_id, org_id, period_start, kind, credits, ref, note)
          values (o.account_id, o.org_id, v_period, 'reversal', -v_rev, v_ref, 'reversed: ' || p_reason)
          on conflict (account_id, ref) where ref is not null and not legacy do nothing;
      end if;
    end if;
    update billing_accounts set billing_review = true,
      billing_review_reason = coalesce(billing_review_reason, p_reason || ': plan payment ' || p_order_id
        || case when v_spent then ' (some credits already used)' else '' end
        || case when v_inflight > 0 then ' (a run was in progress: re-check the balance after it finishes)' else '' end)
      where id = o.account_id;
  else
    select * into a from credit_ledger where account_id = o.account_id and kind = 'addon' and ref = 'addon:' || p_order_id;
    if found then
      v_rem := a.credits + coalesce((select sum(u.credits) from credit_ledger u where u.addon_id = a.id), 0);
      v_rev := greatest(v_rem, 0);
      v_spent := v_rev < a.credits;
      select coalesce(-sum(l.credits), 0) into v_inflight from credit_ledger l
        where l.addon_id = a.id and l.kind = 'addon_hold'
          and not exists (select 1 from credit_ledger d where d.run_id = l.run_id and d.addon_id = a.id and d.kind in ('addon_release', 'addon_debit'));
      if v_rev > 0 then
        insert into credit_ledger (account_id, org_id, period_start, kind, credits, addon_id, ref, note)
          values (o.account_id, o.org_id, a.period_start, 'addon_reversal', -v_rev, a.id, v_ref, 'reversed: ' || p_reason)
          on conflict (account_id, ref) where ref is not null and not legacy do nothing;
      end if;
      if v_spent or v_inflight > 0 then
        update billing_accounts set billing_review = true,
          billing_review_reason = coalesce(billing_review_reason, p_reason || ': add-on ' || p_order_id
            || case when v_spent then ' (some credits already used)' else '' end
            || case when v_inflight > 0 then ' (a run was holding some of it)' else '' end) where id = o.account_id;
      end if;
    end if;
  end if;
  return jsonb_build_object('result', 'reversed', 'credits_reversed', v_rev, 'some_used', v_spent, 'run_in_flight', v_inflight > 0);
end $$;

create or replace function razorpay_dispute(p_payment_id text, p_stage text) returns text
language plpgsql security definer set search_path = public as $$
declare o razorpay_orders%rowtype;
begin
  if p_stage not in ('created', 'lost') then return 'bad_stage'; end if;
  select * into o from razorpay_orders where razorpay_payment_id = p_payment_id for update;
  if not found then return 'not_found'; end if;
  if p_stage = 'created' then
    update billing_accounts set billing_review = true, billing_review_reason = coalesce(billing_review_reason, 'Payment dispute opened: ' || o.razorpay_order_id) where id = o.account_id;
    return 'flagged';
  end if;
  if o.status = 'paid' then update razorpay_orders set status = 'refunded' where id = o.id; end if;
  perform credits_reverse_for_order(o.razorpay_order_id, 'dispute_lost');
  return 'reversed';
end $$;

-- The audit now reports per account; org_id names one of its workspaces (for staff links).
drop function if exists credits_audit(uuid);
create function credits_audit(p_org uuid default null)
returns table (org_id uuid, problem text, detail text, period_start date, expected numeric, actual numeric, account_id uuid)
language sql stable security definer set search_path = public as $$
  with scope as (select billing_account_of(p_org) as acc)
  -- More allowance granted inside a term than the term paid for.
  select (select min(o.id::text)::uuid from orgs o where o.billing_account_id = t.account_id), 'over_grant'::text,
         'term ' || t.term_start || ' to ' || t.term_end, t.term_start,
         (t.months * coalesce(pl.credits_per_month, 0))::numeric,
         coalesce((select sum(l.credits) from credit_ledger l
                   where l.account_id = t.account_id and l.kind = 'grant' and not l.legacy and l.period_start >= t.term_start and l.period_start < t.term_end), 0),
         t.account_id
  from subscription_terms t left join plan_limits pl on pl.plan = t.plan, scope
  where t.voided_at is null and not t.legacy and (p_org is null or t.account_id = scope.acc)
    and coalesce((select sum(l.credits) from credit_ledger l
                  where l.account_id = t.account_id and l.kind = 'grant' and not l.legacy and l.period_start >= t.term_start and l.period_start < t.term_end), 0)
        > t.months * coalesce(pl.credits_per_month, 0)
  union all
  -- A grant that is not the start of any cycle of any term (two grants in one cycle, or a grant outside every term).
  -- Grants that predate the account's first term (the trial and the old calendar months) are history, not drift.
  select (select min(o.id::text)::uuid from orgs o where o.billing_account_id = l.account_id), 'grant_off_cycle',
         'grant at ' || l.period_start, l.period_start, 0::numeric, l.credits, l.account_id
  from credit_ledger l, scope
  where l.kind = 'grant' and not l.legacy and (p_org is null or l.account_id = scope.acc)
    and exists (select 1 from subscription_terms x where x.account_id = l.account_id and not x.legacy)
    and l.period_start >= (select min(x.term_start) from subscription_terms x where x.account_id = l.account_id and not x.legacy)
    and not exists (
      select 1 from subscription_terms x, generate_series(0, x.months - 1) gs(n)
      where x.account_id = l.account_id and not x.legacy and billing_cycle_start(x.term_start, gs.n) = l.period_start)
  union all
  -- An add-on spent below zero.
  select (select min(o.id::text)::uuid from orgs o where o.billing_account_id = a.account_id), 'addon_overdrawn',
         'add-on ' || a.id, a.period_start, 0::numeric,
         a.credits + coalesce((select sum(u.credits) from credit_ledger u where u.addon_id = a.id), 0), a.account_id
  from credit_ledger a, scope
  where a.kind = 'addon' and (p_org is null or a.account_id = scope.acc)
    and a.credits + coalesce((select sum(u.credits) from credit_ledger u where u.addon_id = a.id), 0) < 0
$$;

-- ── 9. Access ───────────────────────────────────────────────────────────────
drop policy if exists billing_accounts_select on billing_accounts;
create policy billing_accounts_select on billing_accounts for select using (can_view_billing_account(id));

-- The person who pays sees all of the account's billing; a workspace member sees that workspace's rows.
drop policy if exists credit_ledger_select_members on credit_ledger;
create policy credit_ledger_select_members on credit_ledger for select
  using (is_billing_account_owner(account_id) or (org_id is not null and is_org_member(org_id)));
drop policy if exists subscription_terms_select_members on subscription_terms;
create policy subscription_terms_select_members on subscription_terms for select
  using (is_billing_account_owner(account_id) or (org_id is not null and is_org_member(org_id)));
drop policy if exists subscription_payments_select_members on subscription_payments;
create policy subscription_payments_select_members on subscription_payments for select
  using (is_billing_account_owner(account_id) or (org_id is not null and is_org_member(org_id)));
drop policy if exists billing_reminders_select_members on billing_reminders;
create policy billing_reminders_select_members on billing_reminders for select
  using (is_billing_account_owner(account_id) or (org_id is not null and is_org_member(org_id)));
drop policy if exists razorpay_orders_select_members on razorpay_orders;
create policy razorpay_orders_select_members on razorpay_orders for select
  using (is_billing_account_owner(account_id) or (org_id is not null and is_org_member(org_id)));
drop policy if exists razorpay_subscriptions_select_members on razorpay_subscriptions;
create policy razorpay_subscriptions_select_members on razorpay_subscriptions for select
  using (is_billing_account_owner(account_id) or (org_id is not null and is_org_member(org_id)));

revoke update (billing_account_id) on orgs from authenticated, anon;

revoke execute on function billing_account_of(uuid), billing_org_or_null(uuid), billing_ensure_account(uuid),
  credits_audit(uuid), billing_accounts_mirror(), orgs_billing_account_change(), orgs_billing_to_account(),
  orgs_billing_account_insert(), billing_fill_account(), org_members_billing()
  from public, anon, authenticated;
grant execute on function billing_account_of(uuid), billing_org_or_null(uuid), billing_ensure_account(uuid), credits_audit(uuid)
  to service_role;
revoke execute on function is_billing_account_owner(uuid), can_view_billing_account(uuid) from public, anon;
grant execute on function is_billing_account_owner(uuid), can_view_billing_account(uuid) to authenticated, service_role;

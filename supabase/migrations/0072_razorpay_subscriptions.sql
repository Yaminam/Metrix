-- P2: auto-renewal through Razorpay Subscriptions (card / UPI Autopay / e-mandate). Idempotent.
--
-- A workspace owner or admin turns on auto-renew for its current plan and billing period. Razorpay then
-- charges each renewal itself. Every successful charge is recorded as a normal razorpay_orders row (the
-- charge's own Razorpay order id) and applied by the same idempotent razorpay_apply_order() as a one-off
-- payment, so a renewal extends the term exactly like paying again by hand: one billing ledger, no second
-- code path. A charge is only accepted after the server re-fetches the payment and its invoice from
-- Razorpay and the invoice names our subscription (lib/razorpay/subscriptions.ts).
--
--  1. razorpay_plan_ids: the Razorpay plan created for each (plan, cycle, amount). Created on first use,
--     reused after; a price change creates a new one. Service role only.
--  2. razorpay_subscriptions: one row per Razorpay subscription, with the status Razorpay reports.
--     Members read their own; writes are service role only.

create table if not exists razorpay_plan_ids (
  plan text not null check (plan in ('starter', 'pro', 'advanced')),
  cycle text not null check (cycle in ('monthly', 'annual')),
  amount_paise bigint not null check (amount_paise > 0),
  razorpay_plan_id text not null unique,
  created_at timestamptz not null default now(),
  primary key (plan, cycle, amount_paise)
);
alter table razorpay_plan_ids enable row level security;
revoke all on razorpay_plan_ids from anon, authenticated;
grant select, insert, update, delete on razorpay_plan_ids to service_role;

create table if not exists razorpay_subscriptions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references orgs(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  plan text not null check (plan in ('starter', 'pro', 'advanced')),
  cycle text not null check (cycle in ('monthly', 'annual')),
  amount_paise bigint not null check (amount_paise > 0),
  gst_paise bigint not null default 0 check (gst_paise >= 0),
  razorpay_subscription_id text not null unique,
  razorpay_plan_id text not null,
  -- created | authenticated | active | pending | halted | cancelled | completed | expired | paused
  status text not null default 'created',
  current_end timestamptz,
  charge_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists razorpay_subscriptions_org_idx on razorpay_subscriptions (org_id, created_at desc);
-- At most one live subscription per workspace, so a renewal can never be charged twice.
create unique index if not exists razorpay_subscriptions_one_live
  on razorpay_subscriptions (org_id) where status in ('created', 'authenticated', 'active', 'pending', 'halted', 'paused');

alter table razorpay_subscriptions enable row level security;
drop policy if exists "razorpay_subscriptions_select_members" on razorpay_subscriptions;
create policy "razorpay_subscriptions_select_members" on razorpay_subscriptions for select to authenticated using (is_org_member(org_id));
revoke insert, update, delete on razorpay_subscriptions from authenticated, anon;
grant select on razorpay_subscriptions to authenticated;
grant select, insert, update, delete on razorpay_subscriptions to service_role;

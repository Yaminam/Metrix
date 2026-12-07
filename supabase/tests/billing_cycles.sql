-- Assertions for migration 0062 (billing cycles). Run against a LOCAL database only:
--   psql vos_fresh -v ON_ERROR_STOP=1 -f supabase/tests/billing_cycles.sql
-- Everything runs in one transaction that is rolled back at the end, so nothing is kept.
-- Dates are built relative to today, so the suite passes on any day. The auth shim
-- (auth.uid() reading request.jwt.claim.sub) and the roles from the earlier test databases are assumed.
\set ON_ERROR_STOP on
begin;

create function pg_temp.ok(c boolean, name text) returns void language plpgsql as $$
begin
  if c is not true then raise exception 'FAIL: %', name; end if;
  raise notice 'PASS: %', name;
end $$;

create function pg_temp.mkorg(p_id uuid, p_plan text default 'trial') returns uuid language plpgsql as $$
begin
  -- 0063 makes new trial workspaces start with their credits blocked; these tests exercise the allowance itself.
  insert into orgs (id, name, slug, plan, trial_credits_blocked) values (p_id, 'test ' || p_id, 'test-' || p_id, p_plan, false);
  return p_id;
end $$;

create function pg_temp.mkrun(p_org uuid) returns uuid language plpgsql as $$
declare v_proj uuid; v_run uuid;
begin
  select id into v_proj from projects where org_id = p_org limit 1;
  if v_proj is null then insert into projects (org_id, brand_name) values (p_org, 'Test brand') returning id into v_proj; end if;
  insert into runs (project_id, org_id, kind) values (v_proj, p_org, 'standard') returning id into v_run;
  return v_run;
end $$;

-- ── 1. Cycle arithmetic ────────────────────────────────────────────────────
do $$
begin
  perform pg_temp.ok(billing_cycle_start('2026-01-31', 0) = '2026-01-31', 'clamp: cycle 0 is the anchor');
  perform pg_temp.ok(billing_cycle_start('2026-01-31', 1) = '2026-02-28', 'clamp: 31 Jan -> 28 Feb');
  perform pg_temp.ok(billing_cycle_start('2026-01-31', 2) = '2026-03-31', 'clamp: no drift, back to 31 Mar');
  perform pg_temp.ok(billing_cycle_start('2026-01-31', 3) = '2026-04-30', 'clamp: 30 Apr');
  perform pg_temp.ok(billing_cycle_start('2028-01-31', 1) = '2028-02-29', 'clamp: leap year 29 Feb');
  perform pg_temp.ok(billing_cycle_index('2026-01-31', 12, '2026-02-27') = 0, 'index: day before the 28 Feb cycle is still cycle 0');
  perform pg_temp.ok(billing_cycle_index('2026-01-31', 12, '2026-02-28') = 1, 'index: 28 Feb starts cycle 1');
  perform pg_temp.ok(billing_cycle_index('2026-01-31', 12, '2026-03-30') = 1, 'index: 30 Mar is still cycle 1 (31 Mar starts cycle 2)');
  perform pg_temp.ok(billing_cycle_index('2026-01-31', 12, '2026-03-31') = 2, 'index: 31 Mar starts cycle 2');
  perform pg_temp.ok(billing_cycle_index('2026-01-31', 12, '2027-01-31') = 11, 'index: the last day of an annual term is cycle 11, not a 13th');
  perform pg_temp.ok(billing_cycle_index('2026-01-31', 1, '2026-02-28') = 0, 'index: the last day of a monthly term is its only cycle');
  perform pg_temp.ok((select count(distinct billing_cycle_start('2026-01-31', n)) from generate_series(0, 11) n) = 12, 'annual: exactly 12 distinct cycles');
  perform pg_temp.ok((select bool_and(b > a) from (select billing_cycle_start('2026-01-31', n) a, billing_cycle_start('2026-01-31', n + 1) b from generate_series(0, 10) n) s), 'annual: cycles strictly increase');
end $$;

-- ── 2. First payment: one term, one grant, idempotent ───────────────────────
do $$
declare
  a uuid := pg_temp.mkorg('30000000-0000-0000-0000-00000000000a');
  r jsonb; today date := (now() at time zone 'utc')::date; g int;
begin
  r := subscription_apply_term(a, 'starter', 'monthly', 1, 'razorpay', 'order_T2');
  perform pg_temp.ok(r ->> 'result' = 'applied', 'first payment applies');
  perform pg_temp.ok((select count(*) from subscription_terms where org_id = a) = 1, 'one term recorded');
  perform pg_temp.ok((select term_start from subscription_terms where org_id = a) = today, 'term starts today');
  perform pg_temp.ok((select term_end from subscription_terms where org_id = a) = (today + interval '1 month')::date, 'term ends one month later');
  perform pg_temp.ok((select plan = 'starter' and paid_through = (today + interval '1 month')::date and subscription_source = 'razorpay' from orgs where id = a), 'org columns follow the term');
  select count(*) into g from credit_ledger where org_id = a and kind = 'grant';
  perform pg_temp.ok(g = 1 and credits_balance(a) = 490, 'exactly one 490 grant is issued with the payment');
  perform credits_ensure_grant(a); perform credits_ensure_grant(a); perform credits_ensure_grant(a);
  perform pg_temp.ok((select count(*) from credit_ledger where org_id = a and kind = 'grant') = 1 and credits_balance(a) = 490, 'ensure_grant is idempotent');
  perform pg_temp.ok(credit_period_start(a) = today, 'cycle starts on the payment date, not the 1st of the month');
end $$;

-- ── 3. Early renewal stays contiguous and grants nothing early ──────────────
do $$
declare a uuid := '30000000-0000-0000-0000-00000000000a'; r jsonb; t1_end date; t2 subscription_terms;
begin
  select term_end into t1_end from subscription_terms where org_id = a;
  r := subscription_apply_term(a, 'starter', 'monthly', 1, 'razorpay', 'order_T3');
  perform pg_temp.ok(r ->> 'result' = 'applied', 'early renewal applies');
  select * into t2 from subscription_terms where org_id = a and ref = 'order_T3';
  perform pg_temp.ok(t2.term_start = t1_end, 'early renewal starts the day the old term ends (contiguous)');
  perform pg_temp.ok((select paid_through from orgs where id = a) = t2.term_end, 'paid_through moves to the new end');
  perform pg_temp.ok((select count(*) from credit_ledger where org_id = a and kind = 'grant') = 1, 'no second grant is issued before the renewal cycle begins');
end $$;

-- ── 4. A different plan or cycle mid-term is refused; overlaps are rejected ─
do $$
declare a uuid := '30000000-0000-0000-0000-00000000000a'; r jsonb; n int; today date := (now() at time zone 'utc')::date;
begin
  select count(*) into n from subscription_terms where org_id = a;
  r := subscription_apply_term(a, 'pro', 'monthly', 1, 'razorpay', 'order_T4');
  perform pg_temp.ok(r ->> 'result' = 'mid_term_change', 'plan change mid-term is refused');
  perform pg_temp.ok((select count(*) from subscription_terms where org_id = a) = n, 'refused change writes nothing');
  r := subscription_apply_term(a, 'starter', 'annual', 12, 'razorpay', 'order_T4b');
  perform pg_temp.ok(r ->> 'result' = 'mid_term_change', 'cycle change mid-term is refused');
  r := subscription_apply_term(a, 'starter', 'monthly', 1, 'manual', 'x', today, false);
  perform pg_temp.ok(r ->> 'result' = 'term_overlap', 'an overlapping placement is rejected');
  begin
    insert into subscription_terms (org_id, plan, cycle, months, term_start, term_end, source) values (a, 'starter', 'monthly', 1, today, (today + interval '1 month')::date, 'manual');
    perform pg_temp.ok(false, 'direct overlapping insert must fail');
  exception when exclusion_violation then
    perform pg_temp.ok(true, 'a direct overlapping insert raises exclusion_violation');
  end;
end $$;

-- ── 5. Lapse and grace: no new grant, unused credits stay usable; late renewal restarts ─
do $$
declare
  b uuid := pg_temp.mkorg('30000000-0000-0000-0000-00000000000b', 'starter');
  today date := (now() at time zone 'utc')::date; ts date := (today - 40); te date := (today - 10);
  run uuid; ok boolean; r jsonb;
begin
  insert into subscription_terms (org_id, plan, cycle, months, term_start, term_end, source) values (b, 'starter', 'monthly', 1, ts, te, 'manual');
  update orgs set paid_plan = 'starter', billing_cycle = 'monthly', subscription_source = 'manual', subscription_started_on = ts, paid_through = te where id = b;
  perform credits_ensure_grant(b);
  perform pg_temp.ok((select count(*) from credit_ledger where org_id = b and kind = 'grant') = 0, 'lapsed org: ensure_grant issues nothing');
  perform pg_temp.ok(credit_period_start(b) = ts, 'lapsed org: period stays on the last cycle of the last term');
  -- Unused credits from that last cycle remain spendable during grace.
  insert into credit_ledger (org_id, period_start, kind, credits, note) values (b, ts, 'grant', 490, 'plan allowance');
  run := pg_temp.mkrun(b);
  ok := credits_reserve(b, run, 100);
  perform pg_temp.ok(ok, 'grace: unused credits can still be reserved');
  perform pg_temp.ok((select count(*) from credit_ledger where org_id = b and kind = 'grant') = 1, 'grace: reserving created no new grant');
  perform credits_settle(b, run, 100);
  perform pg_temp.ok(credits_balance(b) = 390, 'grace: usage is charged to the last cycle');
  -- Late renewal restarts the clock from today and grants a fresh cycle.
  r := subscription_apply_term(b, 'starter', 'monthly', 1, 'razorpay', 'order_T5');
  perform pg_temp.ok(r ->> 'result' = 'applied', 'late renewal applies');
  perform pg_temp.ok((select term_start from subscription_terms where org_id = b and ref = 'order_T5') = today, 'late renewal restarts at the payment date');
  perform pg_temp.ok((select count(*) from credit_ledger where org_id = b and kind = 'grant') = 2, 'late renewal grants a fresh cycle');
  perform pg_temp.ok(credit_period_start(b) = today and credits_balance(b) = 490, 'new cycle balance is the full allowance');
end $$;

-- ── 6. Annual: grants are lazy, one per month, never back-filled ────────────
do $$
declare
  c uuid := pg_temp.mkorg('30000000-0000-0000-0000-00000000000c', 'pro');
  today date := (now() at time zone 'utc')::date; ts date := (today - 65);
  expected date;
begin
  insert into subscription_terms (org_id, plan, cycle, months, term_start, term_end, source) values (c, 'pro', 'annual', 12, ts, (ts + interval '12 months')::date, 'manual');
  update orgs set paid_plan = 'pro', billing_cycle = 'annual', subscription_source = 'manual', subscription_started_on = ts, paid_through = (ts + interval '12 months')::date where id = c;
  perform credits_ensure_grant(c);
  expected := billing_cycle_start(ts, billing_cycle_index(ts, 12, today));
  perform pg_temp.ok((select count(*) from credit_ledger where org_id = c and kind = 'grant') = 1, 'annual: one grant for the current month only');
  perform pg_temp.ok((select period_start from credit_ledger where org_id = c and kind = 'grant') = expected and expected <= today, 'annual: the grant is for the current monthly cycle');
  perform pg_temp.ok(billing_cycle_start(ts, billing_cycle_index(ts, 12, today) + 1) > today, 'annual: the next cycle is in the future');
  perform pg_temp.ok(credits_balance(c) = 1290, 'annual: allowance is the monthly amount, not a year of credits');
end $$;

-- ── 7. Add-ons: oldest expiry first, allowance first, expired never spent ───
do $$
declare
  d uuid := pg_temp.mkorg('30000000-0000-0000-0000-00000000000d');
  a1 uuid; a2 uuid; a3 uuid; r1 uuid; r2 uuid; ok boolean;
begin
  perform subscription_apply_term(d, 'starter', 'monthly', 1, 'manual', 'T7');
  perform pg_temp.ok(credits_balance(d) = 490, 'add-on test: allowance in place');
  insert into credit_ledger (org_id, period_start, kind, credits, expires_at, note) values (d, credit_period_start(d), 'addon', 100, now() + interval '30 days', 'a1') returning id into a1;
  insert into credit_ledger (org_id, period_start, kind, credits, expires_at, note) values (d, credit_period_start(d), 'addon', 100, now() + interval '200 days', 'a2') returning id into a2;
  insert into credit_ledger (org_id, period_start, kind, credits, expires_at, note) values (d, credit_period_start(d), 'addon', 50, now() - interval '1 day', 'a3 expired') returning id into a3;
  perform pg_temp.ok(credits_balance(d) = 690, 'expired add-on credits are not counted');
  r1 := pg_temp.mkrun(d);
  ok := credits_reserve(d, r1, 550);
  perform pg_temp.ok(ok, 'reserve spanning allowance and add-on succeeds');
  perform pg_temp.ok((select -sum(credits) from credit_ledger where run_id = r1 and kind = 'reserve') = 490, 'allowance is held first (490)');
  perform pg_temp.ok((select -sum(credits) from credit_ledger where run_id = r1 and kind = 'addon_hold' and addon_id = a1) = 60, 'the remaining 60 comes from the soonest-expiring add-on');
  perform pg_temp.ok(not exists (select 1 from credit_ledger where run_id = r1 and addon_id in (a2, a3)), 'later and expired add-ons are untouched');
  perform pg_temp.ok(credits_balance(d) = 140, 'balance reflects the hold');
  perform credits_settle(d, r1, 520);
  perform pg_temp.ok(credits_balance(d) = 170, 'settle: 490 from allowance + 30 from add-on, the rest is returned');
  perform pg_temp.ok((select credits + coalesce((select sum(u.credits) from credit_ledger u where u.addon_id = a1), 0) from credit_ledger where id = a1) = 70, 'first add-on has 70 left');
  perform credits_settle(d, r1, 520);
  perform pg_temp.ok(credits_balance(d) = 170, 'settling twice changes nothing');
  perform pg_temp.ok((select credits + coalesce((select sum(u.credits) from credit_ledger u where u.addon_id = a3), 0) from credit_ledger where id = a3) = 50, 'expired add-on was never spent');
  update runs set status = 'done' where id = r1;
  r2 := pg_temp.mkrun(d);
  perform pg_temp.ok(not credits_reserve(d, r2, 171), 'a reserve above the spendable balance is refused');
  perform pg_temp.ok(not exists (select 1 from credit_ledger where run_id = r2), 'a refused reserve holds nothing');
  perform pg_temp.ok((select next_addon_expiry from credits_breakdown(d)) = (select expires_at from credit_ledger where id = a1), 'breakdown reports the next add-on expiry');
  perform pg_temp.ok((select addon_remaining from credits_breakdown(d)) = 170 and (select allowance_remaining from credits_breakdown(d)) = 0, 'breakdown splits allowance and add-on');
end $$;

-- ── 8. A hold made before a cycle boundary settles in the cycle it was made in ─
do $$
declare
  e uuid := pg_temp.mkorg('30000000-0000-0000-0000-00000000000e', 'pro');
  today date := (now() at time zone 'utc')::date; ts date := (today - 10);
  p0 date; run uuid; ok boolean;
begin
  insert into subscription_terms (org_id, plan, cycle, months, term_start, term_end, source) values (e, 'pro', 'annual', 12, ts, (ts + interval '12 months')::date, 'manual');
  update orgs set paid_plan = 'pro', billing_cycle = 'annual', subscription_source = 'manual', subscription_started_on = ts, paid_through = (ts + interval '12 months')::date where id = e;
  perform credits_ensure_grant(e);
  p0 := credit_period_start(e);
  run := pg_temp.mkrun(e);
  ok := credits_reserve(e, run, 100);
  perform pg_temp.ok(ok and (select period_start from credit_ledger where run_id = run and kind = 'reserve') = p0, 'the hold records its cycle');
  -- Move the term back so that a later cycle is now current (a boundary was crossed while the run was in flight).
  update subscription_terms set term_start = ts - 40, term_end = (ts - 40 + interval '12 months')::date where org_id = e;
  perform pg_temp.ok(credit_period_start(e) <> p0, 'the current cycle has moved on');
  perform credits_settle(e, run, 60);
  perform pg_temp.ok((select count(*) from credit_ledger where run_id = run and period_start = p0 and kind in ('release', 'debit')) = 2, 'release and debit land in the ORIGINAL cycle');
  perform pg_temp.ok(not exists (select 1 from credit_ledger where run_id = run and period_start <> p0), 'nothing from this run touches the new cycle');
  perform pg_temp.ok(credits_allowance_sum(e, p0) = 1290 - 60, 'the original cycle shows the real usage');
end $$;

-- ── 9. Razorpay apply, refunds, disputes and reversal ───────────────────────
do $$
declare
  f uuid := pg_temp.mkorg('30000000-0000-0000-0000-00000000000f');
  g uuid := pg_temp.mkorg('30000000-0000-0000-0000-000000000010');
  h uuid := pg_temp.mkorg('30000000-0000-0000-0000-000000000011');
  i uuid := pg_temp.mkorg('30000000-0000-0000-0000-000000000012');
  r jsonb; per date; rev int;
begin
  -- F: plan order applied through the real function
  insert into razorpay_orders (org_id, kind, plan, cycle, amount_paise, gst_paise, razorpay_order_id) values (f, 'plan', 'starter', 'monthly', 471882, 71982, 'order_F');
  perform pg_temp.ok(razorpay_apply_order('order_F', 'pay_F', 1)->>'result' = 'amount_mismatch', 'apply: wrong amount is refused');
  r := razorpay_apply_order('order_F', 'pay_F', 471882);
  perform pg_temp.ok(r ->> 'result' = 'applied', 'apply: plan order applies');
  perform pg_temp.ok(razorpay_apply_order('order_F', 'pay_F', 471882)->>'result' = 'already_applied', 'apply: second call is a no-op');
  perform pg_temp.ok((select count(*) from subscription_payments where org_id = f) = 1 and (select count(*) from credit_ledger where org_id = f and kind = 'grant') = 1, 'apply: one payment row, one grant');
  perform pg_temp.ok((select ref from subscription_terms where org_id = f) = 'order_F', 'apply: the term carries the order reference');
  -- some usage, then a full refund
  per := credit_period_start(f);
  insert into credit_ledger (org_id, period_start, kind, credits, note) values (f, per, 'debit', -100, 'run usage');
  perform pg_temp.ok(razorpay_mark_order('order_F', 'refunded', 'pay_F') = 'refunded', 'refund: order marked refunded');
  perform pg_temp.ok((select credits from credit_ledger where org_id = f and kind = 'reversal') = -390, 'refund: only the UNUSED 390 credits are reversed');
  perform pg_temp.ok(credits_allowance_sum(f, per) = 0, 'refund: the balance never goes negative from a refund alone');
  perform pg_temp.ok((select voided_at is not null from subscription_terms where org_id = f), 'refund: the term is voided so no further grants are issued');
  perform pg_temp.ok((select billing_review from orgs where id = f), 'refund: the org is flagged for staff');
  perform credits_ensure_grant(f);
  perform pg_temp.ok((select count(*) from credit_ledger where org_id = f and kind = 'grant') = 1, 'refund: a voided term never grants again (and no calendar fallback)');
  perform credits_reverse_for_order('order_F', 'refund'); perform credits_reverse_for_order('order_F', 'refund');
  select count(*) into rev from credit_ledger where org_id = f and kind = 'reversal';
  perform pg_temp.ok(rev = 1, 'reversal is idempotent per order and reason');

  -- G: everything already spent: nothing to reverse, org flagged, no negative balance
  insert into razorpay_orders (org_id, kind, plan, cycle, amount_paise, razorpay_order_id) values (g, 'plan', 'starter', 'monthly', 100, 'order_G');
  perform razorpay_apply_order('order_G', 'pay_G', 100);
  insert into credit_ledger (org_id, period_start, kind, credits, note) values (g, credit_period_start(g), 'debit', -490, 'run usage');
  perform razorpay_mark_order('order_G', 'refunded');
  perform pg_temp.ok(not exists (select 1 from credit_ledger where org_id = g and kind = 'reversal') and credits_balance(g) = 0, 'fully spent: nothing is reversed and the balance stays at zero');
  perform pg_temp.ok((select billing_review and billing_review_reason like '%already used%' from orgs where id = g), 'fully spent: flagged with the reason');

  -- H: add-on order, partly spent, then refunded
  perform subscription_apply_term(h, 'starter', 'monthly', 1, 'manual', 'H');
  insert into razorpay_orders (org_id, kind, addon_key, amount_paise, razorpay_order_id, notes) values (h, 'addon', 'credits_500', 100, 'order_H', '{"credits": 500}');
  r := razorpay_apply_order('order_H', 'pay_H', 100);
  perform pg_temp.ok(r ->> 'result' = 'applied', 'add-on order applies');
  perform pg_temp.ok((select expires_at between now() + interval '364 days' and now() + interval '366 days' from credit_ledger where org_id = h and kind = 'addon'), 'add-on expires after 12 months');
  perform pg_temp.ok(razorpay_apply_order('order_H', 'pay_H', 100)->>'result' = 'already_applied' and (select count(*) from credit_ledger where org_id = h and kind = 'addon') = 1, 'add-on is credited once');
  insert into credit_ledger (org_id, period_start, kind, credits, addon_id, note) select h, period_start, 'addon_debit', -40, id, 'use' from credit_ledger where org_id = h and kind = 'addon';
  perform razorpay_mark_order('order_H', 'refunded');
  perform pg_temp.ok((select credits from credit_ledger where org_id = h and kind = 'addon_reversal') = -460 and credits_addon_remaining(h) = 0, 'add-on refund reverses the unused 460');
  perform pg_temp.ok((select billing_review from orgs where id = h), 'add-on refund with usage is flagged');

  -- I: disputes
  insert into razorpay_orders (org_id, kind, plan, cycle, amount_paise, razorpay_order_id) values (i, 'plan', 'starter', 'monthly', 100, 'order_I');
  perform razorpay_apply_order('order_I', 'pay_I', 100);
  perform pg_temp.ok(razorpay_dispute('pay_I', 'created') = 'flagged', 'dispute opened: reported as flagged');
  perform pg_temp.ok((select billing_review from orgs where id = i) and credits_balance(i) = 490, 'dispute opened: org flagged, credits untouched');
  perform pg_temp.ok(razorpay_dispute('pay_I', 'lost') = 'reversed', 'dispute lost: reported as reversed');
  perform pg_temp.ok(credits_balance(i) = 0, 'dispute lost: unused credits reversed');
  perform pg_temp.ok((select status from razorpay_orders where razorpay_order_id = 'order_I') = 'refunded', 'dispute lost: order marked refunded');
  perform pg_temp.ok(razorpay_dispute('pay_none', 'lost') = 'not_found', 'dispute for an unknown payment is ignored');
end $$;

-- ── 10. Audit finds drift ───────────────────────────────────────────────────
do $$
declare a uuid := '30000000-0000-0000-0000-00000000000a'; today date := (now() at time zone 'utc')::date;
begin
  perform pg_temp.ok((select count(*) from credits_audit(a)) = 0, 'audit: a healthy org has no findings');
  update credit_ledger set credits = 9999 where org_id = a and kind = 'grant';
  perform pg_temp.ok(exists (select 1 from credits_audit(a) where problem = 'over_grant'), 'audit: more allowance than the term paid for is reported');
  update credit_ledger set credits = 490 where org_id = a and kind = 'grant';
  insert into credit_ledger (org_id, period_start, kind, credits, note) values (a, today + 3, 'grant', 490, 'rogue');
  perform pg_temp.ok(exists (select 1 from credits_audit(a) where problem = 'grant_off_cycle'), 'audit: a second grant inside one cycle is reported');
  delete from credit_ledger where org_id = a and note = 'rogue';
  perform pg_temp.ok((select count(*) from credits_audit(a)) = 0, 'audit: clean again once fixed');
end $$;

-- ── 10b. F5: refund, then buy the same plan again ───────────────────────────
do $$
declare
  a uuid := pg_temp.mkorg('30000000-0000-0000-0000-0000000000f1');
  m uuid := pg_temp.mkorg('30000000-0000-0000-0000-0000000000f2');
  today date := (now() at time zone 'utc')::date; r jsonb;
begin
  -- annual Starter, refunded in full, then bought again
  insert into razorpay_orders (org_id, kind, plan, cycle, amount_paise, razorpay_order_id) values (a, 'plan', 'starter', 'annual', 100, 'order_F5a');
  perform razorpay_apply_order('order_F5a', 'pay_F5a', 100);
  perform pg_temp.ok(credits_balance(a) = 490, 'F5: the first annual purchase grants 490');
  perform razorpay_mark_order('order_F5a', 'refunded');
  perform pg_temp.ok(credits_balance(a) = 0 and (select voided_at is not null from subscription_terms where ref = 'order_F5a'), 'F5: the refund voids the term and removes the unused credits');
  perform pg_temp.ok((select paid_through from orgs where id = a) = (today + interval '12 months')::date, 'F5: the refund leaves the stale paid_through in place (staff decide the plan)');
  insert into razorpay_orders (org_id, kind, plan, cycle, amount_paise, razorpay_order_id) values (a, 'plan', 'starter', 'annual', 100, 'order_F5b');
  r := razorpay_apply_order('order_F5b', 'pay_F5b', 100);
  perform pg_temp.ok(r ->> 'result' = 'applied', 'F5: the repurchase applies');
  perform pg_temp.ok((select term_start from subscription_terms where ref = 'order_F5b') = today, 'F5: the repurchase starts TODAY, not a year later');
  perform pg_temp.ok(credits_balance(a) = 490, 'F5: the repurchase grants credits straight away');
  perform pg_temp.ok((select paid_through from orgs where id = a) = (today + interval '12 months')::date, 'F5: paid_through equals the new live term end');
  perform pg_temp.ok((select count(*) from credits_audit(a)) = 0, 'F5: the audit is clean after refund and repurchase');

  -- monthly Starter, refunded, bought again with a different plan (Pro) also starts today
  insert into razorpay_orders (org_id, kind, plan, cycle, amount_paise, razorpay_order_id) values (m, 'plan', 'starter', 'monthly', 100, 'order_F5c');
  perform razorpay_apply_order('order_F5c', 'pay_F5c', 100);
  perform razorpay_mark_order('order_F5c', 'refunded');
  insert into razorpay_orders (org_id, kind, plan, cycle, amount_paise, razorpay_order_id) values (m, 'plan', 'pro', 'monthly', 100, 'order_F5d');
  r := razorpay_apply_order('order_F5d', 'pay_F5d', 100);
  perform pg_temp.ok(r ->> 'result' = 'applied' and (select term_start from subscription_terms where ref = 'order_F5d') = today and credits_balance(m) = 1290,
    'F5: a different plan after a refund starts today with that plan''s allowance');
  -- renewal of a LIVE term is still contiguous (nothing regressed)
  insert into razorpay_orders (org_id, kind, plan, cycle, amount_paise, razorpay_order_id) values (m, 'plan', 'pro', 'monthly', 100, 'order_F5e');
  perform razorpay_apply_order('order_F5e', 'pay_F5e', 100);
  perform pg_temp.ok((select term_start from subscription_terms where ref = 'order_F5e') = (select term_end from subscription_terms where ref = 'order_F5d'), 'F5: renewing a live term is still contiguous');
end $$;

-- ── 10c. F13: a hold made before a cycle boundary settles after it ─────────
do $$
declare
  b uuid := pg_temp.mkorg('30000000-0000-0000-0000-0000000000f3');
  today date := (now() at time zone 'utc')::date;
  run uuid; cyc_a date; cyc_b date; a_bal numeric; b_bal numeric;
begin
  -- an annual term whose second cycle starts tomorrow
  perform subscription_apply_term(b, 'starter', 'annual', 12, 'manual', 'F13b', (today - interval '1 month' + interval '1 day')::date);
  cyc_a := credit_period_start(b);
  perform pg_temp.ok(cyc_a = (today - interval '1 month' + interval '1 day')::date and credits_balance(b) = 490, 'F13: cycle A is running with 490');
  -- spend most of cycle A, leaving 30
  insert into credit_ledger (org_id, period_start, kind, credits, note) values (b, cyc_a, 'debit', -460, 'earlier usage');
  run := pg_temp.mkrun(b);
  perform pg_temp.ok(credits_reserve(b, run, 25), 'F13: a 25 credit hold is taken from cycle A');
  -- time passes: shift the term back two days so cycle B began yesterday
  update subscription_terms set term_start = term_start - 2, term_end = term_end - 2 where org_id = b;
  cyc_b := credit_period_start(b);
  perform pg_temp.ok(cyc_b > cyc_a, 'F13: a newer cycle B is now running');
  -- the run used 40 (an overrun of the 25 held): A has 30 left after the release
  perform credits_settle(b, run, 40);
  a_bal := credits_allowance_sum(b, cyc_a);
  b_bal := credits_allowance_sum(b, cyc_b);
  perform pg_temp.ok(a_bal = 0, 'F13: cycle A is drawn down to exactly zero, never below');
  perform pg_temp.ok(b_bal = 490 - 10, 'F13: the 10 credits A could not cover come from cycle B');
  perform credits_settle(b, run, 40);
  perform pg_temp.ok(credits_allowance_sum(b, cyc_a) = 0 and credits_allowance_sum(b, cyc_b) = 480, 'F13: settling twice changes nothing');
  -- (The term was shifted to simulate time passing, so cycle A's grant no longer sits on a cycle start and the audit would flag it: check the property that matters instead.)
  perform pg_temp.ok(not exists (select 1 from (select period_start, sum(credits) s from credit_ledger where org_id = b and kind in ('grant', 'topup', 'reserve', 'release', 'debit', 'refund', 'reversal') group by period_start) x where s < 0), 'F13: no cycle''s allowance is ever negative');
end $$;

-- ── 10d. F13: annual reversal touches only the current cycle's grant ───────
do $$
declare
  c uuid := pg_temp.mkorg('30000000-0000-0000-0000-0000000000f4');
  today date := (now() at time zone 'utc')::date;
  t_start date := (today - interval '95 days')::date;
  cur date; n_rev int; r jsonb;
begin
  perform subscription_apply_term(c, 'starter', 'annual', 12, 'razorpay', 'order_F13c', t_start);
  -- earlier cycles were granted in their time: 0, 1, 2 (their leftovers have expired)
  insert into credit_ledger (org_id, period_start, kind, credits, note)
    select c, billing_cycle_start(t_start, n), 'grant', 490, 'plan allowance' from generate_series(0, 2) n
    on conflict do nothing;
  insert into razorpay_orders (org_id, kind, plan, cycle, amount_paise, razorpay_order_id, status, razorpay_payment_id, paid_at)
    values (c, 'plan', 'starter', 'annual', 100, 'order_F13c', 'paid', 'pay_F13c', now());
  cur := credit_period_start(c);
  perform credits_ensure_grant(c);
  perform pg_temp.ok((select count(*) from credit_ledger where org_id = c and kind = 'grant') = 4 and cur = billing_cycle_start(t_start, 3), 'F13: four grants exist, the current one is cycle 3');
  perform razorpay_mark_order('order_F13c', 'refunded');
  select count(*) into n_rev from credit_ledger where org_id = c and kind = 'reversal';
  perform pg_temp.ok(n_rev = 1 and (select period_start = cur and credits = -490 from credit_ledger where org_id = c and kind = 'reversal'), 'F13: only the current cycle''s grant is reversed');
  perform pg_temp.ok((select count(*) from credit_ledger where org_id = c and kind = 'grant' and period_start < cur) = 3 and credits_balance(c) = 0, 'F13: the earlier grants are untouched and the balance is zero');
  r := credits_reverse_for_order('order_F13c', 'refund');
  perform pg_temp.ok((select count(*) from credit_ledger where org_id = c and kind = 'reversal') = 1, 'F13: reversing twice does nothing more');
end $$;

-- ── 10e. F13: a run still holding credits when the refund arrives ──────────
do $$
declare
  d uuid := pg_temp.mkorg('30000000-0000-0000-0000-0000000000f5');
  run uuid; r jsonb;
begin
  insert into razorpay_orders (org_id, kind, plan, cycle, amount_paise, razorpay_order_id) values (d, 'plan', 'starter', 'monthly', 100, 'order_F13d');
  perform razorpay_apply_order('order_F13d', 'pay_F13d', 100);
  run := pg_temp.mkrun(d);
  perform pg_temp.ok(credits_reserve(d, run, 100), 'F13: a run holds 100 credits');
  perform razorpay_mark_order('order_F13d', 'refunded');
  perform pg_temp.ok(credits_balance(d) = 0, 'F13: with a hold in flight the reversal is capped at what is settled: balance is zero, not negative');
  perform pg_temp.ok((select billing_review and billing_review_reason like '%run was in progress%' from orgs where id = d), 'F13: the org is flagged to be re-checked after the run');
  perform credits_settle(d, run, 60);
  perform pg_temp.ok(credits_balance(d) >= 0, 'F13: after the run settles the balance is still not negative');
end $$;

-- ── 11. Access: members read terms, nobody writes from the browser ──────────
insert into org_members (org_id, user_id, role) values ('30000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'member') on conflict do nothing;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
select count(*) as member_terms from subscription_terms where org_id = '30000000-0000-0000-0000-00000000000a' \gset
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', true);
select count(*) as stranger_terms from subscription_terms where org_id = '30000000-0000-0000-0000-00000000000a' \gset
select has_function_privilege('authenticated', 'subscription_apply_term(uuid, text, text, int, text, text, date, boolean)', 'execute') as can_apply,
       has_function_privilege('authenticated', 'credits_reverse_for_order(text, text)', 'execute') as can_reverse,
       has_function_privilege('authenticated', 'credits_audit(uuid)', 'execute') as can_audit,
       has_function_privilege('authenticated', 'credits_breakdown(uuid)', 'execute') as can_breakdown,
       has_table_privilege('authenticated', 'subscription_terms', 'insert') as can_insert,
       has_table_privilege('authenticated', 'subscription_terms', 'update') as can_update \gset
reset role;

select pg_temp.ok(:member_terms = 2, 'RLS: a member reads their own org''s terms');
select pg_temp.ok(:stranger_terms = 0, 'RLS: another org''s member sees none');
select pg_temp.ok(not :'can_apply'::boolean and not :'can_reverse'::boolean and not :'can_audit'::boolean and not :'can_breakdown'::boolean, 'RLS: the billing functions are not callable by customers');
select pg_temp.ok(not :'can_insert'::boolean and not :'can_update'::boolean, 'RLS: customers cannot write terms');

rollback;
\echo 'ALL BILLING CYCLE ASSERTIONS PASSED'

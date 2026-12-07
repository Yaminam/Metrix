-- Assertions for migration 0076 (billing accounts). Run against a LOCAL database only:
--   psql vos_fresh -v ON_ERROR_STOP=1 -f supabase/tests/billing_accounts.sql
-- Everything runs in one transaction that is rolled back at the end, so nothing is kept.
-- The auth shim (auth.uid() reading request.jwt.claim.sub) and the roles from the earlier test databases are assumed.
\set ON_ERROR_STOP on
begin;

create function pg_temp.ok(c boolean, name text) returns void language plpgsql as $$
begin
  if c is not true then raise exception 'FAIL: %', name; end if;
  raise notice 'PASS: %', name;
end $$;

create function pg_temp.acc(p_user uuid) returns uuid language sql as $$
  select id from billing_accounts where owner_id = p_user
$$;

create function pg_temp.mkrun(p_org uuid) returns uuid language plpgsql as $$
declare v_proj uuid; v_run uuid;
begin
  select id into v_proj from projects where org_id = p_org limit 1;
  if v_proj is null then insert into projects (org_id, brand_name) values (p_org, 'Run brand') returning id into v_proj; end if;
  insert into runs (project_id, org_id, kind) values (v_proj, p_org, 'standard') returning id into v_run;
  return v_run;
end $$;

insert into auth.users (id, email, email_confirmed_at) values
  ('70000000-0000-0000-0000-000000000001', 'one@example.com', now()),
  ('70000000-0000-0000-0000-000000000002', 'two@example.com', now()),
  ('70000000-0000-0000-0000-000000000003', 'three@example.com', now());

-- ── 1. A free account: created with its first workspace, one workspace only ─
set local role authenticated;
select set_config('request.jwt.claim.sub', '70000000-0000-0000-0000-000000000001', true);
insert into orgs (id, name, slug) values ('71000000-0000-0000-0000-000000000001', 'One A', 'one-a');
do $$
begin
  insert into orgs (id, name, slug) values ('71000000-0000-0000-0000-000000000002', 'One B', 'one-b');
  raise exception 'FAIL: a free account created a second workspace';
exception when check_violation then
  raise notice 'PASS: a free account cannot create a second workspace';
end $$;
reset role;
select set_config('request.jwt.claim.sub', '', true);

do $$
declare u uuid := '70000000-0000-0000-0000-000000000001'; a uuid := pg_temp.acc('70000000-0000-0000-0000-000000000001');
begin
  perform pg_temp.ok(a is not null, 'the first workspace creates the person''s billing account');
  perform pg_temp.ok((select billing_account_id from orgs where id = '71000000-0000-0000-0000-000000000001') = a, 'the workspace points at its creator''s account');
  perform pg_temp.ok((select plan = 'trial' and trial_ends_at > now() + interval '6 days' and trial_credits_blocked from billing_accounts where id = a),
    'a new account is on a 7-day trial with credits blocked until the trial guard allows them');
  perform pg_temp.ok(exists (select 1 from org_members where org_id = '71000000-0000-0000-0000-000000000001' and user_id = u and role = 'owner'), 'the creator owns the workspace');
  perform pg_temp.ok(credit_period_start(a) = (select created_at::date from billing_accounts where id = a), 'the trial period runs from the account''s creation');
end $$;

-- ── 2. Paying unlocks more workspaces, all on the same plan ────────────────
do $$
declare a uuid := pg_temp.acc('70000000-0000-0000-0000-000000000001'); r jsonb;
begin
  r := subscription_apply_term(a, 'pro', 'monthly', 1, 'manual', 'acct-pro');
  perform pg_temp.ok(r ->> 'result' = 'applied', 'a plan applies to the account itself (no workspace needed)');
  perform pg_temp.ok((select plan from billing_accounts where id = a) = 'pro', 'the account is on Pro');
  perform pg_temp.ok((select plan from orgs where id = '71000000-0000-0000-0000-000000000001') = 'pro', 'its workspace shows Pro');
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '70000000-0000-0000-0000-000000000001', true);
insert into orgs (id, name, slug) values ('71000000-0000-0000-0000-000000000002', 'One B', 'one-b');
insert into orgs (id, name, slug) values ('71000000-0000-0000-0000-000000000003', 'One C', 'one-c');
reset role;
select set_config('request.jwt.claim.sub', '', true);

do $$
declare a uuid := pg_temp.acc('70000000-0000-0000-0000-000000000001');
begin
  perform pg_temp.ok((select count(*) from orgs where billing_account_id = a) = 3, 'a paid account can create more workspaces');
  perform pg_temp.ok((select bool_and(plan = 'pro' and paid_plan = 'pro') from orgs where billing_account_id = a), 'every new workspace starts on the account''s plan');
end $$;

-- ── 3. One credit pool across every workspace ──────────────────────────────
do $$
declare
  a uuid := pg_temp.acc('70000000-0000-0000-0000-000000000001');
  w1 uuid := '71000000-0000-0000-0000-000000000001'; w2 uuid := '71000000-0000-0000-0000-000000000002';
  w3 uuid := '71000000-0000-0000-0000-000000000003'; run uuid;
begin
  perform credits_ensure_grant(w1); perform credits_ensure_grant(w2); perform credits_ensure_grant(w3);
  perform pg_temp.ok((select count(*) from credit_ledger where account_id = a and kind = 'grant') = 1, 'one grant per cycle for the whole account, not one per workspace');
  perform pg_temp.ok(credits_balance(w1) = 1290 and credits_balance(w2) = 1290 and credits_balance(a) = 1290, 'every workspace sees the same 1290');
  run := pg_temp.mkrun(w2);
  perform pg_temp.ok(credits_reserve(w2, run, 100), 'a run in workspace B holds from the pool');
  perform pg_temp.ok(credits_balance(w1) = 1190, 'the hold shows in workspace A too');
  perform credits_settle(w2, run, 70);
  perform pg_temp.ok(credits_balance(w3) = 1220, 'usage in B is spent from the shared pool');
  perform pg_temp.ok((select bool_and(org_id = w2) from credit_ledger where run_id = run), 'the ledger still records which workspace spent it');
  perform pg_temp.ok((select allowance_remaining from credits_breakdown(w1)) = 1220, 'the breakdown is the account''s');
  run := pg_temp.mkrun(w3);
  perform pg_temp.ok(not credits_reserve(w3, run, 1221), 'no workspace can spend more than the pool');
end $$;

-- ── 4. Brand and prompt limits count across the account ─────────────────────
do $$
declare
  w1 uuid := '71000000-0000-0000-0000-000000000001'; w3 uuid := '71000000-0000-0000-0000-000000000003';
begin
  -- Pro allows 2 brands in total; the runs above gave workspaces B and C one each.
  perform pg_temp.ok((select count(*) from projects where org_id = w1) = 0, 'workspace A has no brand yet');
  begin
    insert into projects (org_id, brand_name) values (w1, 'Brand in A');
    perform pg_temp.ok(false, 'a third brand across workspaces must be refused');
  exception when sqlstate 'P0001' then
    perform pg_temp.ok(sqlerrm like 'plan_limit_projects%', 'brand limit: 2 brands across all workspaces, not 2 each');
  end;
  update plan_limits set max_prompts = 3 where plan = 'pro';
  insert into prompts (project_id, text) select id, 'p1' from projects where org_id = w3;
  insert into prompts (project_id, text) select id, 'p2' from projects where org_id = w3;
  insert into prompts (project_id, text) select id, 'p3' from projects where org_id = '71000000-0000-0000-0000-000000000002';
  begin
    insert into prompts (project_id, text) select id, 'p4' from projects where org_id = '71000000-0000-0000-0000-000000000002';
    perform pg_temp.ok(false, 'a prompt over the account limit must be refused');
  exception when sqlstate 'P0001' then
    perform pg_temp.ok(sqlerrm like 'plan_limit_prompts%', 'prompt limit counts every workspace on the account');
  end;
  update plan_limits set max_prompts = 150 where plan = 'pro';
end $$;

-- ── 5. Deleting workspaces never touches the subscription ──────────────────
do $$
declare a uuid := pg_temp.acc('70000000-0000-0000-0000-000000000001'); n int;
begin
  select count(*) into n from credit_ledger where account_id = a;
  delete from orgs where id = '71000000-0000-0000-0000-000000000002';
  perform pg_temp.ok((select count(*) from credit_ledger where account_id = a) = n, 'deleting a workspace keeps every ledger row');
  perform pg_temp.ok((select count(*) from credit_ledger where account_id = a and org_id is null) > 0, 'its rows stay on the account without a workspace');
  perform pg_temp.ok(credits_balance(a) = 1220, 'the pool is unchanged');
  delete from orgs where billing_account_id = a;
  perform pg_temp.ok(not exists (select 1 from orgs where billing_account_id = a), 'the person now has 0 workspaces');
  perform pg_temp.ok((select plan = 'pro' and paid_through is not null from billing_accounts where id = a), 'with 0 workspaces the account keeps its plan');
  perform pg_temp.ok(credits_balance(a) = 1220 and (select count(*) from subscription_terms where account_id = a) = 1, '... and its credits and term');
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '70000000-0000-0000-0000-000000000001', true);
insert into orgs (id, name, slug) values ('71000000-0000-0000-0000-000000000004', 'One D', 'one-d');
reset role;
select set_config('request.jwt.claim.sub', '', true);
do $$
begin
  perform pg_temp.ok((select plan from orgs where id = '71000000-0000-0000-0000-000000000004') = 'pro'
    and credits_balance('71000000-0000-0000-0000-000000000004') = 1220, 'a workspace created later is on the plan, with the same pool');
end $$;

-- ── 6. Workspace writes land on the account (staff tools, crons) ───────────
do $$
declare a uuid := pg_temp.acc('70000000-0000-0000-0000-000000000001');
begin
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', '70000000-0000-0000-0000-000000000001', true);
  insert into orgs (id, name, slug) values ('71000000-0000-0000-0000-000000000005', 'One E', 'one-e');
  reset role;
  perform set_config('request.jwt.claim.sub', '', true);  -- back to the service role
  update orgs set billing_review = true, billing_review_reason = 'checked by staff' where id = '71000000-0000-0000-0000-000000000004';
  perform pg_temp.ok((select billing_review and billing_review_reason = 'checked by staff' from billing_accounts where id = a), 'a flag set on one workspace is set on the account');
  perform pg_temp.ok((select billing_review from orgs where id = '71000000-0000-0000-0000-000000000005'), '... and shows on its other workspaces');
  update orgs set plan = 'trial' where id = '71000000-0000-0000-0000-000000000005';
  perform pg_temp.ok((select plan from billing_accounts where id = a) = 'trial' and (select plan from orgs where id = '71000000-0000-0000-0000-000000000004') = 'trial',
    'a downgrade written to one workspace downgrades the account');
  update billing_accounts set plan = 'pro', billing_review = false, billing_review_reason = null where id = a;
  perform pg_temp.ok((select bool_and(plan = 'pro' and not billing_review) from orgs where billing_account_id = a), 'an account change reaches every workspace');
end $$;

-- ── 7. Staff-created workspaces are claimed by their owner ─────────────────
do $$
declare s1 uuid := '72000000-0000-0000-0000-000000000001'; s2 uuid := '72000000-0000-0000-0000-000000000002'; tmp uuid;
begin
  -- A new person: the workspace's own account becomes theirs.
  insert into orgs (id, name, slug, plan, trial_credits_blocked) values (s1, 'Staff made', 'staff-made', 'trial', false);
  tmp := (select billing_account_id from orgs where id = s1);
  perform pg_temp.ok((select owner_id is null and not trial_credits_blocked from billing_accounts where id = tmp), 'a service-created workspace gets an account seeded from the row');
  insert into org_members (org_id, user_id, role) values (s1, '70000000-0000-0000-0000-000000000003', 'owner');
  perform pg_temp.ok(pg_temp.acc('70000000-0000-0000-0000-000000000003') = tmp, 'its first owner claims that account');
  -- Someone who already has an account: the workspace moves onto it.
  insert into orgs (id, name, slug, plan) values (s2, 'Staff made 2', 'staff-made-2', 'trial');
  tmp := (select billing_account_id from orgs where id = s2);
  insert into org_members (org_id, user_id, role) values (s2, '70000000-0000-0000-0000-000000000001', 'owner');
  perform pg_temp.ok((select billing_account_id from orgs where id = s2) = pg_temp.acc('70000000-0000-0000-0000-000000000001'), 'an existing customer''s new workspace joins their account');
  perform pg_temp.ok((select plan from orgs where id = s2) = 'pro', '... and is on their plan');
  perform pg_temp.ok(not exists (select 1 from billing_accounts where id = tmp), 'the empty placeholder account is removed');
end $$;

-- ── 8. When the paying owner leaves, the next owner pays ───────────────────
do $$
declare w uuid := '71000000-0000-0000-0000-000000000004';
begin
  insert into org_members (org_id, user_id, role) values (w, '70000000-0000-0000-0000-000000000002', 'member');
  perform pg_temp.ok((select billing_account_id from orgs where id = w) = pg_temp.acc('70000000-0000-0000-0000-000000000001'), 'an invited member does not change who pays');
  update org_members set role = 'owner' where org_id = w and user_id = '70000000-0000-0000-0000-000000000002';
  delete from org_members where org_id = w and user_id = '70000000-0000-0000-0000-000000000001';
  perform pg_temp.ok((select billing_account_id from orgs where id = w) = pg_temp.acc('70000000-0000-0000-0000-000000000002'), 'the remaining owner''s account now pays for the workspace');
  perform pg_temp.ok((select plan from orgs where id = w) = 'trial', '... so it shows that account''s plan');
  perform pg_temp.ok((select plan from billing_accounts where id = pg_temp.acc('70000000-0000-0000-0000-000000000001')) = 'pro', 'the person who left keeps their own plan');
end $$;

-- ── 9. Orders placed on the account, with no workspace ─────────────────────
do $$
declare a uuid := pg_temp.acc('70000000-0000-0000-0000-000000000001'); before numeric; r jsonb;
begin
  before := credits_balance(a);
  insert into razorpay_orders (account_id, org_id, kind, addon_key, amount_paise, razorpay_order_id, notes)
    values (a, null, 'addon', 'credits_500', 100, 'order_ACC1', '{"credits": 500}');
  r := razorpay_apply_order('order_ACC1', 'pay_ACC1', 100);
  perform pg_temp.ok(r ->> 'result' = 'applied' and credits_balance(a) = before + 500, 'an add-on bought on the account adds to the pool');
  perform pg_temp.ok((select org_id is null from credit_ledger where ref = 'addon:order_ACC1'), 'it is not tied to any workspace');
  perform pg_temp.ok(razorpay_mark_order('order_ACC1', 'refunded') = 'refunded', 'the add-on is refunded');
  perform pg_temp.ok(credits_balance(a) = before, 'refunding it takes it back out');
  perform pg_temp.ok((select count(*) from credits_audit(a)) = 0, 'audit: the account is clean');
end $$;

-- ── 10. Two people never share a pool ──────────────────────────────────────
do $$
declare a1 uuid := pg_temp.acc('70000000-0000-0000-0000-000000000001'); a3 uuid := pg_temp.acc('70000000-0000-0000-0000-000000000003');
begin
  perform credits_ensure_grant('72000000-0000-0000-0000-000000000001');
  perform pg_temp.ok(credits_balance(a3) = 20, 'another person''s trial has its own 20 credits');
  perform pg_temp.ok(credits_balance(a1) = 1220, 'and the first account is untouched');
end $$;

-- ── 11. Access ──────────────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', '70000000-0000-0000-0000-000000000003', true);
do $$
begin
  perform pg_temp.ok((select count(*) from billing_accounts) = 1, 'RLS: a person sees only their own account');
  perform pg_temp.ok(not exists (select 1 from credit_ledger where account_id = pg_temp.acc('70000000-0000-0000-0000-000000000001')), 'RLS: nobody reads another account''s ledger');
end $$;
select set_config('request.jwt.claim.sub', '70000000-0000-0000-0000-000000000001', true);
do $$
begin
  perform pg_temp.ok(exists (select 1 from credit_ledger where org_id is null), 'RLS: the payer reads ledger rows of deleted workspaces');
  begin
    update orgs set billing_account_id = (select billing_account_id from orgs limit 1) where id = '72000000-0000-0000-0000-000000000002';
    perform pg_temp.ok(false, 'customers must not repoint a workspace''s account');
  exception when insufficient_privilege then
    perform pg_temp.ok(true, 'RLS: customers cannot move a workspace to another account');
  end;
end $$;
reset role;

rollback;
\echo 'ALL BILLING ACCOUNT ASSERTIONS PASSED'

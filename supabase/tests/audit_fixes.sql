-- Assertions for migration 0063 (second security review). LOCAL database only:
--   psql vos_fresh -v ON_ERROR_STOP=1 -f supabase/tests/audit_fixes.sql      (run from the repo root)
-- Everything runs in one transaction that is rolled back at the end.
-- Production Supabase gives the signed-in role broad default table grants, which the local
-- database does not have, so the suite first emulates them and then re-runs 0063 (which is
-- idempotent): the migration itself has to take the excess back, exactly as it does on the real project.
\set ON_ERROR_STOP on
begin;

create schema t;
grant usage on schema t to authenticated, anon;

create function t.ok(c boolean, name text) returns void language plpgsql as $$
begin
  if c is not true then raise exception 'FAIL: %', name; end if;
  raise notice 'PASS: %', name;
end $$;

-- Runs one statement as a signed-in user. Returns 'ok:<rows>' or the SQLSTATE
-- (42501 = permission denied or an RLS violation, 23514 = a check or trigger refusal).
create function t.as_user(u uuid, q text) returns text language plpgsql as $$
declare n bigint; r text;
begin
  perform set_config('request.jwt.claim.sub', u::text, true);
  execute 'set local role authenticated';
  begin
    execute q;
    get diagnostics n = row_count;
    r := 'ok:' || n;
  exception when others then
    r := sqlstate;
  end;
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true);
  return r;
end $$;

create function t.as_anon(q text) returns text language plpgsql as $$
declare r text;
begin
  execute 'set local role anon';
  begin execute q; r := 'ok'; exception when others then r := sqlstate; end;
  execute 'reset role';
  return r;
end $$;

-- Emulate the broad grants a Supabase project gives new tables, then apply the migration on top.
grant select, insert, update, delete on all tables in schema public to authenticated;
\i supabase/migrations/0063_audit_fixes.sql

-- People: two owners' worth of users, an admin, a member, a stranger and a victim.
insert into auth.users (id, email) values
  ('50000000-0000-0000-0000-000000000001', 'u1@test.local'),
  ('50000000-0000-0000-0000-000000000002', 'u2@test.local'),
  ('50000000-0000-0000-0000-000000000003', 'owner@test.local'),
  ('50000000-0000-0000-0000-000000000004', 'admin@test.local'),
  ('50000000-0000-0000-0000-000000000005', 'member@test.local'),
  ('50000000-0000-0000-0000-000000000006', 'victim@test.local'),
  ('50000000-0000-0000-0000-000000000007', 'owner2@test.local'),
  ('50000000-0000-0000-0000-000000000008', 'admin2@test.local'),
  ('50000000-0000-0000-0000-000000000009', 'admin3@test.local');

-- ── F2. Trial credits are deny-by-default ─────────────────────────────────
select t.as_user('50000000-0000-0000-0000-000000000001', $$insert into orgs (id, name, slug) values ('51000000-0000-0000-0000-000000000001', 'rest org', 'rest-org')$$) as f2_insert \gset
select t.as_user('50000000-0000-0000-0000-000000000002', $$insert into orgs (id, name, slug, trial_credits_blocked) values ('51000000-0000-0000-0000-000000000002', 'flag org', 'flag-org', false)$$) as f2_flag_insert \gset
select t.as_user('50000000-0000-0000-0000-000000000001', $$update orgs set trial_credits_blocked = false where id = '51000000-0000-0000-0000-000000000001'$$) as f2_flag_update \gset
select t.as_user('50000000-0000-0000-0000-000000000001', $$update orgs set plan = 'advanced' where id = '51000000-0000-0000-0000-000000000001'$$) as f2_plan_update \gset

select t.ok(:'f2_insert' = 'ok:1', 'F2: a signed-in user can still create a workspace through the REST path');
select t.ok((select trial_credits_blocked from orgs where id = '51000000-0000-0000-0000-000000000001'), 'F2: a workspace inserted directly starts with its trial credits BLOCKED');
select t.ok(credits_ensure_grant('51000000-0000-0000-0000-000000000001') = 0 and credits_balance('51000000-0000-0000-0000-000000000001') = 0, 'F2: a directly inserted workspace has zero credits');
select t.ok(:'f2_flag_insert' = '42501', 'F2: a user cannot insert an org with the flag set to false');
select t.ok(:'f2_flag_update' = '42501', 'F2: a user cannot flip trial_credits_blocked on their own org');
select t.ok(:'f2_plan_update' = '42501', 'F2: a user cannot change plan on their own org');
select t.ok(not has_table_privilege('authenticated', 'orgs', 'insert') and not has_table_privilege('authenticated', 'orgs', 'update')
        and not has_column_privilege('authenticated', 'orgs', 'trial_credits_blocked', 'update')
        and not has_column_privilege('authenticated', 'orgs', 'trial_credits_blocked', 'insert'), 'F2: the migration takes back the table-level grants and keeps the flag service-only');

-- What the app does after its guard allows the grant (service role): the flag turns false and credits appear.
update orgs set trial_credits_blocked = false where id = '51000000-0000-0000-0000-000000000001';
select t.ok(credits_ensure_grant('51000000-0000-0000-0000-000000000001') = (select credits_per_month from plan_limits where plan = 'trial'), 'F2: the guard unblocking the org (service role) gives the normal trial allowance');

-- Existing rows keep their value: the migration only changed the default.
insert into orgs (id, name, slug, trial_credits_blocked) values ('51000000-0000-0000-0000-000000000003', 'legacy open', 'legacy-open', false);
insert into orgs (id, name, slug, trial_credits_blocked) values ('51000000-0000-0000-0000-000000000004', 'legacy blocked', 'legacy-blocked', true);
select t.ok(credits_ensure_grant('51000000-0000-0000-0000-000000000003') > 0 and credits_ensure_grant('51000000-0000-0000-0000-000000000004') = 0, 'F2: explicit values are respected (open stays open, blocked stays blocked)');
select t.ok((select column_default from information_schema.columns where table_name = 'orgs' and column_name = 'trial_credits_blocked') = 'true', 'F2: the column default is now true');

-- ── F3. Only owners delete a workspace; billing records are archived ───────
insert into orgs (id, name, slug, plan) values ('52000000-0000-0000-0000-000000000001', 'paid org', 'paid-org', 'trial');
insert into org_members (org_id, user_id, role) values
  ('52000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000003', 'owner'),
  ('52000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000004', 'admin'),
  ('52000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000005', 'member');
insert into razorpay_orders (org_id, kind, plan, cycle, amount_paise, razorpay_order_id) values ('52000000-0000-0000-0000-000000000001', 'plan', 'starter', 'monthly', 471882, 'order_F3');
select razorpay_apply_order('order_F3', 'pay_F3', 471882) ->> 'result' as f3_applied \gset
select t.ok(:'f3_applied' = 'applied', 'F3: setup, a paid workspace with an order, a payment and a term');

select t.as_user('50000000-0000-0000-0000-000000000004', $$delete from orgs where id = '52000000-0000-0000-0000-000000000001'$$) as f3_admin_delete \gset
select t.as_user('50000000-0000-0000-0000-000000000005', $$delete from orgs where id = '52000000-0000-0000-0000-000000000001'$$) as f3_member_delete \gset
select t.ok(:'f3_admin_delete' = 'ok:0' and :'f3_member_delete' = 'ok:0' and exists (select 1 from orgs where id = '52000000-0000-0000-0000-000000000001'), 'F3: an invited admin (or member) cannot delete the workspace');
select t.ok(not exists (select 1 from deleted_org_billing_archive where org_id = '52000000-0000-0000-0000-000000000001'), 'F3: nothing is archived while the workspace still exists');

select t.as_user('50000000-0000-0000-0000-000000000003', $$delete from orgs where id = '52000000-0000-0000-0000-000000000001'$$) as f3_owner_delete \gset
select t.ok(:'f3_owner_delete' = 'ok:1' and not exists (select 1 from orgs where id = '52000000-0000-0000-0000-000000000001'), 'F3: the owner can delete the workspace');
select t.ok((select jsonb_array_length(orders) = 1 and jsonb_array_length(payments) = 1 and jsonb_array_length(terms) = 1 from deleted_org_billing_archive where org_id = '52000000-0000-0000-0000-000000000001'), 'F3: the order, payment and term were archived');
select t.ok((select (credit_summary ->> 'granted')::numeric = 490 and org_name = 'paid org' and deleted_by = '50000000-0000-0000-0000-000000000003' and retain_until >= (now() at time zone 'utc')::date + 2900 from deleted_org_billing_archive where org_id = '52000000-0000-0000-0000-000000000001'), 'F3: the archive records the credit total, the name, who deleted it and an 8 year retention date');
select t.ok(not exists (select 1 from razorpay_orders where org_id = '52000000-0000-0000-0000-000000000001') and not exists (select 1 from subscription_payments where org_id = '52000000-0000-0000-0000-000000000001'), 'F3: the live tables are cleaned up by the cascade as before');

-- The account-deletion path deletes a sole-member workspace with the service role (no signed-in user).
insert into orgs (id, name, slug) values ('52000000-0000-0000-0000-000000000002', 'sole org', 'sole-org');
insert into razorpay_orders (org_id, kind, plan, cycle, amount_paise, razorpay_order_id) values ('52000000-0000-0000-0000-000000000002', 'plan', 'starter', 'monthly', 100, 'order_F3b');
select razorpay_apply_order('order_F3b', 'pay_F3b', 100) ->> 'result' as f3b \gset
delete from orgs where id = '52000000-0000-0000-0000-000000000002';
select t.ok(:'f3b' = 'applied' and exists (select 1 from deleted_org_billing_archive where org_id = '52000000-0000-0000-0000-000000000002' and deleted_by is null), 'F3: the account-deletion path (service role) still deletes the workspace and archives its billing');

-- A workspace that never dealt in money leaves no archive row.
insert into orgs (id, name, slug) values ('52000000-0000-0000-0000-000000000003', 'empty trial', 'empty-trial');
delete from orgs where id = '52000000-0000-0000-0000-000000000003';
select t.ok(not exists (select 1 from deleted_org_billing_archive where org_id = '52000000-0000-0000-0000-000000000003'), 'F3: an empty trial workspace leaves no archive row');

select t.as_user('50000000-0000-0000-0000-000000000003', $$select * from deleted_org_billing_archive$$) as f3_read \gset
select t.ok(:'f3_read' = '42501', 'F3: customers cannot read the archive');
select t.ok(has_table_privilege('service_role', 'deleted_org_billing_archive', 'select'), 'F3: the service role can read the archive');

-- ── F7. A membership cannot be moved from a browser session ────────────────
insert into orgs (id, name, slug, plan) values ('53000000-0000-0000-0000-000000000001', 'members org', 'members-org', 'starter');
insert into org_members (org_id, user_id, role) values
  ('53000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000007', 'owner'),
  ('53000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000008', 'admin'),
  ('53000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000005', 'member');

select t.as_user('50000000-0000-0000-0000-000000000008', $$update org_members set user_id = '50000000-0000-0000-0000-000000000006' where org_id = '53000000-0000-0000-0000-000000000001' and user_id = '50000000-0000-0000-0000-000000000005'$$) as f7_repoint \gset
select t.ok(:'f7_repoint' = '42501', 'F7: an admin cannot re-point a membership at another user (no column privilege)');
select t.ok(not exists (select 1 from org_members where user_id = '50000000-0000-0000-0000-000000000006'), 'F7: the victim was not added');

select t.as_user('50000000-0000-0000-0000-000000000008', $$update org_members set org_id = '52000000-0000-0000-0000-000000000009' where org_id = '53000000-0000-0000-0000-000000000001' and user_id = '50000000-0000-0000-0000-000000000005'$$) as f7_move \gset
select t.ok(:'f7_move' = '42501', 'F7: an admin cannot move a membership to another workspace');

select t.as_user('50000000-0000-0000-0000-000000000008', $$update org_members set role = 'admin' where org_id = '53000000-0000-0000-0000-000000000001' and user_id = '50000000-0000-0000-0000-000000000005'$$) as f7_role \gset
select t.ok(:'f7_role' = 'ok:1' and (select role from org_members where org_id = '53000000-0000-0000-0000-000000000001' and user_id = '50000000-0000-0000-0000-000000000005') = 'admin', 'F7: an admin can still change a member''s role');
update org_members set role = 'member' where org_id = '53000000-0000-0000-0000-000000000001' and user_id = '50000000-0000-0000-0000-000000000005';

-- Defence in depth: even if a column grant were added later, the trigger refuses the move.
grant update (user_id, org_id) on org_members to authenticated;
select t.as_user('50000000-0000-0000-0000-000000000008', $$update org_members set user_id = '50000000-0000-0000-0000-000000000006' where org_id = '53000000-0000-0000-0000-000000000001' and user_id = '50000000-0000-0000-0000-000000000005'$$) as f7_trigger \gset
revoke update (user_id, org_id) on org_members from authenticated;
select t.ok(:'f7_trigger' = '23514', 'F7: the trigger also refuses the move if a column grant ever returns');
update org_members set user_id = '50000000-0000-0000-0000-000000000006' where org_id = '53000000-0000-0000-0000-000000000001' and user_id = '50000000-0000-0000-0000-000000000005';
select t.ok(exists (select 1 from org_members where org_id = '53000000-0000-0000-0000-000000000001' and user_id = '50000000-0000-0000-0000-000000000006'), 'F7: the service role can still move a membership (staff tools)');
update org_members set user_id = '50000000-0000-0000-0000-000000000005' where org_id = '53000000-0000-0000-0000-000000000001' and user_id = '50000000-0000-0000-0000-000000000006';

-- Owner rules from 0051 still hold.
select t.as_user('50000000-0000-0000-0000-000000000008', $$update org_members set role = 'owner' where org_id = '53000000-0000-0000-0000-000000000001' and user_id = '50000000-0000-0000-0000-000000000005'$$) as f7_promote \gset
select t.ok(:'f7_promote' = '42501', '0051: an admin cannot promote anyone to owner');
select t.as_user('50000000-0000-0000-0000-000000000008', $$delete from org_members where org_id = '53000000-0000-0000-0000-000000000001' and user_id = '50000000-0000-0000-0000-000000000007'$$) as f7_del_owner \gset
select t.ok(:'f7_del_owner' = 'ok:0' and exists (select 1 from org_members where org_id = '53000000-0000-0000-0000-000000000001' and user_id = '50000000-0000-0000-0000-000000000007'), '0051: an admin cannot remove an owner');
select t.as_user('50000000-0000-0000-0000-000000000007', $$update org_members set role = 'admin' where org_id = '53000000-0000-0000-0000-000000000001' and user_id = '50000000-0000-0000-0000-000000000007'$$) as f7_last_owner \gset
select t.ok(:'f7_last_owner' = '23514', '0051: the last owner cannot demote themselves');
select t.as_user('50000000-0000-0000-0000-000000000008', $$insert into org_members (org_id, user_id, role) values ('53000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000006', 'member')$$) as f7_insert \gset
select t.ok(:'f7_insert' = '42501', '0060: an admin cannot insert a member directly (invites only)');

-- ── F16. Share links need a paid plan in the database ─────────────────────
insert into orgs (id, name, slug, plan) values ('54000000-0000-0000-0000-000000000001', 'paid share org', 'paid-share-org', 'starter');
insert into orgs (id, name, slug, plan) values ('54000000-0000-0000-0000-000000000002', 'trial share org', 'trial-share-org', 'trial');
insert into org_members (org_id, user_id, role) values
  ('54000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000008', 'admin'),
  ('54000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000009', 'admin');
insert into projects (id, org_id, brand_name) values
  ('55000000-0000-0000-0000-000000000001', '54000000-0000-0000-0000-000000000001', 'Paid brand'),
  ('55000000-0000-0000-0000-000000000002', '54000000-0000-0000-0000-000000000002', 'Trial brand');
-- A link the trial org created back when it was on a paid plan.
insert into report_shares (project_id, org_id, token) values ('55000000-0000-0000-0000-000000000002', '54000000-0000-0000-0000-000000000002', 'old-link-token-aaaaaaaaaaaaaaaaaaaaaaaa');

select t.as_user('50000000-0000-0000-0000-000000000008', $$insert into report_shares (project_id, org_id, token) values ('55000000-0000-0000-0000-000000000001', '54000000-0000-0000-0000-000000000001', 'new-link-token-bbbbbbbbbbbbbbbbbbbbbbbb')$$) as f16_paid \gset
select t.as_user('50000000-0000-0000-0000-000000000009', $$insert into report_shares (project_id, org_id, token) values ('55000000-0000-0000-0000-000000000002', '54000000-0000-0000-0000-000000000002', 'new-link-token-cccccccccccccccccccccccc')$$) as f16_trial \gset
select t.as_user('50000000-0000-0000-0000-000000000008', $$insert into report_shares (project_id, org_id, token) values ('55000000-0000-0000-0000-000000000002', '54000000-0000-0000-0000-000000000001', 'cross-org-token-dddddddddddddddddddddd')$$) as f16_cross \gset
select t.ok(:'f16_paid' = 'ok:1', 'F16: an admin of a paid workspace can create a share link');
select t.ok(:'f16_trial' = '42501', 'F16: an admin of a trial workspace cannot create one, even straight through the REST API');
select t.ok(:'f16_cross' = '42501', 'F16: the org and project binding from 0051 still holds');

select t.as_user('50000000-0000-0000-0000-000000000009', $$update report_shares set expires_at = now() + interval '365 days' where token = 'old-link-token-aaaaaaaaaaaaaaaaaaaaaaaa'$$) as f16_extend \gset
select t.as_user('50000000-0000-0000-0000-000000000009', $$update report_shares set revoked_at = now() where token = 'old-link-token-aaaaaaaaaaaaaaaaaaaaaaaa'$$) as f16_revoke \gset
select t.as_user('50000000-0000-0000-0000-000000000009', $$update report_shares set revoked_at = null where token = 'old-link-token-aaaaaaaaaaaaaaaaaaaaaaaa'$$) as f16_reactivate \gset
select t.ok(:'f16_extend' = '42501', 'F16: a trial workspace cannot extend or edit a live link');
select t.ok(:'f16_revoke' = 'ok:1' and (select revoked_at is not null from report_shares where token = 'old-link-token-aaaaaaaaaaaaaaaaaaaaaaaa'), 'F16: a trial workspace can still REVOKE a link it made earlier');
select t.ok(:'f16_reactivate' = '42501', 'F16: a trial workspace cannot switch a revoked link back on');

select t.as_anon($$select org_is_paid('54000000-0000-0000-0000-000000000001')$$) as f16_anon \gset
select t.ok(:'f16_anon' = '42501', 'F16: anonymous visitors cannot call org_is_paid');
select t.ok(org_is_paid('54000000-0000-0000-0000-000000000001') and not org_is_paid('54000000-0000-0000-0000-000000000002') and not org_is_paid(gen_random_uuid()), 'F16: org_is_paid is true only for a paid plan');

rollback;
\echo 'ALL 0063 AUDIT FIX ASSERTIONS PASSED'

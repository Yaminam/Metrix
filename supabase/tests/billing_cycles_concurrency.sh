#!/usr/bin/env bash
# Parallel-session checks for migration 0062. LOCAL database only:
#   bash supabase/tests/billing_cycles_concurrency.sh vos_fresh
# Commits a throwaway org, races real psql sessions against it, then deletes it.
set -euo pipefail
DB="${1:?usage: billing_cycles_concurrency.sh <local database name>}"
case "$DB" in vos_*|dps_*|*_test|*_local) ;; *) echo "refusing to run against '$DB': local databases only" >&2; exit 2;; esac
ORG=31000000-0000-0000-0000-0000000000c1
P="psql $DB -X -q -At -v ON_ERROR_STOP=1"
fail() { echo "FAIL: $1"; $P -c "delete from orgs where id = '$ORG'" >/dev/null; exit 1; }
pass() { echo "PASS: $1"; }

$P -c "delete from orgs where id = '$ORG'" >/dev/null
$P -c "insert into orgs (id, name, slug, plan) values ('$ORG', 'concurrency test', 'concurrency-$RANDOM', 'trial')" >/dev/null
$P -c "insert into razorpay_orders (org_id, kind, plan, cycle, amount_paise, razorpay_order_id) values ('$ORG', 'plan', 'starter', 'monthly', 100, 'order_conc')" >/dev/null

# 1. Eight sessions apply the SAME order at once (checkout callback racing webhook retries).
for i in 1 2 3 4 5 6 7 8; do
  $P -c "select razorpay_apply_order('order_conc', 'pay_conc', 100)->>'result'" > "/tmp/conc_apply_$i.out" 2>&1 &
done
wait
applied=$(cat /tmp/conc_apply_*.out | grep -c '^applied$' || true)
already=$(cat /tmp/conc_apply_*.out | grep -c '^already_applied$' || true)
[ "$applied" = "1" ] && [ "$already" = "7" ] && pass "8 racing applies: exactly one applied, seven no-ops" || fail "racing applies gave applied=$applied already=$already"
[ "$($P -c "select count(*) from subscription_terms where org_id = '$ORG'")" = "1" ] && pass "one term" || fail "term count"
[ "$($P -c "select count(*) from subscription_payments where org_id = '$ORG'")" = "1" ] && pass "one payment row" || fail "payment count"
[ "$($P -c "select count(*) from credit_ledger where org_id = '$ORG' and kind = 'grant'")" = "1" ] && pass "one grant" || fail "grant count after apply"

# 2. Twelve sessions ask for the grant at once.
$P -c "delete from credit_ledger where org_id = '$ORG' and kind = 'grant'" >/dev/null
for i in $(seq 1 12); do
  $P -c "select credits_ensure_grant('$ORG')" > "/tmp/conc_grant_$i.out" 2>&1 &
done
wait
[ "$($P -c "select count(*) from credit_ledger where org_id = '$ORG' and kind = 'grant'")" = "1" ] && pass "12 parallel ensure_grant calls: one grant row" || fail "parallel grants"
[ "$($P -c "select credits_balance('$ORG')")" = "490" ] && pass "balance is exactly one allowance" || fail "balance"

# 3. Parallel reservations can never spend more than the balance (490): ten runs of 100 credits each.
$P -c "insert into projects (org_id, brand_name) values ('$ORG', 'conc brand')" >/dev/null
proj=$($P -c "select id from projects where org_id = '$ORG' limit 1")
$P -c "update runs set status = 'done' where org_id = '$ORG'" >/dev/null || true
for i in $(seq 1 10); do
  # one active run per brand: hold each run on its own throwaway project row
  pid=$($P -c "insert into projects (org_id, brand_name) values ('$ORG', 'conc $i') returning id" 2>/dev/null || echo "$proj")
  run=$($P -c "insert into runs (project_id, org_id, kind, status) values ('$pid', '$ORG', 'standard', 'done') returning id")
  echo "$run" > "/tmp/conc_run_$i.id"
done
for i in $(seq 1 10); do
  $P -c "select credits_reserve('$ORG', '$(cat /tmp/conc_run_$i.id)', 100)" > "/tmp/conc_res_$i.out" 2>&1 &
done
wait
ok=$(cat /tmp/conc_res_*.out | grep -c '^t$' || true)
[ "$ok" = "4" ] && pass "10 parallel reserves of 100 against 490: exactly 4 succeed" || fail "reserves succeeded=$ok (expected 4)"
[ "$($P -c "select credits_balance('$ORG')")" = "90" ] && pass "balance after holds is 90, never negative" || fail "balance after holds"

$P -c "delete from orgs where id = '$ORG'" >/dev/null
# 0063 archives the billing rows of a deleted workspace: drop this throwaway one (the table exists once 0063 is applied).
$P -c "delete from deleted_org_billing_archive where org_id = '$ORG'" >/dev/null 2>&1 || true
rm -f /tmp/conc_*.out /tmp/conc_run_*.id
echo "ALL CONCURRENCY ASSERTIONS PASSED"

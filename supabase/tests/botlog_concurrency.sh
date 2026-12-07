#!/usr/bin/env bash
# Parallel-session checks for migration 0064. LOCAL database only:
#   bash supabase/tests/botlog_concurrency.sh vos_fresh
# Commits a throwaway org and project, races real psql sessions against it, then deletes them.
set -euo pipefail
DB="${1:?usage: botlog_concurrency.sh <local database name>}"
case "$DB" in vos_*|dps_*|*_test|*_local) ;; *) echo "refusing to run against '$DB': local databases only" >&2; exit 2;; esac
ORG=63000000-0000-0000-0000-0000000000c1
PROJ=64000000-0000-0000-0000-0000000000c1
P="psql $DB -X -q -At -v ON_ERROR_STOP=1"
TMP=$(mktemp -d)
cleanup() { $P -c "delete from orgs where id = '$ORG'" >/dev/null 2>&1 || true; rm -rf "$TMP"; }
fail() { echo "FAIL: $1"; cleanup; exit 1; }
pass() { echo "PASS: $1"; }
trap cleanup EXIT

$P -c "delete from orgs where id = '$ORG'" >/dev/null
$P -c "insert into orgs (id, name, slug, plan, trial_credits_blocked) values ('$ORG', 'botlog concurrency', 'botlog-conc-$RANDOM', 'starter', false)" >/dev/null
$P -c "insert into projects (id, org_id, brand_name) values ('$PROJ', '$ORG', 'conc brand')" >/dev/null

ROWS="[{\"day\":\"$(date -u +%F)\",\"bot\":\"GPTBot\",\"category\":\"training\",\"path\":\"/a\",\"status_class\":2,\"hits\":5},{\"day\":\"$(date -u +%F)\",\"bot\":\"ClaudeBot\",\"category\":\"training\",\"path\":\"/b\",\"status_class\":2,\"hits\":3}]"
SHA=$(printf 'a%.0s' $(seq 1 64))
SHA2=$(printf 'b%.0s' $(seq 1 64))
call() { echo "select bot_logs_save_upload('$PROJ','$ORG',null,'conc.log','combined',10,8,null,null,'$1','$ROWS'::jsonb)->>'status'"; }

# 1. Ten sessions upload the IDENTICAL file at once (a double click, two tabs).
for i in $(seq 1 10); do $P -c "$(call "$SHA")" > "$TMP/same_$i.out" 2>&1 & done
wait
saved=$(cat "$TMP"/same_*.out | grep -c '^saved$' || true)
dup=$(cat "$TMP"/same_*.out | grep -c '^duplicate$' || true)
[ "$saved" = "1" ] && [ "$dup" = "9" ] && pass "10 identical uploads: one saved, nine refused as duplicates" || fail "identical uploads gave saved=$saved duplicate=$dup ($(cat "$TMP"/same_*.out | tr '\n' ' '))"
[ "$($P -c "select count(*) from bot_log_uploads where project_id = '$PROJ'")" = "1" ] && pass "one upload row" || fail "upload rows"
[ "$($P -c "select sum(hits) from bot_hits_daily where project_id = '$PROJ'")" = "8" ] && pass "counts stored exactly once (8 hits)" || fail "hit total"

# 2. Ten DIFFERENT files for the same day, at the same time: all are kept and add up. Nothing wipes anything.
for i in $(seq 1 10); do
  h=$(printf '%064x' $((1000 + i)))
  $P -c "$(call "$h")" > "$TMP/diff_$i.out" 2>&1 &
done
wait
[ "$(cat "$TMP"/diff_*.out | grep -c '^saved$' || true)" = "10" ] && pass "10 different files all saved" || fail "different files: $(cat "$TMP"/diff_*.out | tr '\n' ' ')"
[ "$($P -c "select count(*) from bot_log_uploads where project_id = '$PROJ'")" = "11" ] && pass "11 uploads kept" || fail "upload count after different files"
[ "$($P -c "select sum(hits) from bot_hits_daily where project_id = '$PROJ'")" = "88" ] && pass "counts add up (11 files x 8 hits = 88): no lost updates" || fail "hit total after adds"

# 3. A second identical race for another hash still gives exactly one winner.
for i in $(seq 1 6); do $P -c "$(call "$SHA2")" > "$TMP/again_$i.out" 2>&1 & done
wait
[ "$(cat "$TMP"/again_*.out | grep -c '^saved$' || true)" = "1" ] && pass "another identical race: exactly one winner" || fail "second race"

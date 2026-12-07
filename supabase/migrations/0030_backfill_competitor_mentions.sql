-- One-time backfill: reshape every pre-existing check_results.competitor_mentions
-- row from the old {"CompA": true} boolean-map shape to the current
-- {"CompA": {"mentioned": true, "sentiment": null}} shape, so the dual-shape
-- hazard (every reader having to remember to call competitor_mentioned()/
-- isCompetitorMentioned() instead of reading the column directly — the exact
-- class of bug a code review just caught twice) stops applying to new code
-- going forward. The TS/SQL compatibility helpers stay in place as cheap
-- insurance (e.g. against a future bulk import reintroducing the old shape),
-- but no currently-stored row still needs them after this runs.

update check_results
set competitor_mentions = (
  select coalesce(
    jsonb_object_agg(
      kv.key,
      case
        when jsonb_typeof(kv.value) = 'boolean' then jsonb_build_object('mentioned', kv.value, 'sentiment', null)
        else kv.value
      end
    ),
    '{}'::jsonb
  )
  from jsonb_each(competitor_mentions) as kv(key, value)
)
where exists (
  select 1
  from jsonb_each(competitor_mentions) as kv(key, value)
  where jsonb_typeof(kv.value) = 'boolean'
);

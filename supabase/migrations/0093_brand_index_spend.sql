-- Brand Index answers count as provider spend. Idempotent.
--
-- provider_spend (latest: 0084) feeds the global monthly cap and pause (src/lib/spend.ts), the staff spend
-- alerts and the per-provider prepaid budgets. Index runs (0090) were missing from it, so their cost was
-- invisible to all three. Now index_answers adds its cost per engine: successful answers (answer + analysis)
-- and the estimated cost of failed calls the provider likely billed.

create or replace function provider_spend(p_from timestamptz) returns table (engine_id text, answers bigint, cost_usd numeric)
language sql stable security definer set search_path = public as $$
  select s.engine_id, sum(s.answers)::bigint, coalesce(sum(s.cost), 0)
  from (
    select c.engine_id::text as engine_id, count(*) as answers, coalesce(sum(c.cost_usd), 0) as cost
      from checks c where c.run_at >= p_from and c.status = 'success' group by c.engine_id
    union all
    select j.engine_id::text, 0, coalesce(sum(j.failed_cost_usd), 0)
      from check_jobs j where j.created_at >= p_from and j.failed_cost_usd > 0 group by j.engine_id
    union all
    select a.engine_id::text, count(*) filter (where a.status = 'success'), coalesce(sum(a.cost_usd), 0)
      from index_answers a where a.created_at >= p_from group by a.engine_id
  ) s
  group by s.engine_id
$$;
revoke all on function provider_spend(timestamptz) from public, anon, authenticated;
grant execute on function provider_spend(timestamptz) to service_role;

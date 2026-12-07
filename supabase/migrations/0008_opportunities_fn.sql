-- Opportunities: prompts where the tracked brand's mention rate is low but a
-- competitor's is meaningfully higher, over a recent window. A `stable` SQL
-- function (not a view/materialized table) since it needs no maintenance at
-- current data volumes, and being `stable` (not `security definer`) it runs
-- under the caller's own RLS — checks_select_members/check_results_select_members
-- already gate what rows this can see, no extra authorization logic needed.

create or replace function get_project_opportunities(target_project_id uuid, window_days int default 30)
returns table (
  prompt_id uuid,
  prompt_text text,
  sample_size bigint,
  brand_mention_rate numeric,
  top_competitor_name text,
  top_competitor_rate numeric,
  gap numeric
)
language sql
stable
as $$
  with recent_results as (
    select cr.*, c.prompt_id
    from check_results cr
    join checks c on c.id = cr.check_id
    join prompts p on p.id = c.prompt_id
    where p.project_id = target_project_id
      and c.run_at >= now() - (window_days || ' days')::interval
  ),
  brand_rates as (
    select prompt_id, count(*) as sample_size,
           avg(case when mentioned then 1 else 0 end)::numeric as brand_mention_rate
    from recent_results group by prompt_id
  ),
  competitor_rates as (
    select rr.prompt_id, comp.key as competitor_name,
           avg(case when (comp.value)::boolean then 1 else 0 end)::numeric as competitor_mention_rate
    from recent_results rr
    cross join lateral jsonb_each(rr.competitor_mentions) as comp(key, value)
    group by rr.prompt_id, comp.key
  ),
  top_competitor as (
    select distinct on (prompt_id) prompt_id, competitor_name, competitor_mention_rate
    from competitor_rates order by prompt_id, competitor_mention_rate desc
  )
  select p.id, p.text, br.sample_size,
         round(br.brand_mention_rate * 100, 1),
         tc.competitor_name, round(tc.competitor_mention_rate * 100, 1),
         round((tc.competitor_mention_rate - br.brand_mention_rate) * 100, 1) as gap
  from brand_rates br
  join prompts p on p.id = br.prompt_id
  left join top_competitor tc on tc.prompt_id = br.prompt_id
  where br.brand_mention_rate < 0.40
    and tc.competitor_mention_rate is not null
    and (tc.competitor_mention_rate - br.brand_mention_rate) >= 0.20
  order by gap desc;
$$;

grant execute on function get_project_opportunities(uuid, int) to authenticated;

-- "Onboarding" (see 0016) is a source tag, not a real content topic — it
-- shouldn't appear as a row in a "who wins each topic" leaderboard. Exclude
-- it. Return shape is unchanged, so create or replace is enough here.

create or replace function get_project_category_leaderboard(target_project_id uuid, window_days int default 30)
returns table (category text, rank int, name text, mention_rate numeric)
language sql
stable
as $$
  with results as (
    select cr.*, p.category
    from check_results cr
    join checks c on c.id = cr.check_id
    join prompts p on p.id = c.prompt_id
    where p.project_id = target_project_id
      and c.run_at >= now() - (window_days || ' days')::interval
      and p.category is not null
      and p.category != 'Onboarding'
  ),
  brand_rates as (
    select
      category,
      (select brand_name from projects where id = target_project_id) as name,
      round(100.0 * count(*) filter (where mentioned) / nullif(count(*), 0), 1) as mention_rate
    from results
    group by category
  ),
  competitor_flags as (
    select
      r.category,
      comp.key as name,
      case
        when jsonb_typeof(comp.value) = 'object' then (comp.value->>'mentioned')::boolean
        when jsonb_typeof(comp.value) = 'boolean' then (comp.value)::boolean
        else false
      end as is_mentioned
    from results r
    cross join lateral jsonb_each(r.competitor_mentions) as comp(key, value)
  ),
  competitor_rates as (
    select
      category,
      name,
      round(100.0 * count(*) filter (where is_mentioned) / nullif(count(*), 0), 1) as mention_rate
    from competitor_flags
    group by category, name
  ),
  combined as (
    select * from brand_rates
    union all
    select * from competitor_rates
  ),
  ranked as (
    select
      category,
      name,
      mention_rate,
      row_number() over (partition by category order by mention_rate desc nulls last) as rank
    from combined
    where mention_rate is not null
  )
  select category, rank::int, name, mention_rate
  from ranked
  where rank <= 3
  order by category, rank;
$$;

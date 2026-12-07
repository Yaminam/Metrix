-- 0023 changed competitor_mentions values from a plain boolean to
-- {mentioned, sentiment}, and updated 3 functions to read ->>'mentioned'.
-- That silently zeroed out every competitor's mention count on rows written
-- before the change (jsonb ->> on a scalar boolean returns null, not an
-- error) — Share of Voice regressed to 0% for all competitors on existing
-- data. Fix: read either shape based on jsonb_typeof, so old rows keep
-- counting (with no sentiment, since they never recorded one) and new rows
-- get both count and sentiment.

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
           avg(case
             when jsonb_typeof(comp.value) = 'object' then case when (comp.value->>'mentioned')::boolean then 1 else 0 end
             when jsonb_typeof(comp.value) = 'boolean' then case when (comp.value)::boolean then 1 else 0 end
             else 0
           end)::numeric as competitor_mention_rate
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

create or replace function get_project_share_of_voice_trend(target_project_id uuid, window_days int default 30)
returns table (check_date date, name text, mentions bigint, sample_size bigint)
language sql
stable
as $$
  with results as (
    select cr.*, c.run_at
    from check_results cr
    join checks c on c.id = cr.check_id
    join prompts p on p.id = c.prompt_id
    where p.project_id = target_project_id
      and c.run_at >= now() - (window_days || ' days')::interval
  ),
  brand_rows as (
    select
      date(run_at) as check_date,
      (select brand_name from projects where id = target_project_id) as name,
      count(*) filter (where mentioned) as mentions,
      count(*) as sample_size
    from results
    group by date(run_at)
  ),
  competitor_rows as (
    select
      date(r.run_at) as check_date,
      comp.key as name,
      count(*) filter (where
        case
          when jsonb_typeof(comp.value) = 'object' then (comp.value->>'mentioned')::boolean
          when jsonb_typeof(comp.value) = 'boolean' then (comp.value)::boolean
          else false
        end
      ) as mentions,
      count(*) as sample_size
    from results r
    cross join lateral jsonb_each(r.competitor_mentions) as comp(key, value)
    group by date(r.run_at), comp.key
  )
  select * from brand_rows
  union all
  select * from competitor_rows
  order by check_date;
$$;

drop function if exists get_project_share_of_voice(uuid, int);

create function get_project_share_of_voice(target_project_id uuid, window_days int default 30)
returns table (name text, mention_rate numeric, sample_size bigint, dominant_sentiment text)
language sql
stable
as $$
  with results as (
    select cr.*
    from check_results cr
    join checks c on c.id = cr.check_id
    join prompts p on p.id = c.prompt_id
    where p.project_id = target_project_id
      and c.run_at >= now() - (window_days || ' days')::interval
  ),
  brand as (
    select
      (select brand_name from projects where id = target_project_id) as name,
      round(100.0 * count(*) filter (where mentioned) / nullif(count(*), 0), 1) as mention_rate,
      count(*) as sample_size,
      mode() within group (order by sentiment) filter (where mentioned) as dominant_sentiment
    from results
  ),
  competitor_flags as (
    select
      r.id,
      comp.key as name,
      case
        when jsonb_typeof(comp.value) = 'object' then (comp.value->>'mentioned')::boolean
        when jsonb_typeof(comp.value) = 'boolean' then (comp.value)::boolean
        else false
      end as is_mentioned,
      case when jsonb_typeof(comp.value) = 'object' then comp.value->>'sentiment' else null end as sentiment
    from results r
    cross join lateral jsonb_each(r.competitor_mentions) as comp(key, value)
  ),
  competitors as (
    select
      name,
      round(100.0 * count(*) filter (where is_mentioned) / nullif(count(*), 0), 1) as mention_rate,
      count(*) as sample_size,
      mode() within group (order by sentiment) filter (where is_mentioned) as dominant_sentiment
    from competitor_flags
    group by name
  )
  select * from brand
  union all
  select * from competitors
  order by mention_rate desc nulls last;
$$;

grant execute on function get_project_share_of_voice(uuid, int) to authenticated;

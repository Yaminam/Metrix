-- check_results.competitor_mentions used to store Record<string, boolean>;
-- extraction now stores Record<string, {mentioned: boolean, sentiment}>
-- (see src/lib/engines/extract.ts). Every function that read a raw boolean
-- out of that jsonb value needs to read the nested "mentioned" key instead.
-- Old rows written before this change have no "mentioned" key, so
-- ->>'mentioned' reads as null there — cast to boolean is null (falsy in a
-- filter), which correctly excludes them rather than erroring, since a jsonb
-- boolean can't be blindly compared against old and new shapes at once.

-- 1. get_project_opportunities (0008) — cast fix only, same return shape.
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
           avg(case when (comp.value->>'mentioned')::boolean then 1 else 0 end)::numeric as competitor_mention_rate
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

-- 2. get_project_share_of_voice_trend (0011) — cast fix only, same return shape.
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
      count(*) filter (where (comp.value->>'mentioned')::boolean) as mentions,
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

-- 3. get_project_share_of_voice (0009) — add dominant_sentiment per name.
-- Return shape changes, so drop first (CREATE OR REPLACE can't alter columns).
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
  competitors as (
    select
      comp.key as name,
      round(100.0 * count(*) filter (where (comp.value->>'mentioned')::boolean) / nullif(count(*), 0), 1) as mention_rate,
      count(*) as sample_size,
      mode() within group (order by (comp.value->>'sentiment')) filter (where (comp.value->>'mentioned')::boolean) as dominant_sentiment
    from results r
    cross join lateral jsonb_each(r.competitor_mentions) as comp(key, value)
    group by comp.key
  )
  select * from brand
  union all
  select * from competitors
  order by mention_rate desc nulls last;
$$;

grant execute on function get_project_share_of_voice(uuid, int) to authenticated;

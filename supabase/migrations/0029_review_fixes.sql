-- Fixes from an independent code review of migrations 0022-0028:
--
-- 1. The jsonb_typeof(comp.value) backward-compat CASE (old plain-boolean
--    rows vs. new {mentioned, sentiment} rows) was copy-pasted across 4
--    functions. Factored into 2 reusable helpers so the next reader of
--    competitor_mentions has one place to call, not a pattern to re-derive.
-- 2. get_project_engine_breakdown's dominant_sentiment had no
--    `filter (where mentioned)`, unlike the brand/competitor version in
--    get_project_share_of_voice — inconsistent, and a real bug if that
--    invariant (sentiment is null when not mentioned) is ever relaxed.
-- 3. get_project_category_leaderboard's row_number() had no deterministic
--    tiebreaker, so a name tied on mention_rate could rank differently
--    across identical requests.

create or replace function competitor_mentioned(v jsonb)
returns boolean
language sql
immutable
as $$
  select case
    when jsonb_typeof(v) = 'object' then (v->>'mentioned')::boolean
    when jsonb_typeof(v) = 'boolean' then (v)::boolean
    else false
  end;
$$;

create or replace function competitor_sentiment(v jsonb)
returns text
language sql
immutable
as $$
  select case when jsonb_typeof(v) = 'object' then v->>'sentiment' else null end;
$$;

-- get_project_opportunities (0008/0024) — use the helper, no return-shape change.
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
           avg(case when competitor_mentioned(comp.value) then 1 else 0 end)::numeric as competitor_mention_rate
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

-- get_project_share_of_voice_trend (0011/0024) — use the helper.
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
      count(*) filter (where competitor_mentioned(comp.value)) as mentions,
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

-- get_project_share_of_voice (0009/0024) — use the helpers.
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
      competitor_mentioned(comp.value) as is_mentioned,
      competitor_sentiment(comp.value) as sentiment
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

-- get_project_category_leaderboard (0025/0026) — use the helper + deterministic tiebreaker.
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
  competitor_rates as (
    select
      r.category,
      comp.key as name,
      round(100.0 * count(*) filter (where competitor_mentioned(comp.value)) / nullif(count(*), 0), 1) as mention_rate
    from results r
    cross join lateral jsonb_each(r.competitor_mentions) as comp(key, value)
    group by r.category, comp.key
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
      row_number() over (partition by category order by mention_rate desc nulls last, name asc) as rank
    from combined
    where mention_rate is not null
  )
  select category, rank::int, name, mention_rate
  from ranked
  where rank <= 3
  order by category, rank;
$$;

-- get_project_engine_breakdown (0022) — add the missing filter (where mentioned)
-- on dominant_sentiment, consistent with get_project_share_of_voice.
create or replace function get_project_engine_breakdown(target_project_id uuid, window_days int default 30)
returns table (
  engine_id text,
  sample_size bigint,
  mentions bigint,
  visibility_rate numeric,
  avg_position numeric,
  dominant_sentiment text
)
language sql
stable
as $$
  select
    c.engine_id,
    count(*) as sample_size,
    count(*) filter (where cr.mentioned) as mentions,
    round(100.0 * count(*) filter (where cr.mentioned) / nullif(count(*), 0), 1) as visibility_rate,
    round(avg(cr.position) filter (where cr.position is not null), 1) as avg_position,
    mode() within group (order by cr.sentiment) filter (where cr.mentioned) as dominant_sentiment
  from check_results cr
  join checks c on c.id = cr.check_id
  join prompts p on p.id = c.prompt_id
  where p.project_id = target_project_id
    and c.run_at >= now() - (window_days || ' days')::interval
  group by c.engine_id
  order by visibility_rate desc;
$$;

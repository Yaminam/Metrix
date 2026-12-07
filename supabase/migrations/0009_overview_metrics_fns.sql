-- Real Overview/Share-of-Voice metrics, computed from checks/check_results
-- (populated by the extraction pipeline in execute.ts) instead of the mock
-- generator in mock-metrics.ts. Six focused `stable` functions, mirroring
-- the get_project_opportunities precedent — each runs under the caller's
-- own RLS (checks_select_members / check_results_select_members already
-- gate what's visible, no extra authorization needed).

create or replace function get_project_overview_summary(target_project_id uuid, window_days int default 30)
returns table (
  checks_total bigint,
  results_total bigint,
  mentioned_total bigint,
  visibility_score numeric,
  avg_position numeric,
  positive_pct numeric,
  neutral_pct numeric,
  negative_pct numeric
)
language sql
stable
as $$
  with proj_checks as (
    select c.id
    from checks c
    join prompts p on p.id = c.prompt_id
    where p.project_id = target_project_id
      and c.run_at >= now() - (window_days || ' days')::interval
      and c.status = 'success'
  ),
  results as (
    select cr.*
    from check_results cr
    join proj_checks pc on pc.id = cr.check_id
  )
  select
    (select count(*) from proj_checks) as checks_total,
    count(*) as results_total,
    count(*) filter (where mentioned) as mentioned_total,
    round(100.0 * count(*) filter (where mentioned) / nullif(count(*), 0), 1) as visibility_score,
    round(avg(position) filter (where position is not null), 1) as avg_position,
    round(100.0 * count(*) filter (where sentiment = 'positive') / nullif(count(*), 0), 1) as positive_pct,
    round(100.0 * count(*) filter (where sentiment = 'neutral') / nullif(count(*), 0), 1) as neutral_pct,
    round(100.0 * count(*) filter (where sentiment = 'negative') / nullif(count(*), 0), 1) as negative_pct
  from results;
$$;

create or replace function get_project_engine_breakdown(target_project_id uuid, window_days int default 30)
returns table (engine_id text, sample_size bigint, mentions bigint, visibility_rate numeric)
language sql
stable
as $$
  select
    c.engine_id,
    count(*) as sample_size,
    count(*) filter (where cr.mentioned) as mentions,
    round(100.0 * count(*) filter (where cr.mentioned) / nullif(count(*), 0), 1) as visibility_rate
  from check_results cr
  join checks c on c.id = cr.check_id
  join prompts p on p.id = c.prompt_id
  where p.project_id = target_project_id
    and c.run_at >= now() - (window_days || ' days')::interval
  group by c.engine_id
  order by visibility_rate desc;
$$;

create or replace function get_project_share_of_voice(target_project_id uuid, window_days int default 30)
returns table (name text, mention_rate numeric, sample_size bigint)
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
      count(*) as sample_size
    from results
  ),
  competitors as (
    select
      comp.key as name,
      round(100.0 * count(*) filter (where (comp.value)::boolean) / nullif(count(*), 0), 1) as mention_rate,
      count(*) as sample_size
    from results r
    cross join lateral jsonb_each(r.competitor_mentions) as comp(key, value)
    group by comp.key
  )
  select * from brand
  union all
  select * from competitors
  order by mention_rate desc nulls last;
$$;

create or replace function get_project_visibility_trend(target_project_id uuid, window_days int default 30)
returns table (check_date date, engine_id text, mentions bigint, sample_size bigint)
language sql
stable
as $$
  select
    date(c.run_at) as check_date,
    c.engine_id,
    count(*) filter (where cr.mentioned) as mentions,
    count(*) as sample_size
  from check_results cr
  join checks c on c.id = cr.check_id
  join prompts p on p.id = c.prompt_id
  where p.project_id = target_project_id
    and c.run_at >= now() - (window_days || ' days')::interval
  group by date(c.run_at), c.engine_id
  order by check_date;
$$;

create or replace function get_project_citation_leaderboard(target_project_id uuid, window_days int default 30)
returns table (domain text, citations bigint)
language sql
stable
as $$
  select
    regexp_replace(regexp_replace(lower(cit ->> 'url'), '^https?://(www\.)?', ''), '/.*$', '') as domain,
    count(*) as citations
  from check_results cr
  join checks c on c.id = cr.check_id
  join prompts p on p.id = c.prompt_id
  cross join lateral jsonb_array_elements(cr.citations) as cit
  where p.project_id = target_project_id
    and c.run_at >= now() - (window_days || ' days')::interval
    and coalesce(cit ->> 'url', '') <> ''
  group by domain
  order by citations desc
  limit 10;
$$;

create or replace function get_project_prompt_metrics(target_project_id uuid, window_days int default 30)
returns table (
  prompt_id uuid,
  prompt_text text,
  mentions bigint,
  sample_size bigint,
  avg_position numeric,
  dominant_sentiment text
)
language sql
stable
as $$
  with results as (
    select cr.*, c.prompt_id
    from check_results cr
    join checks c on c.id = cr.check_id
    join prompts p on p.id = c.prompt_id
    where p.project_id = target_project_id
      and c.run_at >= now() - (window_days || ' days')::interval
  )
  select
    p.id,
    p.text,
    count(*) filter (where r.mentioned) as mentions,
    count(r.id) as sample_size,
    round(avg(r.position) filter (where r.position is not null), 1) as avg_position,
    mode() within group (order by r.sentiment) as dominant_sentiment
  from prompts p
  left join results r on r.prompt_id = p.id
  where p.project_id = target_project_id
  group by p.id, p.text, p.created_at
  order by p.created_at desc;
$$;

grant execute on function get_project_overview_summary(uuid, int) to authenticated;
grant execute on function get_project_engine_breakdown(uuid, int) to authenticated;
grant execute on function get_project_share_of_voice(uuid, int) to authenticated;
grant execute on function get_project_visibility_trend(uuid, int) to authenticated;
grant execute on function get_project_citation_leaderboard(uuid, int) to authenticated;
grant execute on function get_project_prompt_metrics(uuid, int) to authenticated;

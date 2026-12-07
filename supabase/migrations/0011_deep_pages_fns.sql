-- Supporting functions for the full Visibility, Share of Voice, and
-- Citations pages (previously stubs / a single summary card).

-- Parametrize the leaderboard's row cap instead of a hardcoded 10, so the
-- dedicated Citations page can request a much bigger list than the Overview
-- summary card needs.
create or replace function get_project_citation_leaderboard(target_project_id uuid, window_days int default 30, limit_n int default 10)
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
  limit limit_n;
$$;

-- One row per individual citation instance, with prompt/engine/date context,
-- for the Citations page's detail feed (distinct from the aggregate
-- leaderboard above).
create or replace function get_project_citations_detail(target_project_id uuid, window_days int default 30)
returns table (
  check_id uuid,
  run_at timestamptz,
  engine_id text,
  prompt_id uuid,
  prompt_text text,
  domain text,
  url text,
  title text
)
language sql
stable
as $$
  select
    c.id,
    c.run_at,
    c.engine_id,
    p.id,
    p.text,
    regexp_replace(regexp_replace(lower(cit ->> 'url'), '^https?://(www\.)?', ''), '/.*$', '') as domain,
    cit ->> 'url',
    cit ->> 'title'
  from check_results cr
  join checks c on c.id = cr.check_id
  join prompts p on p.id = c.prompt_id
  cross join lateral jsonb_array_elements(cr.citations) as cit
  where p.project_id = target_project_id
    and c.run_at >= now() - (window_days || ' days')::interval
    and coalesce(cit ->> 'url', '') <> ''
  order by c.run_at desc
  limit 200;
$$;

-- Daily mention rate per name (brand + competitors), for a real Share of
-- Voice trend line rather than reusing the plain visibility trend.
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
      count(*) filter (where (comp.value)::boolean) as mentions,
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

grant execute on function get_project_citation_leaderboard(uuid, int, int) to authenticated;
grant execute on function get_project_citations_detail(uuid, int) to authenticated;
grant execute on function get_project_share_of_voice_trend(uuid, int) to authenticated;

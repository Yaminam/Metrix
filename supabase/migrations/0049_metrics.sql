-- Aggregations behind the Ranking, Sources and Chats pages.
-- Read-only. Every function is security definer and checks that the caller is a
-- member of the project's org (or is the service role), so the client can call
-- them directly. Nothing here schedules or runs work.
--
-- Conventions
--   p_days    window in days ending now; null means all time
--   p_engine  engine id filter; null means all engines
--   "answer"  one successful check (checks.status = 'success')

create or replace function metrics_allowed(p_project uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_org_member(org_id_for_project(p_project))
      or coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') = 'service_role'
$$;

-- Successful answers of a project in [now - p_offset_days - p_days, now - p_offset_days).
-- p_offset_days = p_days gives the previous period of the same length.
-- The membership check lives here so every caller inherits it.
create or replace function metrics_scope(p_project uuid, p_days int, p_engine text, p_offset_days int default 0)
returns table (check_id uuid, prompt_id uuid, engine_id text, run_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.id, c.prompt_id, c.engine_id::text, c.run_at
  from checks c
  join prompts p on p.id = c.prompt_id
  where metrics_allowed(p_project)
    and p.project_id = p_project
    and c.status = 'success'
    and (p_engine is null or c.engine_id = p_engine)
    and (p_days is null or (
      c.run_at >= now() - ((p_days + p_offset_days) || ' days')::interval
      and c.run_at < now() - (p_offset_days || ' days')::interval
    ))
$$;

-- Domains that count as "you": the project domain and its aliases.
create or replace function metrics_own_domains(p_project uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct d), '{}') from (
    select regexp_replace(regexp_replace(lower(pr.domain), '^https?://(www\.)?', ''), '[/?#].*$', '') as d
      from projects pr where pr.id = p_project and pr.domain is not null
    union
    select regexp_replace(regexp_replace(lower(a.domain), '^https?://(www\.)?', ''), '[/?#].*$', '')
      from project_domain_aliases a where a.project_id = p_project
  ) s where d <> ''
$$;

-- ---------------------------------------------------------------------------
-- Ranking: one row per brand seen in answers, current and previous period
-- ---------------------------------------------------------------------------
create or replace function metrics_ranking(p_project uuid, p_days int default 30, p_engine text default null)
returns table (
  brand_id uuid, name text, domain text, kind text,
  total_answers bigint, answers_mentioned bigint, mentions bigint, total_mentions bigint,
  avg_position numeric, positive bigint, neutral bigint, negative bigint,
  prev_total_answers bigint, prev_answers_mentioned bigint, prev_mentions bigint, prev_total_mentions bigint
)
language sql stable security definer set search_path = public as $$
  with cur as (select * from metrics_scope(p_project, p_days, p_engine, 0)),
  prv as (select * from metrics_scope(p_project, p_days, p_engine, coalesce(p_days, 0)) where p_days is not null),
  cur_b as (
    select cb.brand_id,
           count(distinct cb.check_id) as answers_mentioned,
           sum(cb.mentions) as mentions,
           avg(cb.position) filter (where cb.position is not null) as avg_position,
           count(*) filter (where cb.sentiment = 'positive') as positive,
           count(*) filter (where cb.sentiment = 'neutral') as neutral,
           count(*) filter (where cb.sentiment = 'negative') as negative
    from check_brands cb join cur on cur.check_id = cb.check_id group by cb.brand_id
  ),
  prv_b as (
    select cb.brand_id, count(distinct cb.check_id) as answers_mentioned, sum(cb.mentions) as mentions
    from check_brands cb join prv on prv.check_id = cb.check_id group by cb.brand_id
  )
  select b.id, b.name, b.domain, b.kind,
         (select count(*) from cur), cb.answers_mentioned, cb.mentions,
         (select coalesce(sum(mentions), 0)::bigint from cur_b),
         round(cb.avg_position, 2), cb.positive, cb.neutral, cb.negative,
         (select count(*) from prv), coalesce(pb.answers_mentioned, 0), coalesce(pb.mentions, 0)::bigint,
         (select coalesce(sum(mentions), 0)::bigint from prv_b)
  from cur_b cb
  join brands b on b.id = cb.brand_id and b.project_id = p_project
  left join prv_b pb on pb.brand_id = cb.brand_id
  order by cb.answers_mentioned desc, cb.mentions desc, b.name
$$;

-- ---------------------------------------------------------------------------
-- Sources
-- ---------------------------------------------------------------------------
create or replace function metrics_sources_domains(p_project uuid, p_days int default 30, p_engine text default null, p_limit int default 100)
returns table (domain text, domain_type text, retrievals bigint, answers_citing bigint, total_answers bigint, is_own boolean)
language sql stable security definer set search_path = public as $$
  with sc as (select * from metrics_scope(p_project, p_days, p_engine, 0)),
  own as (select metrics_own_domains(p_project) as d),
  src as (
    select regexp_replace(lower(s.domain), '^www\.', '') as domain, s.check_id, s.domain_type
    from check_sources s join sc on sc.check_id = s.check_id
  )
  select src.domain,
         case when bool_or(src.domain = any (own.d) or exists (select 1 from unnest(own.d) o where src.domain like '%.' || o))
              then 'you'
              else coalesce(max(src.domain_type), max(dt.type), 'other') end,
         count(*), count(distinct src.check_id), (select count(*) from sc),
         bool_or(src.domain = any (own.d) or exists (select 1 from unnest(own.d) o where src.domain like '%.' || o))
  from src cross join own
  left join domain_types dt on dt.domain = src.domain
  group by src.domain
  order by count(*) desc, src.domain
  limit p_limit
$$;

create or replace function metrics_sources_types(p_project uuid, p_days int default 30, p_engine text default null)
returns table (domain_type text, retrievals bigint, domains bigint)
language sql stable security definer set search_path = public as $$
  select t, sum(retrievals)::bigint, count(*)::bigint from (
    select case when bool_or(src.domain = any (own.d) or exists (select 1 from unnest(own.d) o where src.domain like '%.' || o))
                then 'you' else coalesce(max(src.domain_type), max(dt.type), 'other') end as t,
           count(*) as retrievals
    from (
      select regexp_replace(lower(s.domain), '^www\.', '') as domain, s.domain_type
      from check_sources s join metrics_scope(p_project, p_days, p_engine, 0) sc on sc.check_id = s.check_id
    ) src
    cross join (select metrics_own_domains(p_project) as d) own
    left join domain_types dt on dt.domain = src.domain
    group by src.domain
  ) x group by t order by 2 desc
$$;

create or replace function metrics_sources_urls(p_project uuid, p_days int default 30, p_engine text default null, p_limit int default 100)
returns table (url text, title text, domain text, url_type text, retrievals bigint, answers_citing bigint)
language sql stable security definer set search_path = public as $$
  select s.url, max(s.title), regexp_replace(lower(max(s.domain)), '^www\.', ''), max(s.url_type),
         count(*), count(distinct s.check_id)
  from check_sources s join metrics_scope(p_project, p_days, p_engine, 0) sc on sc.check_id = s.check_id
  group by s.url
  order by count(*) desc, s.url
  limit p_limit
$$;

-- Gap analysis: domains cited in answers where another brand appears and yours does not.
create or replace function metrics_sources_gap(p_project uuid, p_days int default 30, p_engine text default null, p_limit int default 50)
returns table (domain text, domain_type text, gap_answers bigint, competitors text[])
language sql stable security definer set search_path = public as $$
  with sc as (select * from metrics_scope(p_project, p_days, p_engine, 0)),
  own as (select metrics_own_domains(p_project) as d),
  gap_checks as (
    select sc.check_id from sc
    where exists (select 1 from check_brands cb join brands b on b.id = cb.brand_id
                  where cb.check_id = sc.check_id and b.kind <> 'own')
      and not exists (select 1 from check_brands cb join brands b on b.id = cb.brand_id
                      where cb.check_id = sc.check_id and b.kind = 'own')
      and not exists (select 1 from check_results cr where cr.check_id = sc.check_id and cr.mentioned)
  ),
  src as (
    select regexp_replace(lower(s.domain), '^www\.', '') as domain, s.check_id, s.domain_type
    from check_sources s join gap_checks g on g.check_id = s.check_id
  )
  select src.domain,
         coalesce(max(src.domain_type), max(dt.type), 'other'),
         count(distinct src.check_id),
         (select coalesce(array_agg(n order by cnt desc, n), '{}') from (
            select b.name as n, count(distinct cb.check_id) as cnt
            from check_brands cb join brands b on b.id = cb.brand_id and b.kind <> 'own'
            where cb.check_id in (select s2.check_id from src s2 where s2.domain = src.domain)
            group by b.name order by cnt desc, b.name limit 5) top)
  from src cross join own
  left join domain_types dt on dt.domain = src.domain
  where not (src.domain = any (own.d) or exists (select 1 from unnest(own.d) o where src.domain like '%.' || o))
  group by src.domain
  order by count(distinct src.check_id) desc, src.domain
  limit p_limit
$$;

-- ---------------------------------------------------------------------------
-- Chats
-- ---------------------------------------------------------------------------
create or replace function metrics_chats_stats(p_project uuid, p_days int default 30, p_engine text default null)
returns table (total_answers bigint, answers_mentioned bigint, answers_web_search bigint, avg_sources numeric)
language sql stable security definer set search_path = public as $$
  select count(*),
         count(*) filter (where coalesce(cr.mentioned, false)),
         count(*) filter (where c.web_search),
         coalesce(round(avg((select count(*) from check_sources s where s.check_id = sc.check_id)), 1), 0)
  from metrics_scope(p_project, p_days, p_engine, 0) sc
  join checks c on c.id = sc.check_id
  left join check_results cr on cr.check_id = sc.check_id
$$;

create or replace function metrics_chats_list(
  p_project uuid, p_days int default 30, p_engine text default null,
  p_prompt uuid default null, p_mentioned boolean default null,
  p_limit int default 25, p_offset int default 0
) returns table (
  check_id uuid, prompt_id uuid, prompt_text text, engine_id text, run_at timestamptz,
  mentioned boolean, answer_position int, source_count bigint, web_search boolean, brands jsonb, total_count bigint
)
language sql stable security definer set search_path = public as $$
  with rows as (
    select sc.check_id, sc.prompt_id, p.text as prompt_text, sc.engine_id, sc.run_at,
           coalesce(cr.mentioned, false) as mentioned, cr.position as answer_position, c.web_search
    from metrics_scope(p_project, p_days, p_engine, 0) sc
    join checks c on c.id = sc.check_id
    join prompts p on p.id = sc.prompt_id
    left join check_results cr on cr.check_id = sc.check_id
    where (p_prompt is null or sc.prompt_id = p_prompt)
      and (p_mentioned is null or coalesce(cr.mentioned, false) = p_mentioned)
  )
  select r.check_id, r.prompt_id, r.prompt_text, r.engine_id, r.run_at, r.mentioned, r.answer_position,
         (select count(*) from check_sources s where s.check_id = r.check_id),
         r.web_search,
         coalesce((select jsonb_agg(jsonb_build_object('name', b.name, 'domain', b.domain, 'kind', b.kind) order by cb.position nulls last, b.name)
                   from check_brands cb join brands b on b.id = cb.brand_id where cb.check_id = r.check_id), '[]'::jsonb),
         count(*) over ()
  from rows r
  order by r.run_at desc, r.check_id
  limit p_limit offset p_offset
$$;

-- Full detail of one answer for the drawer.
create or replace function metrics_chat_detail(p_check uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_project uuid; v_out jsonb;
begin
  select p.project_id into v_project from checks c join prompts p on p.id = c.prompt_id where c.id = p_check;
  if v_project is null or not metrics_allowed(v_project) then return null; end if;
  select jsonb_build_object(
    'check_id', c.id, 'prompt_text', p.text, 'engine_id', c.engine_id, 'run_at', c.run_at,
    'model', c.model, 'web_search', c.web_search,
    'text', c.raw_response ->> 'text',
    'search_queries', coalesce(c.search_queries, '[]'::jsonb),
    'mentioned', coalesce(cr.mentioned, false), 'position', cr.position,
    'sources', coalesce((select jsonb_agg(jsonb_build_object('url', s.url, 'domain', s.domain, 'title', s.title,
                          'url_type', s.url_type, 'domain_type', s.domain_type) order by s.position nulls last, s.created_at)
                         from check_sources s where s.check_id = c.id), '[]'::jsonb),
    'brands', coalesce((select jsonb_agg(jsonb_build_object('name', b.name, 'domain', b.domain, 'kind', b.kind,
                          'position', cb.position, 'sentiment', cb.sentiment, 'mentions', cb.mentions, 'snippet', cb.snippet)
                          order by cb.position nulls last, b.name)
                        from check_brands cb join brands b on b.id = cb.brand_id where cb.check_id = c.id), '[]'::jsonb)
  ) into v_out
  from checks c join prompts p on p.id = c.prompt_id left join check_results cr on cr.check_id = c.id
  where c.id = p_check;
  return v_out;
end $$;

revoke all on function metrics_allowed(uuid), metrics_scope(uuid, int, text, int), metrics_own_domains(uuid),
  metrics_ranking(uuid, int, text), metrics_sources_domains(uuid, int, text, int), metrics_sources_types(uuid, int, text),
  metrics_sources_urls(uuid, int, text, int), metrics_sources_gap(uuid, int, text, int), metrics_chats_stats(uuid, int, text),
  metrics_chats_list(uuid, int, text, uuid, boolean, int, int), metrics_chat_detail(uuid) from public, anon;
grant execute on function metrics_allowed(uuid), metrics_scope(uuid, int, text, int), metrics_own_domains(uuid),
  metrics_ranking(uuid, int, text), metrics_sources_domains(uuid, int, text, int), metrics_sources_types(uuid, int, text),
  metrics_sources_urls(uuid, int, text, int), metrics_sources_gap(uuid, int, text, int), metrics_chats_stats(uuid, int, text),
  metrics_chats_list(uuid, int, text, uuid, boolean, int, int), metrics_chat_detail(uuid) to authenticated, service_role;

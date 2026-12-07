-- Brand page scope. Idempotent: safe to run twice. Apply BEFORE deploying the build that reads
-- projects.brand_paths (the app selects the column, so an older database makes those reads fail).
--
-- A brand is normally a whole site (acme.com), but a sub-brand can live inside a parent site
-- (vipbags.com/caprese) or a marketplace. brand_paths holds the page prefixes that are the brand,
-- e.g. {'/caprese'}. Empty (the default) means the whole host, exactly as before.
--
-- When it is set, only URLs under those paths (and the alias domains, which stay whole-site) count as
-- "you". The parent host as a whole does not, so another brand on the same site is not counted as yours.
--
--  1. projects.brand_paths with a shape check.
--  2. Pure helpers: metrics_url_key, metrics_own_prefix_of.
--  3. metrics_own_domains stops returning the primary host for a scoped brand; metrics_own_prefixes
--     returns the scoped "host/path" keys.
--  4. metrics_sources_domains / _types / _gap decide ownership per URL, and list a scoped brand's pages
--     as their own "host/path" row instead of folding them into the parent domain.
--  5. get_project_citation_leaderboard keys a scoped brand's citations as "host/path".
--  Whole-site brands (brand_paths = '{}') take the same code paths and get the same results as before.

-- ── 1. Column ───────────────────────────────────────────────────────────────
create or replace function brand_paths_valid(p text[]) returns boolean
language sql immutable as $$
  select coalesce(array_length(p, 1), 0) <= 10
     and coalesce((select bool_and(x ~ '^/[a-z0-9._~%!$&''()*+,;=:@/-]*[a-z0-9._~%!$&''()*+,;=:@-]$' and char_length(x) <= 120)
                     from unnest(p) as x), true)
$$;

alter table projects add column if not exists brand_paths text[] not null default '{}';
alter table projects drop constraint if exists projects_brand_paths_valid;
alter table projects add constraint projects_brand_paths_valid check (brand_paths_valid(brand_paths));

-- ── 2. Pure helpers ─────────────────────────────────────────────────────────
-- "https://www.VIPBags.com/Caprese/?a=1#x" -> "vipbags.com/caprese"
create or replace function metrics_url_key(u text) returns text
language sql immutable as $$
  select regexp_replace(
           regexp_replace(
             regexp_replace(lower(coalesce(u, '')), '^[a-z][a-z0-9+.-]*://(www\d?\.)?', ''),
             '[?#].*$', ''),
           '/+$', '')
$$;

-- The scoped key ("vipbags.com/caprese") that covers this URL, or null. A prefix covers itself and
-- anything below it on a path boundary: "/caprese" covers "/caprese/bags", not "/capresexyz".
create or replace function metrics_own_prefix_of(own_p text[], u text) returns text
language sql immutable as $$
  select p from unnest(coalesce(own_p, '{}')) as p
   where metrics_url_key(u) = p or left(metrics_url_key(u), length(p) + 1) = p || '/'
   limit 1
$$;

revoke all on function metrics_url_key(text), metrics_own_prefix_of(text[], text) from public, anon;
grant execute on function metrics_url_key(text), metrics_own_prefix_of(text[], text) to authenticated, service_role;

-- ── 3. Own domains / own prefixes ───────────────────────────────────────────
-- Whole-site brand: the project domain and its aliases (as before). Scoped brand: aliases only; the
-- project domain is represented by metrics_own_prefixes instead.
create or replace function metrics_own_domains(p_project uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct d), '{}') from (
    select regexp_replace(regexp_replace(lower(pr.domain), '^https?://(www\.)?', ''), '[/?#].*$', '') as d
      from projects pr
     where pr.id = p_project and pr.domain is not null and coalesce(array_length(pr.brand_paths, 1), 0) = 0
    union
    select regexp_replace(regexp_replace(lower(a.domain), '^https?://(www\.)?', ''), '[/?#].*$', '')
      from project_domain_aliases a where a.project_id = p_project
  ) s where d <> ''
$$;

create or replace function metrics_own_prefixes(p_project uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct h.host || bp), '{}')
    from (select regexp_replace(regexp_replace(lower(pr.domain), '^https?://(www\.)?', ''), '[/?#].*$', '') as host, pr.brand_paths
            from projects pr where pr.id = p_project and pr.domain is not null) h
   cross join lateral unnest(h.brand_paths) as bp
   where h.host <> ''
$$;

revoke all on function metrics_own_prefixes(uuid) from public, anon, authenticated;
grant execute on function metrics_own_prefixes(uuid) to service_role;

-- ── 4. Sources ──────────────────────────────────────────────────────────────
create or replace function metrics_sources_domains(p_project uuid, p_days int default 30, p_engine text default null, p_limit int default 100)
returns table (domain text, domain_type text, retrievals bigint, answers_citing bigint, total_answers bigint, is_own boolean)
language sql stable security definer set search_path = public as $$
  with sc as (select * from metrics_scope(p_project, p_days, p_engine, 0)),
  own as (select metrics_own_domains(p_project) as d, metrics_own_prefixes(p_project) as p),
  keyed as (
    select src.host, src.check_id, src.domain_type,
           coalesce(metrics_own_prefix_of(own.p, src.url), src.host) as dkey,
           (src.host = any (own.d)
              or exists (select 1 from unnest(own.d) o where src.host like '%.' || o)
              or metrics_own_prefix_of(own.p, src.url) is not null) as is_own
    from (
      select regexp_replace(lower(s.domain), '^www\.', '') as host, s.check_id, s.domain_type, s.url
      from check_sources s join sc on sc.check_id = s.check_id
    ) src
    cross join own
  )
  select k.dkey,
         case when bool_or(k.is_own) then 'you' else coalesce(max(k.domain_type), max(dt.type), 'other') end,
         count(*), count(distinct k.check_id), (select count(*) from sc),
         bool_or(k.is_own)
  from keyed k
  left join domain_types dt on dt.domain = k.host
  group by k.dkey
  order by count(*) desc, k.dkey
  limit p_limit
$$;

create or replace function metrics_sources_types(p_project uuid, p_days int default 30, p_engine text default null)
returns table (domain_type text, retrievals bigint, domains bigint)
language sql stable security definer set search_path = public as $$
  with own as (select metrics_own_domains(p_project) as d, metrics_own_prefixes(p_project) as p),
  keyed as (
    select src.host, src.domain_type,
           coalesce(metrics_own_prefix_of(own.p, src.url), src.host) as dkey,
           (src.host = any (own.d)
              or exists (select 1 from unnest(own.d) o where src.host like '%.' || o)
              or metrics_own_prefix_of(own.p, src.url) is not null) as is_own
    from (
      select regexp_replace(lower(s.domain), '^www\.', '') as host, s.domain_type, s.url
      from check_sources s join metrics_scope(p_project, p_days, p_engine, 0) sc on sc.check_id = s.check_id
    ) src
    cross join own
  )
  select t, sum(retrievals)::bigint, count(*)::bigint from (
    select case when bool_or(k.is_own) then 'you' else coalesce(max(k.domain_type), max(dt.type), 'other') end as t,
           count(*) as retrievals
    from keyed k
    left join domain_types dt on dt.domain = k.host
    group by k.dkey
  ) x group by t order by 2 desc
$$;

-- Gap analysis: domains cited in answers where another brand appears and yours does not.
create or replace function metrics_sources_gap(p_project uuid, p_days int default 30, p_engine text default null, p_limit int default 50)
returns table (domain text, domain_type text, gap_answers bigint, competitors text[])
language sql stable security definer set search_path = public as $$
  with sc as (select * from metrics_scope(p_project, p_days, p_engine, 0)),
  own as (select metrics_own_domains(p_project) as d, metrics_own_prefixes(p_project) as p),
  gap_checks as (
    select sc.check_id from sc
    where exists (select 1 from check_brands cb join brands b on b.id = cb.brand_id
                  where cb.check_id = sc.check_id and b.kind <> 'own')
      and not exists (select 1 from check_brands cb join brands b on b.id = cb.brand_id
                      where cb.check_id = sc.check_id and b.kind = 'own')
      and not exists (select 1 from check_results cr where cr.check_id = sc.check_id and cr.mentioned)
  ),
  src as (
    select regexp_replace(lower(s.domain), '^www\.', '') as domain, s.check_id, s.domain_type, s.url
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
  where not (src.domain = any (own.d)
             or exists (select 1 from unnest(own.d) o where src.domain like '%.' || o)
             or metrics_own_prefix_of(own.p, src.url) is not null)
  group by src.domain
  order by count(distinct src.check_id) desc, src.domain
  limit p_limit
$$;

-- ── 5. Citation leaderboard ─────────────────────────────────────────────────
-- Same shape as before. For a scoped brand, citations under its pages are keyed "host/path" so the
-- app can tell them from the parent site's other pages; every other citation is keyed by host.
create or replace function get_project_citation_leaderboard(target_project_id uuid, window_days int default 30, limit_n int default 10)
returns table (domain text, citations bigint)
language sql
stable
as $$
  with own as (
    select coalesce(array_agg(h.host || bp), '{}') as p
      from (select regexp_replace(regexp_replace(lower(pr.domain), '^https?://(www\.)?', ''), '[/?#].*$', '') as host, pr.brand_paths
              from projects pr where pr.id = target_project_id and pr.domain is not null) h
     cross join lateral unnest(h.brand_paths) as bp
  )
  select
    coalesce(
      metrics_own_prefix_of(own.p, cit ->> 'url'),
      regexp_replace(regexp_replace(lower(cit ->> 'url'), '^https?://(www\.)?', ''), '/.*$', '')
    ) as domain,
    count(*) as citations
  from check_results cr
  join checks c on c.id = cr.check_id
  join prompts p on p.id = c.prompt_id
  cross join lateral jsonb_array_elements(cr.citations) as cit
  cross join own
  where p.project_id = target_project_id
    and c.run_at >= now() - (window_days || ' days')::interval
    and coalesce(cit ->> 'url', '') <> ''
  group by 1
  order by citations desc
  limit limit_n;
$$;

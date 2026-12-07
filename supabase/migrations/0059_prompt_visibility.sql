-- Per prompt and engine: how many successful answers there were and in how many of
-- them the project's own brand was mentioned. Feeds the topic-by-tag matrix on the
-- Ranking page. Membership is checked inside metrics_scope, so every caller inherits it.

create or replace function metrics_prompt_visibility(p_project uuid, p_days int default 30, p_engine text default null)
returns table (prompt_id uuid, engine_id text, total_answers bigint, answers_mentioned bigint)
language sql stable security definer set search_path = public as $$
  with sc as (select * from metrics_scope(p_project, p_days, p_engine, 0)),
  own as (select id from brands where project_id = p_project and kind = 'own'),
  hit as (
    select distinct cb.check_id
    from check_brands cb join sc on sc.check_id = cb.check_id
    where cb.brand_id in (select id from own)
  )
  select sc.prompt_id, sc.engine_id,
         count(*)::bigint,
         count(*) filter (where hit.check_id is not null)::bigint
  from sc left join hit on hit.check_id = sc.check_id
  group by sc.prompt_id, sc.engine_id
$$;

revoke all on function metrics_prompt_visibility(uuid, int, text) from public, anon;
grant execute on function metrics_prompt_visibility(uuid, int, text) to authenticated, service_role;

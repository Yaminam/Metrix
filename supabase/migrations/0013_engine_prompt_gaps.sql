-- Per (engine, prompt) mention rate — the granularity Opportunities and the
-- engine breakdown don't have on their own (Opportunities is prompt-level
-- across all engines combined; engine breakdown is engine-level across all
-- prompts combined). This is what lets Recommendations point at specific
-- "you're invisible on THIS prompt, on THIS engine" gaps.

create or replace function get_project_engine_prompt_gaps(target_project_id uuid, window_days int default 30)
returns table (engine_id text, prompt_id uuid, prompt_text text, mentions bigint, sample_size bigint)
language sql
stable
as $$
  select
    c.engine_id,
    p.id,
    p.text,
    count(*) filter (where cr.mentioned) as mentions,
    count(*) as sample_size
  from check_results cr
  join checks c on c.id = cr.check_id
  join prompts p on p.id = c.prompt_id
  where p.project_id = target_project_id
    and c.run_at >= now() - (window_days || ' days')::interval
  group by c.engine_id, p.id, p.text
  order by c.engine_id, (count(*) filter (where cr.mentioned))::numeric / nullif(count(*), 0) asc;
$$;

grant execute on function get_project_engine_prompt_gaps(uuid, int) to authenticated;

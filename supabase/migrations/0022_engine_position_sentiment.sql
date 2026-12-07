-- Adds avg_position and dominant_sentiment per engine to the "Visibility per
-- AI platform" breakdown, matching what get_project_prompt_metrics already
-- computes per-prompt (same aggregation pattern, grouped by engine instead).
-- Return columns are changing, so the function must be dropped first —
-- Postgres won't let CREATE OR REPLACE alter a function's return shape.

drop function if exists get_project_engine_breakdown(uuid, int);

create function get_project_engine_breakdown(target_project_id uuid, window_days int default 30)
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
    mode() within group (order by cr.sentiment) as dominant_sentiment
  from check_results cr
  join checks c on c.id = cr.check_id
  join prompts p on p.id = c.prompt_id
  where p.project_id = target_project_id
    and c.run_at >= now() - (window_days || ' days')::interval
  group by c.engine_id
  order by visibility_rate desc;
$$;

grant execute on function get_project_engine_breakdown(uuid, int) to authenticated;

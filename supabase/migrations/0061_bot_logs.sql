-- AI crawler analytics from uploaded server / CDN log files.
--
-- The customer uploads an access log; the app reads it once, in a stream, and keeps ONLY
-- counts per day, crawler, page path and response class. No IP addresses, referrers,
-- query strings or raw lines are stored. Members read their own brands' rows; writes are
-- service-role only, after an authorization check in the upload route. Rolling 90-day
-- retention via bot_logs_cleanup().

create table if not exists bot_log_uploads (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  org_id uuid not null references orgs(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  filename text not null check (char_length(filename) between 1 and 120),
  format text not null check (format in ('combined', 'cloudflare', 'json', 'csv', 'mixed', 'unknown')),
  lines_total integer not null default 0 check (lines_total >= 0),
  lines_matched integer not null default 0 check (lines_matched >= 0),
  period_from date,
  period_to date,
  created_at timestamptz not null default now()
);

create index if not exists bot_log_uploads_project_idx on bot_log_uploads (project_id, created_at desc);

create table if not exists bot_hits_daily (
  upload_id uuid not null references bot_log_uploads(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  day date not null,
  bot text not null check (char_length(bot) between 1 and 40),
  category text not null check (category in ('training', 'search', 'user-action', 'other-ai')),
  path text not null check (char_length(path) between 1 and 300),
  status_class smallint not null check (status_class in (2, 3, 4, 5)),
  hits integer not null check (hits > 0),
  primary key (upload_id, day, bot, path, status_class)
);

create index if not exists bot_hits_daily_project_day_idx on bot_hits_daily (project_id, day);

alter table bot_log_uploads enable row level security;
alter table bot_hits_daily enable row level security;

drop policy if exists "bot_log_uploads_select_members" on bot_log_uploads;
create policy "bot_log_uploads_select_members" on bot_log_uploads
  for select using (is_org_member(org_id));

drop policy if exists "bot_hits_daily_select_members" on bot_hits_daily;
create policy "bot_hits_daily_select_members" on bot_hits_daily
  for select using (is_org_member(org_id_for_project(project_id)));

-- No insert/update/delete policies: clients cannot write.
revoke all on bot_log_uploads from anon, authenticated;
revoke all on bot_hits_daily from anon, authenticated;
grant select on bot_log_uploads to authenticated;
grant select on bot_hits_daily to authenticated;

-- One call for the whole page. The window ends on the newest day with data (a log is often
-- uploaded weeks after the period it covers) and starts p_days earlier.
create or replace function metrics_bot_summary(p_project uuid, p_days int default 30)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_end date;
  v_start date;
  v_prev_start date;
  v_days int := greatest(1, least(coalesce(p_days, 30), 90));
  v_out jsonb;
begin
  if not metrics_allowed(p_project) then return null; end if;
  select max(day) into v_end from bot_hits_daily where project_id = p_project;
  if v_end is null then return jsonb_build_object('empty', true); end if;
  v_start := v_end - (v_days - 1);
  v_prev_start := v_start - v_days;

  select jsonb_build_object(
    'empty', false,
    'period_from', v_start,
    'period_to', v_end,
    'days', v_days,
    'totals', (
      select jsonb_build_object(
        'hits', coalesce(sum(hits), 0),
        'bots', count(distinct bot),
        'paths', count(distinct path),
        'error_hits', coalesce(sum(hits) filter (where status_class >= 4), 0))
      from bot_hits_daily where project_id = p_project and day between v_start and v_end),
    'by_bot', coalesce((
      select jsonb_agg(row_to_json(t) order by t.hits desc) from (
        select cur.bot, cur.category, cur.hits, cur.error_hits, cur.last_day,
               coalesce(prv.hits, 0) as prev_hits
        from (select bot, min(category) as category, sum(hits)::bigint as hits,
                     coalesce(sum(hits) filter (where status_class >= 4), 0)::bigint as error_hits,
                     max(day) as last_day
              from bot_hits_daily where project_id = p_project and day between v_start and v_end group by bot) cur
        left join (select bot, sum(hits)::bigint as hits from bot_hits_daily
                   where project_id = p_project and day between v_prev_start and v_start - 1 group by bot) prv using (bot)
      ) t), '[]'::jsonb),
    'by_day', coalesce((
      select jsonb_agg(row_to_json(t) order by t.day) from (
        select day, sum(hits)::bigint as hits from bot_hits_daily
        where project_id = p_project and day between v_start and v_end group by day) t), '[]'::jsonb),
    'by_category', coalesce((
      select jsonb_agg(row_to_json(t) order by t.hits desc) from (
        select category, sum(hits)::bigint as hits from bot_hits_daily
        where project_id = p_project and day between v_start and v_end group by category) t), '[]'::jsonb),
    'top_paths', coalesce((
      select jsonb_agg(row_to_json(t) order by t.hits desc) from (
        select path, sum(hits)::bigint as hits,
               coalesce(sum(hits) filter (where status_class = 2), 0)::bigint as s2,
               coalesce(sum(hits) filter (where status_class = 3), 0)::bigint as s3,
               coalesce(sum(hits) filter (where status_class = 4), 0)::bigint as s4,
               coalesce(sum(hits) filter (where status_class = 5), 0)::bigint as s5,
               count(distinct bot)::int as bots
        from bot_hits_daily where project_id = p_project and day between v_start and v_end
        group by path order by sum(hits) desc limit 50) t), '[]'::jsonb),
    'erroring_paths', coalesce((
      select jsonb_agg(row_to_json(t) order by t.error_hits desc) from (
        select path, sum(hits)::bigint as hits,
               sum(hits) filter (where status_class >= 4)::bigint as error_hits
        from bot_hits_daily where project_id = p_project and day between v_start and v_end
        group by path
        having sum(hits) >= 5 and sum(hits) filter (where status_class >= 4) * 10 >= sum(hits) * 3
        order by sum(hits) filter (where status_class >= 4) desc limit 20) t), '[]'::jsonb),
    'crawled_paths', coalesce((
      select jsonb_agg(path) from (
        select path from bot_hits_daily where project_id = p_project and day between v_start and v_end
        group by path order by sum(hits) desc limit 500) t), '[]'::jsonb),
    'uploads', (select count(*) from bot_log_uploads where project_id = p_project)
  ) into v_out;
  return v_out;
end;
$$;

revoke all on function metrics_bot_summary(uuid, int) from public, anon;
grant execute on function metrics_bot_summary(uuid, int) to authenticated, service_role;

-- Rolling 90-day retention. Run from the housekeeping job (see docs/deploy-env.md).
create or replace function bot_logs_cleanup()
returns void
language sql
security definer
set search_path = public
as $$
  delete from bot_hits_daily where day < current_date - 90;
  delete from bot_log_uploads u
   where u.created_at < now() - interval '90 days'
      or (u.created_at < now() - interval '1 day'
          and not exists (select 1 from bot_hits_daily h where h.upload_id = u.id));
$$;

revoke all on function bot_logs_cleanup() from public, anon, authenticated;
grant execute on function bot_logs_cleanup() to service_role;

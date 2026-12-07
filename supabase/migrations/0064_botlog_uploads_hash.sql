-- Bot-log uploads: safer storage semantics and one atomic save. Idempotent.
--
--  1. content_sha256 on bot_log_uploads: the SHA-256 of the decompressed file. The same file
--     cannot be counted twice (it is refused as a duplicate). DIFFERENT files simply add, so two
--     web servers, rotated logs, or a few stray lines from a neighbouring day never wipe
--     anything (the earlier "replace overlapping days" rule did, and raced with itself).
--  2. bot_logs_save_upload(): the upload row and its counts are written in ONE transaction,
--     under a per-project advisory lock, service role only. It checks that the project belongs
--     to the org the caller was authorised for, and validates the rows again.
--  3. metrics_bot_summary(): the "(other)" bucket (pages folded together because a log had too
--     many distinct paths) is no longer shown as a page. It comes back as other_hits, and
--     crawled_paths now carries {path, hits} so the crawl-vs-cite panel can use all 500 paths.

-- ── 1. content hash ─────────────────────────────────────────────────────────
alter table bot_log_uploads add column if not exists content_sha256 text;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'bot_log_uploads_sha_format') then
    alter table bot_log_uploads
      add constraint bot_log_uploads_sha_format check (content_sha256 is null or content_sha256 ~ '^[0-9a-f]{64}$');
  end if;
end $$;

create unique index if not exists bot_log_uploads_project_sha_key
  on bot_log_uploads (project_id, content_sha256) where content_sha256 is not null;

-- ── 2. atomic save ──────────────────────────────────────────────────────────
create or replace function bot_logs_save_upload(
  p_project uuid,
  p_org uuid,
  p_user uuid,
  p_filename text,
  p_format text,
  p_lines_total integer,
  p_lines_matched integer,
  p_period_from date,
  p_period_to date,
  p_sha text,
  p_rows jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_count integer;
begin
  if p_sha is null or p_sha !~ '^[0-9a-f]{64}$' then
    raise exception 'bad_hash' using errcode = '22023';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'bad_rows' using errcode = '22023';
  end if;
  v_count := jsonb_array_length(p_rows);
  if v_count = 0 or v_count > 100000 then
    raise exception 'bad_row_count' using errcode = '22023';
  end if;

  -- The caller was authorised for (org, project); make sure the two belong together.
  if not exists (select 1 from projects where id = p_project and org_id = p_org) then
    raise exception 'project_mismatch' using errcode = '42501';
  end if;

  -- One writer per project at a time: identical uploads racing each other, or two files
  -- saving together, are serialised. The lock is released at commit.
  perform pg_advisory_xact_lock(hashtextextended('bot_logs:' || p_project::text, 0));

  select id into v_id from bot_log_uploads where project_id = p_project and content_sha256 = p_sha;
  if v_id is not null then
    return jsonb_build_object('status', 'duplicate', 'upload_id', v_id);
  end if;

  -- No row may be dated outside the window the app accepts (also keeps forged dates out).
  if exists (
    select 1 from jsonb_to_recordset(p_rows) as r(day date)
    where r.day < current_date - 401 or r.day > current_date + 1
  ) then
    raise exception 'row_out_of_range' using errcode = '22008';
  end if;

  insert into bot_log_uploads (project_id, org_id, user_id, filename, format, lines_total, lines_matched, period_from, period_to, content_sha256)
  values (p_project, p_org, p_user, p_filename, p_format, p_lines_total, p_lines_matched, p_period_from, p_period_to, p_sha)
  returning id into v_id;

  insert into bot_hits_daily (upload_id, project_id, day, bot, category, path, status_class, hits)
  select v_id, p_project, r.day, r.bot, r.category, r.path, r.status_class, r.hits
  from jsonb_to_recordset(p_rows) as r(day date, bot text, category text, path text, status_class smallint, hits integer);

  return jsonb_build_object('status', 'saved', 'upload_id', v_id, 'rows', v_count);
end;
$$;

revoke all on function bot_logs_save_upload(uuid, uuid, uuid, text, text, integer, integer, date, date, text, jsonb) from public, anon, authenticated;
grant execute on function bot_logs_save_upload(uuid, uuid, uuid, text, text, integer, integer, date, date, text, jsonb) to service_role;

-- ── 3. summary: "(other)" is a footnote, crawled_paths carries hits ─────────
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
        'paths', count(distinct path) filter (where path <> '(other)'),
        'error_hits', coalesce(sum(hits) filter (where status_class >= 4), 0))
      from bot_hits_daily where project_id = p_project and day between v_start and v_end),
    'other_hits', (
      select coalesce(sum(hits), 0)::bigint from bot_hits_daily
      where project_id = p_project and day between v_start and v_end and path = '(other)'),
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
        from bot_hits_daily where project_id = p_project and day between v_start and v_end and path <> '(other)'
        group by path order by sum(hits) desc limit 50) t), '[]'::jsonb),
    'erroring_paths', coalesce((
      select jsonb_agg(row_to_json(t) order by t.error_hits desc) from (
        select path, sum(hits)::bigint as hits,
               sum(hits) filter (where status_class >= 4)::bigint as error_hits
        from bot_hits_daily where project_id = p_project and day between v_start and v_end and path <> '(other)'
        group by path
        having sum(hits) >= 5 and sum(hits) filter (where status_class >= 4) * 10 >= sum(hits) * 3
        order by sum(hits) filter (where status_class >= 4) desc limit 20) t), '[]'::jsonb),
    'crawled_paths', coalesce((
      select jsonb_agg(jsonb_build_object('path', path, 'hits', hits) order by hits desc) from (
        select path, sum(hits)::bigint as hits from bot_hits_daily
        where project_id = p_project and day between v_start and v_end and path <> '(other)'
        group by path order by sum(hits) desc limit 500) t), '[]'::jsonb),
    'uploads', (select count(*) from bot_log_uploads where project_id = p_project)
  ) into v_out;
  return v_out;
end;
$$;

revoke all on function metrics_bot_summary(uuid, int) from public, anon;
grant execute on function metrics_bot_summary(uuid, int) to authenticated, service_role;

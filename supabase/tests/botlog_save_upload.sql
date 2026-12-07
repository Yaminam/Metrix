-- Assertions for migration 0064 (bot log uploads). LOCAL database only:
--   psql vos_fresh -v ON_ERROR_STOP=1 -f supabase/tests/botlog_save_upload.sql      (run from the repo root)
-- One transaction, rolled back at the end. Dates are relative to today so it passes on any day.
\set ON_ERROR_STOP on
begin;

create schema t;
grant usage on schema t to authenticated, anon, service_role;

create function t.ok(c boolean, name text) returns void language plpgsql as $$
begin
  if c is not true then raise exception 'FAIL: %', name; end if;
  raise notice 'PASS: %', name;
end $$;

-- Runs one statement as a signed-in user. 'ok:<rows>' or the SQLSTATE.
create function t.as_user(u uuid, q text) returns text language plpgsql as $$
declare n bigint; r text;
begin
  perform set_config('request.jwt.claim.sub', u::text, true);
  execute 'set local role authenticated';
  begin
    execute q; get diagnostics n = row_count; r := 'ok:' || n;
  exception when others then r := sqlstate;
  end;
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true);
  return r;
end $$;

create function t.as_anon(q text) returns text language plpgsql as $$
declare r text;
begin
  execute 'set local role anon';
  begin execute q; r := 'ok'; exception when others then r := sqlstate; end;
  execute 'reset role';
  return r;
end $$;

-- What a Supabase project grants by default; the migration must not depend on the absence of these.
grant select, insert, update, delete on all tables in schema public to authenticated;

insert into auth.users (id, email) values
  ('60000000-0000-0000-0000-000000000001', 'member@test.local'),
  ('60000000-0000-0000-0000-000000000002', 'stranger@test.local');
insert into orgs (id, name, slug, plan, trial_credits_blocked) values
  ('61000000-0000-0000-0000-000000000001', 'org one', 'org-one-botlog', 'starter', false),
  ('61000000-0000-0000-0000-000000000002', 'org two', 'org-two-botlog', 'starter', false);
insert into projects (id, org_id, brand_name) values
  ('62000000-0000-0000-0000-000000000001', '61000000-0000-0000-0000-000000000001', 'Brand one'),
  ('62000000-0000-0000-0000-000000000002', '61000000-0000-0000-0000-000000000002', 'Brand two');
insert into org_members (org_id, user_id, role) values ('61000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', 'member');

create function t.sha(n int) returns text language sql as $$ select lpad(to_hex(n), 64, '0') $$;

-- rows_json(day offset, hits): one GPTBot row for /a and one ClaudeBot row for /b.
create function t.rows_json(days_ago int, a_hits int, b_hits int) returns jsonb language sql as $$
  select jsonb_build_array(
    jsonb_build_object('day', (current_date - days_ago)::text, 'bot', 'GPTBot', 'category', 'training', 'path', '/a', 'status_class', 2, 'hits', a_hits),
    jsonb_build_object('day', (current_date - days_ago)::text, 'bot', 'ClaudeBot', 'category', 'training', 'path', '/b', 'status_class', 4, 'hits', b_hits))
$$;

-- ── 1. first save ───────────────────────────────────────────────────────────
do $$
declare r jsonb; p uuid := '62000000-0000-0000-0000-000000000001'; o uuid := '61000000-0000-0000-0000-000000000001'; u uuid := '60000000-0000-0000-0000-000000000001';
begin
  r := bot_logs_save_upload(p, o, u, 'a.log', 'combined', 100, 30, current_date - 3, current_date - 3, t.sha(1), t.rows_json(3, 20, 10));
  perform t.ok(r ->> 'status' = 'saved', 'first upload is saved');
  perform t.ok((select count(*) from bot_log_uploads where project_id = p) = 1, 'one upload row');
  perform t.ok((select sum(hits) from bot_hits_daily where project_id = p) = 30, 'counts stored');
  perform t.ok((select content_sha256 from bot_log_uploads where project_id = p) = t.sha(1), 'hash stored on the upload');
end $$;

-- ── 2. same file again is refused and changes nothing ───────────────────────
do $$
declare r jsonb; p uuid := '62000000-0000-0000-0000-000000000001'; o uuid := '61000000-0000-0000-0000-000000000001'; u uuid := '60000000-0000-0000-0000-000000000001'; before_n bigint; before_h bigint;
begin
  select count(*) into before_n from bot_log_uploads where project_id = p;
  select sum(hits) into before_h from bot_hits_daily where project_id = p;
  r := bot_logs_save_upload(p, o, u, 'a-again.log', 'combined', 100, 30, current_date - 3, current_date - 3, t.sha(1), t.rows_json(3, 20, 10));
  perform t.ok(r ->> 'status' = 'duplicate', 'the same file is reported as a duplicate');
  perform t.ok((select count(*) from bot_log_uploads where project_id = p) = before_n, 'a duplicate adds no upload row');
  perform t.ok((select sum(hits) from bot_hits_daily where project_id = p) = before_h, 'a duplicate adds no counts');
end $$;

-- ── 3. a different file for the SAME day adds; it never replaces ────────────
do $$
declare r jsonb; p uuid := '62000000-0000-0000-0000-000000000001'; o uuid := '61000000-0000-0000-0000-000000000001'; u uuid := '60000000-0000-0000-0000-000000000001';
begin
  r := bot_logs_save_upload(p, o, u, 'server2.log', 'combined', 50, 3, current_date - 3, current_date - 3, t.sha(2), jsonb_build_array(
    jsonb_build_object('day', (current_date - 3)::text, 'bot', 'GPTBot', 'category', 'training', 'path', '/a', 'status_class', 2, 'hits', 2),
    jsonb_build_object('day', (current_date - 3)::text, 'bot', 'GPTBot', 'category', 'training', 'path', '/c', 'status_class', 2, 'hits', 1)));
  perform t.ok(r ->> 'status' = 'saved', 'a different file for the same day is saved');
  perform t.ok((select count(*) from bot_log_uploads where project_id = p) = 2, 'both uploads are kept');
  perform t.ok((select sum(hits) from bot_hits_daily where project_id = p and day = current_date - 3) = 33, 'the earlier day is NOT wiped: 30 + 3 hits');
end $$;

-- a stray line from a neighbouring day cannot wipe that day either
do $$
declare p uuid := '62000000-0000-0000-0000-000000000001'; o uuid := '61000000-0000-0000-0000-000000000001'; u uuid := '60000000-0000-0000-0000-000000000001';
begin
  perform bot_logs_save_upload(p, o, u, 'spill.log', 'combined', 5, 1, current_date - 3, current_date - 3, t.sha(3), jsonb_build_array(
    jsonb_build_object('day', (current_date - 3)::text, 'bot', 'PerplexityBot', 'category', 'search', 'path', '/z', 'status_class', 2, 'hits', 1)));
  perform t.ok((select sum(hits) from bot_hits_daily where project_id = p and day = current_date - 3) = 34, 'a two-line spill-over file leaves the day intact');
end $$;

-- ── 4. validation ───────────────────────────────────────────────────────────
do $$
declare p uuid := '62000000-0000-0000-0000-000000000001'; o uuid := '61000000-0000-0000-0000-000000000001'; u uuid := '60000000-0000-0000-0000-000000000001'; s text;
begin
  begin perform bot_logs_save_upload(p, '61000000-0000-0000-0000-000000000002', u, 'x.log', 'combined', 1, 1, null, null, t.sha(10), t.rows_json(1, 1, 1)); s := 'ok'; exception when others then s := sqlstate; end;
  perform t.ok(s = '42501', 'a project that does not belong to the org is refused (project_mismatch)');
  begin perform bot_logs_save_upload(p, o, u, 'x.log', 'combined', 1, 1, null, null, 'not-a-hash', t.rows_json(1, 1, 1)); s := 'ok'; exception when others then s := sqlstate; end;
  perform t.ok(s = '22023', 'a bad hash is refused');
  begin perform bot_logs_save_upload(p, o, u, 'x.log', 'combined', 1, 1, null, null, t.sha(11), '[]'::jsonb); s := 'ok'; exception when others then s := sqlstate; end;
  perform t.ok(s = '22023', 'an empty row list is refused');
  begin perform bot_logs_save_upload(p, o, u, 'x.log', 'combined', 1, 1, null, null, t.sha(12), t.rows_json(500, 1, 1)); s := 'ok'; exception when others then s := sqlstate; end;
  perform t.ok(s = '22008', 'a row dated 500 days ago is refused');
  begin perform bot_logs_save_upload(p, o, u, 'x.log', 'combined', 1, 1, null, null, t.sha(13), t.rows_json(-30, 1, 1)); s := 'ok'; exception when others then s := sqlstate; end;
  perform t.ok(s = '22008', 'a row dated 30 days in the future is refused');
  perform t.ok((select count(*) from bot_log_uploads where content_sha256 in (t.sha(10), t.sha(11), t.sha(12), t.sha(13))) = 0, 'refused uploads leave no rows behind (single transaction)');
  begin perform bot_logs_save_upload(p, o, u, 'x.log', 'combined', 1, 1, null, null, t.sha(14), jsonb_build_array(jsonb_build_object('day', (current_date - 1)::text, 'bot', 'GPTBot', 'category', 'nonsense', 'path', '/q', 'status_class', 2, 'hits', 1))); s := 'ok'; exception when others then s := sqlstate; end;
  perform t.ok(s = '23514', 'a bad category is refused by the table check');
  perform t.ok((select count(*) from bot_log_uploads where content_sha256 = t.sha(14)) = 0, 'a failed insert rolls the upload row back too');
end $$;

-- ── 5. who may call it ──────────────────────────────────────────────────────
select t.as_user('60000000-0000-0000-0000-000000000001', $$select bot_logs_save_upload('62000000-0000-0000-0000-000000000001', '61000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', 'x.log', 'combined', 1, 1, null, null, repeat('a', 64), '[{"day":"2026-01-01"}]'::jsonb)$$) as member_call \gset
select t.ok(:'member_call' = '42501', 'a signed-in member cannot call the save function');
select t.as_anon($$select bot_logs_save_upload('62000000-0000-0000-0000-000000000001', '61000000-0000-0000-0000-000000000001', null, 'x.log', 'combined', 1, 1, null, null, repeat('a', 64), '[]'::jsonb)$$) as anon_call \gset
select t.ok(:'anon_call' = '42501', 'anon cannot call the save function');
select t.ok(has_function_privilege('service_role', 'bot_logs_save_upload(uuid,uuid,uuid,text,text,integer,integer,date,date,text,jsonb)', 'execute'), 'service_role can call it');

-- ── 6. RLS is unchanged ─────────────────────────────────────────────────────
select t.as_user('60000000-0000-0000-0000-000000000001', $$select 1 from bot_hits_daily where project_id = '62000000-0000-0000-0000-000000000001' having count(*) > 0$$) as member_read \gset
select t.ok(:'member_read' = 'ok:1', 'a member reads their own brand''s counts');
select t.as_user('60000000-0000-0000-0000-000000000002', $$select 1 from bot_hits_daily where project_id = '62000000-0000-0000-0000-000000000001' having count(*) > 0$$) as stranger_read \gset
select t.ok(:'stranger_read' = 'ok:0', 'a stranger sees no counts');
select t.as_user('60000000-0000-0000-0000-000000000001', $$insert into bot_hits_daily (upload_id, project_id, day, bot, category, path, status_class, hits) select id, project_id, current_date, 'GPTBot', 'training', '/x', 2, 1 from bot_log_uploads limit 1$$) as member_write \gset
select t.ok(:'member_write' = '42501', 'a member cannot write counts directly');
select t.as_user('60000000-0000-0000-0000-000000000001', $$update bot_log_uploads set content_sha256 = null$$) as member_update \gset
select t.ok(:'member_update' in ('42501', 'ok:0'), 'a member cannot clear an upload hash');

-- ── 7. the summary: "(other)" is a footnote; crawled_paths carries hits ────
do $$
declare p uuid := '62000000-0000-0000-0000-000000000001'; o uuid := '61000000-0000-0000-0000-000000000001'; u uuid := '60000000-0000-0000-0000-000000000001'; j jsonb;
begin
  perform bot_logs_save_upload(p, o, u, 'other.log', 'combined', 9, 7, current_date - 2, current_date - 2, t.sha(20), jsonb_build_array(
    jsonb_build_object('day', (current_date - 2)::text, 'bot', 'GPTBot', 'category', 'training', 'path', '(other)', 'status_class', 2, 'hits', 7),
    jsonb_build_object('day', (current_date - 2)::text, 'bot', 'GPTBot', 'category', 'training', 'path', '/d', 'status_class', 2, 'hits', 4)));
  perform set_config('request.jwt.claim.sub', '60000000-0000-0000-0000-000000000001', true);
  execute 'set local role authenticated';
  j := metrics_bot_summary(p, 30);
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true);
  perform t.ok((j ->> 'other_hits')::int = 7, 'other_hits reports the folded bucket');
  perform t.ok(not exists (select 1 from jsonb_array_elements(j -> 'top_paths') e where e ->> 'path' = '(other)'), '(other) is not listed as a page');
  perform t.ok((j -> 'totals' ->> 'paths')::int = 5, 'the distinct-pages count excludes (other): /a /b /c /z /d');
  perform t.ok(jsonb_typeof(j -> 'crawled_paths' -> 0) = 'object' and (j -> 'crawled_paths' -> 0 ->> 'hits')::int > 0, 'crawled_paths carries path and hits');
  perform t.ok(not exists (select 1 from jsonb_array_elements(j -> 'crawled_paths') e where e ->> 'path' = '(other)'), '(other) is not a crawled page');
  perform t.ok((j -> 'totals' ->> 'hits')::int = 34 + 11, 'hit totals still include the folded bucket');
end $$;

-- ── 8. cascade and cleanup still work ───────────────────────────────────────
delete from bot_log_uploads where content_sha256 = t.sha(20);
select t.ok((select count(*) from bot_hits_daily where path = '/d') = 0, 'deleting an upload removes its counts (cascade)');

rollback;

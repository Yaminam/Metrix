-- Cookieless, first-party site analytics. Deliberately stores NO identifier:
-- no cookie, no IP address, no user id, no per-visitor hash. Only what a
-- page-view counter needs, so it can run for every visitor without consent
-- (there is no personal data in it). GA4 / Clarity remain opt-in.
create table page_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  event text not null check (event in ('pageview', 'cta_click', 'signup_start')),
  path text not null check (char_length(path) <= 200),
  referrer_host text check (char_length(referrer_host) <= 100),
  country text check (char_length(country) = 2),
  device text check (device in ('mobile', 'tablet', 'desktop')),
  label text check (char_length(label) <= 80)
);
create index page_events_created_idx on page_events (created_at desc);
create index page_events_event_path_idx on page_events (event, path);
alter table page_events enable row level security;

create or replace function staff_page_event_summary(p_days int) returns json
language sql security definer set search_path = public as $$
  with w as (select * from page_events where created_at >= now() - make_interval(days => p_days))
  select json_build_object(
    'views', (select count(*) from w where event = 'pageview'),
    'ctas', (select count(*) from w where event = 'cta_click'),
    'signup_starts', (select count(*) from w where event = 'signup_start'),
    'daily', coalesce((select json_agg(x order by x.day) from (
        select to_char(created_at::date, 'YYYY-MM-DD') as day, count(*) as n from w where event = 'pageview' group by 1) x), '[]'::json),
    'pages', coalesce((select json_agg(x) from (
        select path, count(*) as n from w where event = 'pageview' group by 1 order by 2 desc limit 10) x), '[]'::json),
    'referrers', coalesce((select json_agg(x) from (
        select coalesce(referrer_host, 'Direct') as name, count(*) as n from w where event = 'pageview' group by 1 order by 2 desc limit 8) x), '[]'::json),
    'countries', coalesce((select json_agg(x) from (
        select coalesce(country, 'Unknown') as name, count(*) as n from w where event = 'pageview' group by 1 order by 2 desc limit 8) x), '[]'::json),
    'devices', coalesce((select json_agg(x) from (
        select coalesce(device, 'Unknown') as name, count(*) as n from w where event = 'pageview' group by 1 order by 2 desc) x), '[]'::json),
    'cta_labels', coalesce((select json_agg(x) from (
        select coalesce(label, 'unlabelled') as name, count(*) as n from w where event = 'cta_click' group by 1 order by 2 desc limit 8) x), '[]'::json)
  )
$$;
revoke all on function staff_page_event_summary(int) from public, anon, authenticated;
grant execute on function staff_page_event_summary(int) to service_role;

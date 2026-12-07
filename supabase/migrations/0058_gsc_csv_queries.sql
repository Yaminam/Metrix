-- Search Console queries from an uploaded "Queries" CSV export. No Google account is
-- connected and nothing is fetched from Google: the customer uploads the file, the app
-- keeps the top queries (text, clicks, impressions, position) for prompt ideas and the
-- "Search Console demand" column.
--
-- Members can read their own brand's rows. Writes are service-role only, after an
-- authorization check in the server action. Rolling 90-day retention via gsc_queries_cleanup().

create table if not exists gsc_queries (
  project_id uuid not null references projects(id) on delete cascade,
  query text not null check (char_length(query) between 1 and 200),
  clicks integer not null default 0 check (clicks >= 0),
  impressions integer not null default 0 check (impressions >= 0),
  position numeric(6, 1) not null default 0 check (position >= 0),
  period_days integer not null default 28 check (period_days between 1 and 366),
  period_end date not null default current_date,
  created_at timestamptz not null default now(),
  primary key (project_id, query)
);

create index if not exists gsc_queries_project_impr_idx on gsc_queries (project_id, impressions desc);

alter table gsc_queries enable row level security;

drop policy if exists "gsc_queries_select_members" on gsc_queries;
create policy "gsc_queries_select_members" on gsc_queries
  for select using (is_org_member(org_id_for_project(project_id)));

revoke all on gsc_queries from anon, authenticated;
grant select on gsc_queries to authenticated;

-- Rolling 90-day retention. Run from the housekeeping job (see docs/deploy-env.md).
create or replace function gsc_queries_cleanup()
returns void
language sql
security definer
set search_path = public
as $$
  delete from gsc_queries where created_at < now() - interval '90 days';
$$;

revoke all on function gsc_queries_cleanup() from public, anon, authenticated;
grant execute on function gsc_queries_cleanup() to service_role;

-- In-app AI readiness checks: the last results per brand domain, so the screen
-- loads without re-fetching the customer's site and a score trend can be shown.
-- Members can read their own brands' rows; only the server (service role, after
-- an authorization check in the action) writes them.

create table if not exists readiness_checks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  domain text not null,
  score integer not null check (score between 0 and 100),
  grade text not null,
  report jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists readiness_checks_project_created_idx on readiness_checks (project_id, created_at desc);

alter table readiness_checks enable row level security;

drop policy if exists "readiness_checks_select_members" on readiness_checks;
create policy "readiness_checks_select_members" on readiness_checks
  for select using (is_org_member(org_id_for_project(project_id)));

-- No insert/update/delete policies: clients cannot write. Belt and braces:
revoke all on readiness_checks from anon, authenticated;
grant select on readiness_checks to authenticated;

-- Public, no-login share links for a project's dashboard report. Read only
-- ever through the service-role client (see src/app/api/cron/run-checks for
-- the established precedent: token-gated routes in this codebase do their
-- own authorization in application code, not via RLS), so no RLS policy is
-- needed here beyond enabling it (blocks any accidental anon/authenticated
-- access through PostgREST directly).

create table report_shares (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  org_id uuid not null references orgs(id) on delete cascade,
  token text not null unique,
  window_days int not null default 30,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create index report_shares_project_id_idx on report_shares(project_id);
create index report_shares_token_idx on report_shares(token);

alter table report_shares enable row level security;

create policy "report_shares_select_members" on report_shares
  for select using (is_org_member(org_id));

create policy "report_shares_insert_members" on report_shares
  for insert with check (is_org_member(org_id));

create policy "report_shares_update_members" on report_shares
  for update using (is_org_member(org_id));

-- Per-brand settings page: check frequency (config for a future scheduler —
-- no scheduler exists yet, see Phase 7) and domain aliases (used to widen
-- "own domain" citation matching beyond the single primary domain).

alter table projects add column check_frequency_hours integer;
alter table projects add constraint projects_check_frequency_hours_positive
  check (check_frequency_hours is null or check_frequency_hours > 0);

create table project_domain_aliases (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  domain text not null,
  created_at timestamptz not null default now(),
  unique (project_id, domain)
);

create index project_domain_aliases_project_id_idx on project_domain_aliases(project_id);

alter table project_domain_aliases enable row level security;

create policy "project_domain_aliases_select_members" on project_domain_aliases
  for select using (is_org_member(org_id_for_project(project_id)));

create policy "project_domain_aliases_insert_members" on project_domain_aliases
  for insert with check (is_org_member(org_id_for_project(project_id)));

create policy "project_domain_aliases_delete_members" on project_domain_aliases
  for delete using (is_org_member(org_id_for_project(project_id)));

-- Phase 7 free extras: cached entity facts (Wikipedia, Wikidata) per brand, and a global
-- cache of Google autocomplete suggestions. Both are optional enrichment: nothing in the
-- app depends on a row being present.

-- Entity facts per brand. Members read their own brands' rows; only the server writes
-- them (service role, after an authorization check in the action).
create table if not exists entity_lookups (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  source text not null check (source in ('wikipedia', 'wikidata')),
  query text not null,
  payload jsonb not null,
  fetched_at timestamptz not null default now(),
  unique (project_id, source)
);

create index if not exists entity_lookups_project_idx on entity_lookups (project_id);

alter table entity_lookups enable row level security;

drop policy if exists "entity_lookups_select_members" on entity_lookups;
create policy "entity_lookups_select_members" on entity_lookups
  for select using (is_org_member(org_id_for_project(project_id)));

revoke all on entity_lookups from anon, authenticated;
grant select on entity_lookups to authenticated;

-- Global cache of autocomplete suggestions, keyed by the normalised query. Not tied to a
-- customer; service role only, no client access at all.
create table if not exists suggest_cache (
  query_key text primary key,
  payload jsonb not null,
  fetched_at timestamptz not null default now()
);

alter table suggest_cache enable row level security;
revoke all on suggest_cache from anon, authenticated;

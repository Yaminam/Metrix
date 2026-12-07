-- Phase 3 (Delta 4, proof): monthly report snapshots. Idempotent.
--
-- A snapshot freezes one calendar month for a brand: visibility and its change from the month before,
-- share of voice, sources gained and lost, prompts won and lost, and the shipped actions with their
-- measured before/after. Unlike a live share link its numbers never move, so it can be sent to a client.
-- Built on the server from stored answers and written with the service role only, so a snapshot cannot
-- be edited or made up through the API. Members read their own; one snapshot per brand per month
-- (creating it again replaces it).

create table if not exists report_snapshots (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references orgs(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  period_start date not null,
  period_end date not null,
  data jsonb not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (project_id, period_start),
  check (period_end > period_start)
);
create index if not exists report_snapshots_project_idx on report_snapshots (project_id, period_start desc);

alter table report_snapshots enable row level security;
drop policy if exists "report_snapshots_select_members" on report_snapshots;
create policy "report_snapshots_select_members" on report_snapshots for select to authenticated using (is_org_member(org_id));
revoke insert, update, delete on report_snapshots from authenticated, anon;
grant select on report_snapshots to authenticated;
grant select, insert, update, delete on report_snapshots to service_role;

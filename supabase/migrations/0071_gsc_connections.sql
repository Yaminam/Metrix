-- P2: Google Search Console connected with a Google login (OAuth), next to the CSV upload (0058).
-- Idempotent.
--
-- One connection per brand: the Google account, the Search Console property it reads, and the refresh
-- token, stored ENCRYPTED by the app (AES-256-GCM, key GSC_TOKEN_KEY, never in the database). The
-- token column is not readable by signed-in users at all; they can see who connected, which property
-- and when it last synced. Writes are service-role only, after the server checks the caller.
-- Synced queries go into the existing gsc_queries table, so prompt ideas and the demand column work as
-- they do for a CSV upload.

create table if not exists gsc_connections (
  project_id uuid primary key references projects(id) on delete cascade,
  org_id uuid not null references orgs(id) on delete cascade,
  google_email text,
  site_url text,
  -- Properties the Google account can read, so the customer can switch without reconnecting.
  available_sites text[] not null default '{}',
  refresh_token_enc text not null,
  connected_by uuid references auth.users(id) on delete set null,
  connected_at timestamptz not null default now(),
  last_synced_at timestamptz,
  last_error text
);

alter table gsc_connections enable row level security;
drop policy if exists "gsc_connections_select_members" on gsc_connections;
create policy "gsc_connections_select_members" on gsc_connections for select to authenticated using (is_org_member(org_id));
revoke all on gsc_connections from anon, authenticated;
grant select (project_id, org_id, google_email, site_url, available_sites, connected_at, last_synced_at, last_error) on gsc_connections to authenticated;
grant select, insert, update, delete on gsc_connections to service_role;

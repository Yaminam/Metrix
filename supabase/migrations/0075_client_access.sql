-- P3: read-only client portal (/client). Idempotent.
--
-- An agency invites a client by email to one brand. The client is NOT a workspace member: they cannot
-- change anything, start runs or spend credits, and every workspace RLS policy keeps them out. The portal
-- reads with the service role, and only after checking that the signed-in user's CONFIRMED email matches
-- an active row here for that brand (lib/client-portal.ts). Revoking the row ends access immediately.
-- Members can see who has access to their brands; writes are service role only, after the server action
-- checks the caller is an owner or admin.

create table if not exists client_access (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references orgs(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  email text not null check (email = lower(email) and email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' and char_length(email) <= 254),
  invited_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz,
  revoked_at timestamptz
);
create unique index if not exists client_access_active_key on client_access (project_id, email) where revoked_at is null;
create index if not exists client_access_email_idx on client_access (email) where revoked_at is null;

alter table client_access enable row level security;
drop policy if exists "client_access_select_members" on client_access;
create policy "client_access_select_members" on client_access for select to authenticated using (is_org_member(org_id));
revoke insert, update, delete on client_access from authenticated, anon;
grant select on client_access to authenticated;
grant select, insert, update, delete on client_access to service_role;

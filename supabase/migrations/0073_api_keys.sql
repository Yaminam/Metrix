-- P3: read-only public API (/api/v1). Idempotent.
--
-- A workspace owner or admin creates API keys. The key is shown once; only its SHA-256 hash and a short
-- prefix (for recognising it in the list) are stored. Every API request is authorised by that hash and
-- can only read the key's own workspace. Keys are read-only and can be revoked at any time.
-- Members see the list (names, prefixes, dates); writes are service role only, after the server checks
-- the caller is an owner or admin.

create table if not exists api_keys (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references orgs(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  prefix text not null check (char_length(prefix) between 8 and 20),
  key_hash text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index if not exists api_keys_org_idx on api_keys (org_id, created_at desc);

alter table api_keys enable row level security;
drop policy if exists "api_keys_select_members" on api_keys;
create policy "api_keys_select_members" on api_keys for select to authenticated using (is_org_member(org_id));
revoke all on api_keys from anon, authenticated;
grant select (id, org_id, name, prefix, created_at, last_used_at, revoked_at) on api_keys to authenticated;
grant select, insert, update, delete on api_keys to service_role;

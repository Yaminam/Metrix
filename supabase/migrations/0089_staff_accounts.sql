-- Control-panel staff accounts. Idempotent: safe to run twice.
--
-- This table is the only list of who can sign in to the control panel; the old ADMIN_ACCOUNTS
-- env variable is no longer read. Super admins add, re-role and remove accounts from
-- Security > Staff access (src/app/staff/security/staff-access) with no redeploy. The first super
-- admin, or a recovery one, comes from scripts/create-staff-account.mjs after this runs.
--
-- A new account has no password. It gets a one-time setup link (only the sha256 of the token is
-- stored, with an expiry); the person opens it and chooses their own password. Re-issuing a link
-- clears the password, which also ends that account's sessions (they are tied to the password hash).
--
-- Same rule as admin_audit_log: RLS on, no policies. Only the service-role client, behind the
-- control panel's own sign-in, reads or writes this table. Nothing a customer controls touches it.

create table if not exists staff_accounts (
  id uuid primary key default gen_random_uuid(),
  login_id text not null,
  role text not null check (role in ('super_admin', 'billing', 'content', 'support')),
  password_salt text,
  password_hash text,
  setup_token_hash text,
  setup_expires_at timestamptz,
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_sign_in_at timestamptz,
  constraint staff_accounts_login_id_format check (login_id ~ '^[a-z0-9._@+-]{3,64}$'),
  constraint staff_accounts_password_pair check ((password_salt is null) = (password_hash is null)),
  constraint staff_accounts_setup_pair check ((setup_token_hash is null) = (setup_expires_at is null))
);

create unique index if not exists staff_accounts_login_id_key on staff_accounts(login_id);
create unique index if not exists staff_accounts_setup_token_key on staff_accounts(setup_token_hash) where setup_token_hash is not null;

alter table staff_accounts enable row level security;
revoke all on table staff_accounts from public, anon, authenticated;

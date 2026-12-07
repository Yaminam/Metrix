-- P2: white-label reports and monthly snapshot emails. Idempotent.
--
--  1. org_branding: how a workspace's reports look to its clients (an agency's name, logo, accent colour,
--     and whether "Visibility OS" is shown at all). Members read it; only the service role writes it,
--     after the server action has checked the caller is an owner or admin.
--  2. report_snapshots.share_token / share_expires_at: a no-login link to one frozen snapshot, created by
--     an owner or admin (or by the monthly email). Same token format and 90-day expiry as report_shares.
--  3. projects.snapshot_email_enabled / snapshot_recipients: on the 1st of each month the cron freezes the
--     previous month and emails its link to these addresses (at most 5). Owners and admins only, enforced
--     below as well as in the action. last_snapshot_email_period is written by the cron only.

-- ── 1. branding ─────────────────────────────────────────────────────────────
create table if not exists org_branding (
  org_id uuid primary key references orgs(id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) between 1 and 80),
  logo_url text check (logo_url is null or (logo_url ~ '^https://' and char_length(logo_url) <= 500)),
  accent_color text check (accent_color is null or accent_color ~ '^#[0-9a-fA-F]{6}$'),
  hide_platform_branding boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table org_branding enable row level security;
drop policy if exists "org_branding_select_members" on org_branding;
create policy "org_branding_select_members" on org_branding for select to authenticated using (is_org_member(org_id));
revoke insert, update, delete on org_branding from authenticated, anon;
grant select on org_branding to authenticated;
grant select, insert, update, delete on org_branding to service_role;

-- ── 2. snapshot share links ─────────────────────────────────────────────────
alter table report_snapshots add column if not exists share_token text;
alter table report_snapshots add column if not exists share_expires_at timestamptz;
create unique index if not exists report_snapshots_share_token_key on report_snapshots (share_token) where share_token is not null;

-- ── 3. monthly snapshot email ───────────────────────────────────────────────
alter table projects add column if not exists snapshot_email_enabled boolean not null default false;
alter table projects add column if not exists snapshot_recipients text[] not null default '{}';
alter table projects add column if not exists last_snapshot_email_period date;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'projects_snapshot_recipients_max') then
    alter table projects add constraint projects_snapshot_recipients_max check (cardinality(snapshot_recipients) <= 5);
  end if;
end $$;

-- Recipients receive the brand's data, so only owners and admins may change them (members can update
-- projects under RLS). Extends the 0066 guard, which covers the run schedule.
create or replace function guard_project_schedule() returns trigger
language plpgsql as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if (new.run_schedule is distinct from old.run_schedule
      or new.schedule_credit_cap is distinct from old.schedule_credit_cap
      or new.snapshot_email_enabled is distinct from old.snapshot_email_enabled
      or new.snapshot_recipients is distinct from old.snapshot_recipients)
     and not is_org_admin(new.org_id) then
    raise exception 'Only workspace owners and admins can change scheduled checks and report emails.' using errcode = '42501';
  end if;
  if new.next_scheduled_at is distinct from old.next_scheduled_at
     or new.last_digest_at is distinct from old.last_digest_at
     or new.last_snapshot_email_period is distinct from old.last_snapshot_email_period then
    raise exception 'These columns are managed by the scheduler.' using errcode = '42501';
  end if;
  return new;
end $$;

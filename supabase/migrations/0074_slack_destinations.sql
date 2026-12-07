-- P3: Slack alerts for a brand through a Slack Incoming Webhook. Idempotent.
--
-- The webhook URL is a secret (anyone holding it can post to the channel): only the service role can read
-- it. Members see the label, what is sent, and the last delivery result. Only https://hooks.slack.com URLs
-- are accepted, so the server can never be pointed at another host. Writes are service role only, after
-- the server action checks the caller is an owner or admin.

create table if not exists slack_destinations (
  project_id uuid primary key references projects(id) on delete cascade,
  org_id uuid not null references orgs(id) on delete cascade,
  webhook_url text not null check (webhook_url ~ '^https://hooks\.slack\.com/services/[A-Za-z0-9/_-]+$' and char_length(webhook_url) <= 300),
  label text check (label is null or char_length(label) <= 80),
  send_alerts boolean not null default true,
  send_digest boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  last_sent_at timestamptz,
  last_error text
);

alter table slack_destinations enable row level security;
drop policy if exists "slack_destinations_select_members" on slack_destinations;
create policy "slack_destinations_select_members" on slack_destinations for select to authenticated using (is_org_member(org_id));
revoke all on slack_destinations from anon, authenticated;
grant select (project_id, org_id, label, send_alerts, send_digest, created_at, last_sent_at, last_error) on slack_destinations to authenticated;
grant select, insert, update, delete on slack_destinations to service_role;

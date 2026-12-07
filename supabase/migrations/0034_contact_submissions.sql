-- Contact/demo-request form backend. No public write policy at all — every
-- insert goes through the contact server action using the service-role
-- client, which does its own honeypot/validation checks first. Staff read
-- this via /staff/support with the same service-role pattern as every other
-- admin surface.

create table contact_submissions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  company text,
  message text not null,
  status text not null default 'new' check (status in ('new', 'read', 'archived')),
  created_at timestamptz not null default now()
);

create index contact_submissions_status_idx on contact_submissions(status);
create index contact_submissions_created_at_idx on contact_submissions(created_at desc);

alter table contact_submissions enable row level security;
-- Deliberately zero policies: this table has no legitimate customer-facing
-- read or write path at all, only staff via the service-role client.

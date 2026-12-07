-- Waitlist for visitors outside supported regions. No public policies: the
-- only writer is the waitlist server action (service role, after a honeypot
-- and rate-limit check); staff read it at /staff/growth/waitlist.
create table waitlist_signups (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  country text,
  source text,
  created_at timestamptz not null default now(),
  constraint waitlist_email_len check (char_length(email) <= 254)
);
create unique index waitlist_signups_email_key on waitlist_signups (lower(email));
create index waitlist_signups_created_idx on waitlist_signups (created_at desc);
alter table waitlist_signups enable row level security;

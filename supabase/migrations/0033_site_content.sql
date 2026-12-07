-- Narrow-scope site-copy editor: a flat key/value store for the highest-
-- value marketing strings (hero, pricing heading, FAQ), not every string on
-- the site. Every consumer falls back to its current hardcoded value when a
-- key is missing, so a blank/unset key can never blank out the live site.

create table site_content (
  key text primary key,
  value text not null,
  updated_by text,
  updated_at timestamptz not null default now()
);

alter table site_content enable row level security;

-- Public pages read this directly (anonymous visitors) — only the value,
-- never who edited it. Writes go through staff server actions using the
-- service-role client, same pattern as blog_posts.
create policy "site_content_public_read" on site_content
  for select using (true);

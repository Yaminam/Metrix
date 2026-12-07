-- Blog CMS backend. Mirrors the existing BlogPost/BlogSection shape from
-- src/lib/blog-content.ts as closely as possible so the migration off that
-- hardcoded file is a straight data move, not a content rewrite. Nested
-- structure (sections, faq, takeaways, related, keywords) stays JSONB rather
-- than fully normalized — a real editor form still validates the shape, this
-- just avoids five extra join tables for what is, today, a handful of posts.

create table blog_posts (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title text not null,
  description text not null,
  in_short text not null,
  category text not null check (category in ('Fundamentals', 'Strategy', 'Playbook', 'Measurement')),
  reading_minutes int not null default 5,
  keywords jsonb not null default '[]'::jsonb,
  takeaways jsonb not null default '[]'::jsonb,
  sections jsonb not null default '[]'::jsonb,
  faq jsonb not null default '[]'::jsonb,
  related jsonb not null default '[]'::jsonb,
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  updated_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index blog_posts_status_idx on blog_posts(status);

alter table blog_posts enable row level security;

-- The public blog reads this table directly (no login) — only published
-- posts are visible to that path. Every write goes through a staff server
-- action using the service-role client, which is why there is no
-- insert/update/delete policy at all: staff auth is enforced in application
-- code (getStaffUser()), not by a customer-facing RLS role.
create policy "blog_posts_public_read_published" on blog_posts
  for select using (status = 'published');

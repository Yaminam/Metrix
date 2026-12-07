-- Brand Index: a monthly ranking of which brands the AI engines name for a niche's buyer questions.
-- Idempotent: safe to run twice.
--
-- Flow, one niche (e.g. "CRM software", India):
--   index_niches        staff create the niche (status needs_questions)
--   index_questions     staff write and approve the buyer questions; approving a set bumps
--                       question_version so months asked with different questions are never compared
--   index_brands        the known brands for the niche, with the other names AIs use for them
--   index_runs          two runs a month (run_no 1 and 2), each asks every approved question on every engine
--   index_answers       one row per question x engine x run: the answer text and the sites it cited
--   index_mentions      the brands found in each answer; brand_id null = a name not on the brand list yet
--                       (shown to staff as "flagged" until they add it as a brand or alias, or dismiss it)
--   index_months        one row per niche and month: in_review until staff publish it
--   index_scores        the ranking for a niche and month, written when the month is scored
--   index_niche_requests  a customer's brand asked for a niche that is not covered yet
--   projects.index_niche_id  the niche a brand is ranked in (chosen at onboarding, changeable by staff)
--
-- Same rule as staff_accounts and prompt_templates: RLS on, no policies. Staff pages and the customer
-- Brand Index page read through the service-role client after their own access checks (plan, membership),
-- so nothing here is readable or writable from a browser session.

create table if not exists index_niches (
  id text primary key,
  sector text not null,
  industry text not null,
  name text not null,
  market text not null default 'Global',
  synonyms text[] not null default '{}',
  status text not null default 'needs_questions'
    check (status in ('needs_questions', 'ready', 'running', 'in_review', 'published', 'paused')),
  question_version int not null default 0,
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint index_niches_id_format check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(id) <= 80),
  constraint index_niches_name_length check (char_length(name) between 2 and 80)
);
create unique index if not exists index_niches_name_market_key on index_niches(lower(name), market);

create table if not exists index_questions (
  id uuid primary key default gen_random_uuid(),
  niche_id text not null references index_niches(id) on delete cascade,
  version int not null,
  text text not null check (char_length(text) between 8 and 300),
  sort int not null default 0,
  approved boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists index_questions_niche_version_idx on index_questions(niche_id, version, sort);

create table if not exists index_brands (
  id uuid primary key default gen_random_uuid(),
  niche_id text not null references index_niches(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  aliases text[] not null default '{}',
  domain text,
  note text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index if not exists index_brands_niche_name_key on index_brands(niche_id, lower(name));

create table if not exists index_runs (
  id uuid primary key default gen_random_uuid(),
  niche_id text not null references index_niches(id) on delete cascade,
  month date not null check (month = date_trunc('month', month)::date),
  run_no smallint not null check (run_no in (1, 2)),
  question_version int not null,
  status text not null default 'scheduled'
    check (status in ('scheduled', 'running', 'done', 'failed')),
  answers int not null default 0,
  cost_usd numeric(10, 5) not null default 0,
  error_message text,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  unique (niche_id, month, run_no)
);

create table if not exists index_answers (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references index_runs(id) on delete cascade,
  question_id uuid not null references index_questions(id) on delete cascade,
  engine_id text not null references engines(id),
  status text not null default 'pending' check (status in ('pending', 'success', 'error')),
  answer_text text,
  cited_urls text[] not null default '{}',
  cost_usd numeric(10, 5),
  error_message text,
  created_at timestamptz not null default now(),
  unique (run_id, question_id, engine_id)
);

create table if not exists index_mentions (
  id uuid primary key default gen_random_uuid(),
  answer_id uuid not null references index_answers(id) on delete cascade,
  brand_id uuid references index_brands(id) on delete cascade,
  raw_name text not null,
  position smallint not null check (position >= 1),
  dismissed boolean not null default false
);
create index if not exists index_mentions_answer_idx on index_mentions(answer_id);
create index if not exists index_mentions_brand_idx on index_mentions(brand_id);
create index if not exists index_mentions_unmatched_idx on index_mentions(lower(raw_name)) where brand_id is null;

create table if not exists index_months (
  niche_id text not null references index_niches(id) on delete cascade,
  month date not null check (month = date_trunc('month', month)::date),
  question_version int not null,
  status text not null default 'in_review' check (status in ('in_review', 'published')),
  cited_sites jsonb not null default '[]',
  published_at timestamptz,
  published_by text,
  primary key (niche_id, month),
  constraint index_months_published_pair check ((status = 'published') = (published_at is not null))
);

create table if not exists index_scores (
  niche_id text not null,
  month date not null,
  brand_id uuid not null references index_brands(id) on delete cascade,
  rank int not null check (rank >= 1),
  score numeric(5, 2) not null check (score between 0 and 100),
  change numeric(5, 2),
  by_engine jsonb not null default '{}',
  primary key (niche_id, month, brand_id),
  foreign key (niche_id, month) references index_months(niche_id, month) on delete cascade
);

create table if not exists index_niche_requests (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  niche_id text references index_niches(id) on delete set null,
  requested_text text check (char_length(requested_text) <= 200),
  created_at timestamptz not null default now()
);
create index if not exists index_niche_requests_niche_idx on index_niche_requests(niche_id);

-- The niche a brand is ranked in. Members can update projects (0065), so a member could point their brand
-- at another niche; that only changes which published ranking they see, and published rankings are not
-- secret. The page still shows a niche only once a month is published.
alter table projects add column if not exists index_niche_id text references index_niches(id) on delete set null;
create index if not exists projects_index_niche_idx on projects(index_niche_id) where index_niche_id is not null;

alter table index_niches enable row level security;
alter table index_questions enable row level security;
alter table index_brands enable row level security;
alter table index_runs enable row level security;
alter table index_answers enable row level security;
alter table index_mentions enable row level security;
alter table index_months enable row level security;
alter table index_scores enable row level security;
alter table index_niche_requests enable row level security;
revoke all on table index_niches, index_questions, index_brands, index_runs, index_answers, index_mentions,
  index_months, index_scores, index_niche_requests from public, anon, authenticated;

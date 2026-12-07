-- AI Visibility Tracker — core schema
-- Org-scoped GEO monitoring: agencies track client brands ("projects") across
-- 5 real LLM APIs (chatgpt, gemini, claude, perplexity, grok) via saved prompts.

create extension if not exists "pgcrypto";

-- ─────────────────────────────────────────────────────────────────────────
-- Orgs (the paying customer — an agency) and membership
-- ─────────────────────────────────────────────────────────────────────────

create table orgs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  plan text not null default 'trial'
    check (plan in ('trial', 'starter', 'pro', 'advanced')),
  stripe_customer_id text,
  stripe_subscription_id text,
  subscription_status text,
  trial_ends_at timestamptz,
  created_at timestamptz not null default now()
);

create table org_members (
  org_id uuid not null references orgs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member'
    check (role in ('owner', 'admin', 'member')),
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);

create index org_members_user_id_idx on org_members(user_id);

-- ─────────────────────────────────────────────────────────────────────────
-- Engines — fixed lookup table, 5 real LLM APIs, no scraped/approximated
-- surfaces. Seeded in 0003_seed_engines.sql.
-- ─────────────────────────────────────────────────────────────────────────

create table engines (
  id text primary key,                 -- 'chatgpt' | 'gemini' | 'claude' | 'perplexity' | 'grok'
  display_name text not null,
  cost_per_check_usd numeric(10, 5) not null,
  is_active boolean not null default true
);

-- ─────────────────────────────────────────────────────────────────────────
-- Plan limits — reference table, not org-scoped. Keeps tier limits out of
-- application code so pricing changes don't require a deploy.
-- ─────────────────────────────────────────────────────────────────────────

create table plan_limits (
  plan text primary key
    check (plan in ('trial', 'starter', 'pro', 'advanced')),
  max_projects int not null,
  max_prompts int not null,
  max_engines_per_project int not null,
  monthly_price_usd numeric(10, 2) not null
);

-- ─────────────────────────────────────────────────────────────────────────
-- Projects — one tracked client brand per project
-- ─────────────────────────────────────────────────────────────────────────

create table projects (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references orgs(id) on delete cascade,
  brand_name text not null,
  country text not null default 'US',
  created_at timestamptz not null default now()
);

create index projects_org_id_idx on projects(org_id);

create table project_engines (
  project_id uuid not null references projects(id) on delete cascade,
  engine_id text not null references engines(id),
  enabled_at timestamptz not null default now(),
  primary key (project_id, engine_id)
);

create table competitors (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

create index competitors_project_id_idx on competitors(project_id);

-- ─────────────────────────────────────────────────────────────────────────
-- Prompts — a saved, recurring tracked query within a project
-- ─────────────────────────────────────────────────────────────────────────

create table prompts (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  text text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index prompts_project_id_idx on prompts(project_id);

-- ─────────────────────────────────────────────────────────────────────────
-- Checks — one prompt × one engine × one run
-- ─────────────────────────────────────────────────────────────────────────

create table checks (
  id uuid primary key default gen_random_uuid(),
  prompt_id uuid not null references prompts(id) on delete cascade,
  engine_id text not null references engines(id),
  status text not null default 'pending'
    check (status in ('pending', 'running', 'success', 'error')),
  cost_usd numeric(10, 5),
  raw_response jsonb,
  error_message text,
  run_at timestamptz not null default now(),
  completed_at timestamptz
);

create index checks_prompt_id_idx on checks(prompt_id);
create index checks_engine_id_idx on checks(engine_id);
create index checks_run_at_idx on checks(run_at);

create table check_results (
  id uuid primary key default gen_random_uuid(),
  check_id uuid not null unique references checks(id) on delete cascade,
  mentioned boolean not null default false,
  position int,
  sentiment text check (sentiment in ('positive', 'neutral', 'negative')),
  citations jsonb not null default '[]',
  competitor_mentions jsonb not null default '{}',
  visibility_score numeric(5, 2),
  created_at timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────────────────
-- Usage counters — per org, per billing period, for enforcing check limits
-- ─────────────────────────────────────────────────────────────────────────

create table usage_counters (
  org_id uuid not null references orgs(id) on delete cascade,
  period_start date not null,
  period_end date not null,
  checks_used int not null default 0,
  primary key (org_id, period_start)
);

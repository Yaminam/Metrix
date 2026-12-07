-- Grounded, on-demand analysis for the Opportunities page. Two shapes:
-- per-prompt ("why is this competitor winning, what do we do") and
-- per-project ("overall, what should we prioritize"). Both are generated
-- from real evidence (actual AI response snippets + real cited domains),
-- never templated copy, and cached so the same analysis isn't regenerated
-- (and re-billed) on every page load. Service-role only for writes, same
-- pattern as checks/check_results/prompt_fanout_queries.

create table opportunity_analyses (
  id uuid primary key default gen_random_uuid(),
  prompt_id uuid not null references prompts(id) on delete cascade,
  competitor_name text not null,
  summary text not null,
  likely_reason text not null,
  recommended_action text not null,
  evidence_count integer not null default 0,
  cost_usd numeric not null default 0,
  created_at timestamptz not null default now()
);
create index opportunity_analyses_prompt_id_idx on opportunity_analyses(prompt_id);
alter table opportunity_analyses enable row level security;
create policy "opportunity_analyses_select_members" on opportunity_analyses
  for select using (is_org_member(org_id_for_prompt(prompt_id)));

create table improvement_plans (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  summary text not null,
  actions jsonb not null,
  cost_usd numeric not null default 0,
  created_at timestamptz not null default now()
);
create index improvement_plans_project_id_idx on improvement_plans(project_id);
alter table improvement_plans enable row level security;
create policy "improvement_plans_select_members" on improvement_plans
  for select using (is_org_member(org_id_for_project(project_id)));

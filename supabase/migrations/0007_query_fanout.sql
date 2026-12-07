-- Query Fan-Out: the sub-queries a search-grounded AI assistant would
-- internally expand a tracked prompt into. Writes go through the
-- service-role client only (mirrors checks/check_results) since a row here
-- represents real LLM spend that already happened, not free-form user data.

create table prompt_fanout_queries (
  id uuid primary key default gen_random_uuid(),
  prompt_id uuid not null references prompts(id) on delete cascade,
  sub_query text not null,
  created_at timestamptz not null default now()
);

create index prompt_fanout_queries_prompt_id_idx on prompt_fanout_queries(prompt_id);

alter table prompt_fanout_queries enable row level security;

create policy "prompt_fanout_queries_select_members" on prompt_fanout_queries
  for select using (is_org_member(org_id_for_prompt(prompt_id)));

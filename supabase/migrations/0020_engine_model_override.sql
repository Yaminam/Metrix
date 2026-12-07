-- Lets a project pick which tier's model actually runs for an enabled
-- engine, instead of it always being implied by the org's plan. Null means
-- "use the plan default" (unchanged behavior).
alter table project_engines
  add column model_tier text check (model_tier in ('cheap', 'upgraded'));

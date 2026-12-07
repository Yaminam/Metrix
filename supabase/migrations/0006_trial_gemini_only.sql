-- Trial plan is now limited to exactly one engine, Gemini, rather than any
-- 3 of 5. The engine count is still enforced through plan_limits; which
-- specific engine is allowed on trial is enforced in application code
-- (toggleEngine), since RLS/plan_limits has no per-engine concept.

update plan_limits set max_engines_per_project = 1 where plan = 'trial';

delete from project_engines
where engine_id <> 'gemini'
  and project_id in (
    select p.id from projects p
    join orgs o on o.id = p.org_id
    where o.plan = 'trial'
  );

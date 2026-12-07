-- Advanced plan now unlocks all 5 real AI engines per brand (previously
-- capped at 3, same as Starter/Pro). Starter/Pro stay at 3 — this is the one
-- plan tier meant to differentiate on engine breadth, not just brand/prompt
-- volume. See the cost-model validation deck for the margin impact.

update plan_limits set max_engines_per_project = 5 where plan = 'advanced';

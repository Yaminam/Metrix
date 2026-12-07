-- P2: Google AI Mode as a tracked engine. Idempotent.
--
-- Google has no official API for AI Mode or AI Overviews, so answers come through our own search-data
-- API (lib/engines/google-ai-mode.ts), and the product labels the engine that way. The engine is added
-- INACTIVE: it stays hidden from every list until the API is connected and staff set is_active = true.
-- Paid plans go from 5 to 6 engines per brand so turning it on never forces dropping another engine.
-- The trial keeps ChatGPT only.

insert into engines (id, display_name, cost_per_check_usd, is_active)
values ('google_ai_mode', 'Google AI Mode', 0.00400, false)
on conflict (id) do update set display_name = excluded.display_name;

update plan_limits set max_engines_per_project = 6 where plan in ('starter', 'pro', 'advanced') and max_engines_per_project = 5;

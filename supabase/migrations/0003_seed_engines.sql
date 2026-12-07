-- Seed data — 5 engines (real, direct, official LLM APIs only; no scraped
-- search pages, no unofficial approximations) and plan limits.

insert into engines (id, display_name, cost_per_check_usd, is_active) values
  ('chatgpt',    'ChatGPT',    0.00200, true),
  ('grok',       'Grok',       0.00210, true),
  ('gemini',     'Gemini',     0.00340, true),
  ('claude',     'Claude',     0.00380, true),
  ('perplexity', 'Perplexity', 0.00580, true);

insert into plan_limits (plan, max_projects, max_prompts, max_engines_per_project, monthly_price_usd) values
  ('trial',    1, 10,  3, 0),
  ('starter',  1, 50,  3, 49),
  ('pro',      2, 150, 3, 129),
  ('advanced', 5, 350, 3, 299);

-- The free trial is sold as "one brand, five prompts and one engine" (pricing
-- page, FAQ, sales deck). The database allowed 10, so the product promised
-- less than it delivered and the limit triggers/caps disagreed with the copy.
-- plan_limits is the source of truth the app enforces, so bring it in line.
update plan_limits set max_prompts = 5 where plan = 'trial';

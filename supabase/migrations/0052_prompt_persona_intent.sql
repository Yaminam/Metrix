-- Prompt suggestions by topic, persona and intent.
--
-- `topic_id` and `intent` already exist on prompts (0047). This widens intent to
-- five values and adds the persona the prompt was written for. Both are nullable:
-- prompts written by hand, from templates or in onboarding carry neither.

alter table prompts drop constraint if exists prompts_intent_check;
alter table prompts add constraint prompts_intent_check
  check (intent is null or intent in ('informational', 'comparison', 'commercial', 'transactional', 'local'));

alter table prompts add column if not exists persona text;
alter table prompts drop constraint if exists prompts_persona_check;
alter table prompts add constraint prompts_persona_check
  check (persona is null or char_length(persona) between 2 and 60);

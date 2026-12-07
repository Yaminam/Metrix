-- "Onboarding" is a 9th category value — not a browsable prompt topic like
-- the other 8 (it has no template of its own), but a source tag: every
-- prompt saved through the new-brand onboarding wizard is stamped with it,
-- so those prompts group together on the Prompts page instead of being
-- scattered across topic categories or falling into "No topic".

alter table prompts drop constraint prompts_category_check;
alter table prompts add constraint prompts_category_check
  check (category in (
    'Recommendation', 'Comparison', 'Alternatives', 'Best-of lists',
    'Buying guide', 'Pricing', 'Use case', 'Reputation', 'Onboarding'
  ));

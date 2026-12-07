-- Per-prompt topic/category — powers the Prompts page's topic filter chips
-- and category distribution chart. Reuses the same 8-category taxonomy the
-- template library and onboarding prompt generation already use, so a
-- prompt's category is always one of a known, meaningful set rather than
-- free-form text with no shared vocabulary.

alter table prompts add column category text
  check (category in (
    'Recommendation', 'Comparison', 'Alternatives', 'Best-of lists',
    'Buying guide', 'Pricing', 'Use case', 'Reputation'
  ));

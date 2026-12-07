-- Competitors are now auto-discovered from a real AI call during brand
-- onboarding (see draftBrandProfile), not just hand-typed names — carry
-- the domain and a short "why they compete" line so the UI can show a
-- favicon and context instead of a bare name.
alter table competitors
  add column website text,
  add column description text;

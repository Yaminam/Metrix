export type PromptTemplate = {
  id: string;
  category: string;
  text: string;
};

export const TRIAL_TEMPLATE_LIMIT = 5;

// AI-drafted prompt suggestions (onboarding's Prompts step, and the Prompts
// page's "Suggest with AI" tab) always recommend this many candidates and
// cap how many of them you can pick in one batch - deliberately the same
// for every plan, since it's about keeping one suggestion round manageable,
// not the account's overall prompt limit (still enforced separately via
// plan_limits.max_prompts). You can always run another batch for more.
export const SUGGESTION_RECOMMEND_COUNT = 10;
export const SUGGESTION_SELECT_LIMIT = 5;

const PLACEHOLDER = "{category}";

export const PROMPT_TEMPLATE_CATEGORIES = [
  "Recommendation",
  "Comparison",
  "Alternatives",
  "Best-of lists",
  "Buying guide",
  "Pricing",
  "Use case",
  "Reputation",
] as const;

// Not a browsable template topic (it has no template of its own) - a source
// tag stamped on every prompt saved through the new-brand onboarding wizard,
// so they group together as their own category instead of scattering across
// the 8 topics above or falling into "No topic".
export const ONBOARDING_CATEGORY = "Onboarding";

// The full set of values prompts.category can actually hold - used wherever
// code needs to enumerate every real bucket (e.g. building the Prompts
// page's topic chips/category chart), as opposed to PROMPT_TEMPLATE_CATEGORIES
// above, which is only the topics you can browse a template for.
export const ALL_PROMPT_CATEGORIES = [...PROMPT_TEMPLATE_CATEGORIES, ONBOARDING_CATEGORY] as const;

export const PROMPT_TEMPLATES: PromptTemplate[] = [
  // Recommendation
  { id: "rec-01", category: "Recommendation", text: "What are the best {category} available right now?" },
  { id: "rec-02", category: "Recommendation", text: "What {category} would you recommend for a small business?" },
  { id: "rec-03", category: "Recommendation", text: "Which {category} should I use in 2026?" },
  { id: "rec-04", category: "Recommendation", text: "What's the best {category} for beginners?" },
  { id: "rec-05", category: "Recommendation", text: "Can you recommend a reliable {category}?" },
  { id: "rec-06", category: "Recommendation", text: "What are the top-rated {category} this year?" },
  { id: "rec-07", category: "Recommendation", text: "Which {category} offers the best value for money?" },
  { id: "rec-08", category: "Recommendation", text: "What {category} would you suggest for a growing team?" },
  { id: "rec-09", category: "Recommendation", text: "What's a good {category} for someone just starting out?" },
  { id: "rec-10", category: "Recommendation", text: "Which {category} do you personally recommend and why?" },
  { id: "rec-11", category: "Recommendation", text: "What {category} should a non-technical founder consider?" },
  { id: "rec-12", category: "Recommendation", text: "What {category} would you recommend for a global team?" },

  // Comparison
  { id: "cmp-01", category: "Comparison", text: "What's the difference between the leading {category} options?" },
  { id: "cmp-02", category: "Comparison", text: "How do the top {category} compare on price and features?" },
  { id: "cmp-03", category: "Comparison", text: "Which {category} is better for enterprise use?" },
  { id: "cmp-04", category: "Comparison", text: "What are the pros and cons of popular {category}?" },
  { id: "cmp-05", category: "Comparison", text: "How does {category} pricing compare across providers?" },
  { id: "cmp-06", category: "Comparison", text: "Which {category} has the best customer support?" },
  { id: "cmp-07", category: "Comparison", text: "What should I compare before choosing a {category}?" },
  { id: "cmp-08", category: "Comparison", text: "How does {category} for small teams compare to enterprise options?" },
  { id: "cmp-09", category: "Comparison", text: "What's the difference between free and paid {category}?" },
  { id: "cmp-10", category: "Comparison", text: "How do {category} providers compare on ease of setup?" },
  { id: "cmp-11", category: "Comparison", text: "Which {category} has better integrations, and which are more limited?" },
  { id: "cmp-12", category: "Comparison", text: "How do the newest {category} compare to established ones?" },

  // Alternatives
  { id: "alt-01", category: "Alternatives", text: "What are some good alternatives to well-known {category}?" },
  { id: "alt-02", category: "Alternatives", text: "What {category} should I consider instead of the market leader?" },
  { id: "alt-03", category: "Alternatives", text: "Are there any affordable alternatives in the {category} space?" },
  { id: "alt-04", category: "Alternatives", text: "What open-source {category} options exist?" },
  { id: "alt-05", category: "Alternatives", text: "What {category} alternatives work well for startups?" },
  { id: "alt-06", category: "Alternatives", text: "What's a lesser-known but excellent {category}?" },
  { id: "alt-07", category: "Alternatives", text: "What {category} should I switch to if I've outgrown mine?" },
  { id: "alt-08", category: "Alternatives", text: "What are people migrating to instead of the most popular {category}?" },
  { id: "alt-09", category: "Alternatives", text: "What {category} alternatives don't require a long-term contract?" },
  { id: "alt-10", category: "Alternatives", text: "What {category} alternatives are best for privacy-conscious users?" },
  { id: "alt-11", category: "Alternatives", text: "What {category} alternatives integrate well with other tools?" },

  // Best-of lists
  { id: "bst-01", category: "Best-of lists", text: "What are the top 10 {category} in 2026?" },
  { id: "bst-02", category: "Best-of lists", text: "What's the best {category} for agencies?" },
  { id: "bst-03", category: "Best-of lists", text: "What are the highest-rated {category} on the market?" },
  { id: "bst-04", category: "Best-of lists", text: "What {category} do experts recommend most often?" },
  { id: "bst-05", category: "Best-of lists", text: "What are the most popular {category} among professionals?" },
  { id: "bst-06", category: "Best-of lists", text: "What {category} consistently gets the best reviews?" },
  { id: "bst-07", category: "Best-of lists", text: "What are the best {category} for small teams right now?" },
  { id: "bst-08", category: "Best-of lists", text: "What are the best {category} for larger organizations?" },
  { id: "bst-09", category: "Best-of lists", text: "What's the best {category} according to recent reviews?" },
  { id: "bst-10", category: "Best-of lists", text: "What are the best budget-friendly {category} options?" },
  { id: "bst-11", category: "Best-of lists", text: "What are the best {category} for beginners this year?" },

  // Buying guide
  { id: "buy-01", category: "Buying guide", text: "How do I choose the right {category} for my business?" },
  { id: "buy-02", category: "Buying guide", text: "What should I look for when picking a {category}?" },
  { id: "buy-03", category: "Buying guide", text: "What questions should I ask before buying {category}?" },
  { id: "buy-04", category: "Buying guide", text: "What's the buying process like for {category}?" },
  { id: "buy-05", category: "Buying guide", text: "What features matter most in a good {category}?" },
  { id: "buy-06", category: "Buying guide", text: "How do I know if a {category} is worth the investment?" },
  { id: "buy-07", category: "Buying guide", text: "What red flags should I watch for when evaluating a {category}?" },
  { id: "buy-08", category: "Buying guide", text: "Should I try a free trial before committing to a {category}?" },
  { id: "buy-09", category: "Buying guide", text: "What's the biggest mistake people make when picking a {category}?" },
  { id: "buy-10", category: "Buying guide", text: "How long does it usually take to set up a new {category}?" },
  { id: "buy-11", category: "Buying guide", text: "What questions should I ask a {category} vendor before signing up?" },

  // Pricing
  { id: "prc-01", category: "Pricing", text: "How much does {category} typically cost?" },
  { id: "prc-02", category: "Pricing", text: "What's a fair price for {category}?" },
  { id: "prc-03", category: "Pricing", text: "Are there free {category} options worth using?" },
  { id: "prc-04", category: "Pricing", text: "What's included in most {category} pricing plans?" },
  { id: "prc-05", category: "Pricing", text: "Is it worth paying for premium {category}?" },
  { id: "prc-06", category: "Pricing", text: "How does {category} pricing scale as a team grows?" },
  { id: "prc-07", category: "Pricing", text: "Are there hidden costs to watch for with {category}?" },
  { id: "prc-08", category: "Pricing", text: "What's a typical monthly budget for {category}?" },
  { id: "prc-09", category: "Pricing", text: "Do most {category} charge per user or a flat rate?" },
  { id: "prc-10", category: "Pricing", text: "What {category} gives the most features for the lowest price?" },

  // Use case
  { id: "use-01", category: "Use case", text: "What {category} works best for remote teams?" },
  { id: "use-02", category: "Use case", text: "What {category} is ideal for freelancers?" },
  { id: "use-03", category: "Use case", text: "What {category} do enterprise companies typically use?" },
  { id: "use-04", category: "Use case", text: "What {category} is best suited for e-commerce businesses?" },
  { id: "use-05", category: "Use case", text: "What {category} works well for non-technical users?" },
  { id: "use-06", category: "Use case", text: "What {category} scales well as a company grows?" },
  { id: "use-07", category: "Use case", text: "What {category} is best for regulated industries?" },
  { id: "use-08", category: "Use case", text: "What {category} works best for solo founders?" },
  { id: "use-09", category: "Use case", text: "What {category} is best for agencies managing multiple clients?" },
  { id: "use-10", category: "Use case", text: "What {category} supports multiple languages or regions well?" },
  { id: "use-11", category: "Use case", text: "What {category} is best for high-volume, fast-growing businesses?" },
  { id: "use-12", category: "Use case", text: "What {category} works well for a fully remote, async team?" },

  // Reputation
  { id: "rep-01", category: "Reputation", text: "What do users say about the leading {category} providers?" },
  { id: "rep-02", category: "Reputation", text: "Which {category} has the best reputation for reliability?" },
  { id: "rep-03", category: "Reputation", text: "What {category} brands are most trusted by professionals?" },
  { id: "rep-04", category: "Reputation", text: "Are there any {category} providers known for poor service?" },
  { id: "rep-05", category: "Reputation", text: "What {category} has the strongest customer satisfaction ratings?" },
  { id: "rep-06", category: "Reputation", text: "Which {category} companies are considered industry leaders?" },
  { id: "rep-07", category: "Reputation", text: "What complaints come up most often about popular {category}?" },
  { id: "rep-08", category: "Reputation", text: "Which {category} providers have the best track record?" },
  { id: "rep-09", category: "Reputation", text: "What {category} would experts warn you to avoid?" },
  { id: "rep-10", category: "Reputation", text: "Which {category} has the most loyal customer base?" },
  { id: "rep-11", category: "Reputation", text: "What {category} is known for the best customer onboarding?" },
];

// One color per category, reusing existing validated tokens (engine hues +
// amber/red/signal) rather than inventing a second palette - keeps the
// Prompts page's category chips/chart consistent with the rest of the app.
export const CATEGORY_COLORS: Record<string, string> = {
  Recommendation: "var(--color-signal)",
  Comparison: "var(--color-engine-gemini)",
  Alternatives: "var(--color-engine-grok)",
  "Best-of lists": "var(--color-amber)",
  "Buying guide": "var(--color-engine-perplexity)",
  Pricing: "var(--color-engine-claude)",
  "Use case": "var(--color-red)",
  Reputation: "var(--color-engine-chatgpt)",
  Onboarding: "#6d5bd0",
  "No topic": "var(--color-text-faint)",
};

export function fillTemplate(template: string, value: string): string {
  return template.replace(PLACEHOLDER, value.trim());
}

function matchingTemplate(text: string, templates: PromptTemplate[] = PROMPT_TEMPLATES): PromptTemplate | undefined {
  const trimmed = text.trim();
  return templates.find((t) => {
    const idx = t.text.indexOf(PLACEHOLDER);
    if (idx === -1) return t.text === trimmed;
    const prefix = t.text.slice(0, idx);
    const suffix = t.text.slice(idx + PLACEHOLDER.length);
    if (!trimmed.startsWith(prefix) || !trimmed.endsWith(suffix)) return false;
    const filled = trimmed.slice(prefix.length, trimmed.length - suffix.length);
    return filled.trim().length > 0;
  });
}

export function matchesAnyTemplate(text: string, templates?: PromptTemplate[]): boolean {
  return Boolean(matchingTemplate(text, templates));
}

// Reverse lookup - a filled-in template's category, so a trial prompt (which
// must come from the template library) is always taggable with a real topic
// instead of landing in the Prompts page as uncategorized.
export function categoryForText(text: string, templates?: PromptTemplate[]): string | null {
  return matchingTemplate(text, templates)?.category ?? null;
}

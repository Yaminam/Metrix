// What onboarding asks the prompt generator for. Pure (no server-only imports) so it
// is unit-tested and the wizard, the server action and the tests share one definition.

import { INTENT_CATEGORY, MAX_LABEL_LENGTH, sanitizeLabel, isIntent, normalizeText, type PromptIntent } from "@/lib/prompts/labels";

export const ONBOARDING_TARGET = 10;

export type OnboardingCall = { persona: string; intent: PromptIntent; count: number };

export type OnboardingCandidate = {
  text: string;
  /** Prompts.category value; drives the icon and blurb of the group in the wizard. */
  category: string;
  topic: string | null;
  persona: string | null;
  intent: PromptIntent | null;
};

// Words that mark a consumer-facing brand, where "Founder" and "Marketing head" would be the wrong buyers.
const CONSUMER_HINT =
  /\b(app|apps|store|shop|shopping|retail|fashion|clothing|apparel|jewell?ery|skincare|beauty|cosmetics?|food|restaurant|cafe|grocery|hotel|travel|holiday|fitness|gym|wellness|furniture|electronics|gadgets?|insurance|loans?|bank|banking|education|course|courses|school|college|tutoring|coaching|dental|dentist|clinic|hospital|doctor|salon|spa|pharmacy|d2c|marketplace)\b/i;
// Words that mark software or services sold to businesses.
const STRONG_B2B = /\b(software|saas|platform|api|apis|crm|erp|b2b|enterprise|sdk)\b/i;
const WEAK_B2B = /\b(tool|tools|agency|analytics|automation|consulting|devops|cloud|infrastructure)\b/i;

/**
 * Who is buying. The category decides when there is one (a scheduling tool sold to retail teams is
 * still B2B); the description is only used when the category is empty. Consumer brands get a
 * consumer and a price-minded consumer, never a "Founder" asking about a skincare serum.
 */
export function defaultPersonas(category: string, description: string): [string, string] {
  const text = category.trim() ? category : description;
  if (STRONG_B2B.test(text)) return ["Founder", "Marketing head"];
  if (CONSUMER_HINT.test(text)) return ["Consumer", "Value-conscious buyer"];
  if (WEAK_B2B.test(text)) return ["Founder", "Marketing head"];
  return ["Founder", "Marketing head"];
}

/** Up to three topics: the brand's own category first, then the two angles buyers ask about most. */
export function defaultTopics(category: string): string[] {
  const own = sanitizeLabel(category, MAX_LABEL_LENGTH);
  return [own, "Pricing and plans", "Alternatives and comparisons"].filter((t): t is string => Boolean(t));
}

/**
 * The generation calls, one per persona and intent pair, each kept small so the whole
 * set stays cheap. The India-specific intent is only used for Indian brands: for any
 * other market the local angle would name the wrong country.
 */
export function onboardingCalls(country: string, personas: [string, string]): OnboardingCall[] {
  const [a, b] = personas;
  return [
    { persona: a, intent: "commercial", count: 3 },
    { persona: b, intent: "comparison", count: 3 },
    country.toUpperCase() === "IN" ? { persona: a, intent: "local", count: 2 } : { persona: a, intent: "informational", count: 2 },
    { persona: b, intent: "transactional", count: 2 },
  ];
}

/**
 * Interleaves suggestions across intents, so the first N (the preselected set) mix
 * intents instead of being five best-of questions from one call.
 */
export function interleaveByIntent<T extends { intent: PromptIntent | null }>(items: T[]): T[] {
  const lanes = new Map<string, T[]>();
  for (const item of items) {
    const key = item.intent ?? "";
    lanes.set(key, [...(lanes.get(key) ?? []), item]);
  }
  const out: T[] = [];
  const queues = [...lanes.values()];
  while (queues.some((q) => q.length > 0)) {
    for (const q of queues) {
      const next = q.shift();
      if (next) out.push(next);
    }
  }
  return out;
}

/** What the wizard shows: merged, deduped, capped and interleaved. */
export function toOnboardingCandidates(
  suggestions: { text: string; topic: string | null; persona: string | null; intent: PromptIntent | null; category: string }[],
  limit = ONBOARDING_TARGET,
): OnboardingCandidate[] {
  return interleaveByIntent(suggestions)
    .slice(0, limit)
    .map((s) => ({ text: s.text, category: s.category, topic: s.topic, persona: s.persona, intent: s.intent }));
}

export type SavedOnboardingPrompt = { text: string; topic: string | null; persona: string | null; intent: PromptIntent | null };

/** Re-validates what the client sends back on save. Unknown or hostile tags are dropped, never trusted. */
export function cleanOnboardingPrompts(
  raw: { text: string; category?: string | null; topic?: unknown; persona?: unknown; intent?: unknown }[],
  maxLength = 300,
): SavedOnboardingPrompt[] {
  const seen = new Set<string>();
  const out: SavedOnboardingPrompt[] = [];
  for (const p of raw) {
    const text = normalizeText(String(p.text ?? "")).slice(0, maxLength);
    if (!text || seen.has(text)) continue;
    seen.add(text);
    out.push({
      text,
      topic: sanitizeLabel(p.topic),
      persona: sanitizeLabel(p.persona),
      intent: isIntent(p.intent) ? p.intent : null,
    });
  }
  return out;
}

export { INTENT_CATEGORY };

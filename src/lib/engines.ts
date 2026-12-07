export const ENGINE_ORDER = [
  "chatgpt",
  "gemini",
  "claude",
  "perplexity",
  "grok",
  "google_ai_mode",
] as const;

export type EngineId = (typeof ENGINE_ORDER)[number];

/**
 * The engines the marketing site and decorative UI show (logo rows, demos, pricing examples). Google AI
 * Mode is tracked in the product but not marketed until it is live; add it here when it is announced.
 */
export const MARKETED_ENGINES = ["chatgpt", "gemini", "claude", "perplexity", "grok"] as const satisfies readonly EngineId[];
export type MarketedEngineId = (typeof MARKETED_ENGINES)[number];

/**
 * Google AI Mode is built but hidden until it is fully live. Customers only ever see the engines above, so
 * any engine count shown to them is capped at how many they can actually use. Plans keep a spare slot in the
 * database for it; enforcement uses the real limit, only the displayed number is capped.
 */
export function visibleEngineLimit(limit: number): number {
  return Math.min(limit, MARKETED_ENGINES.length);
}

/** Engines answered through a licensed search-data provider rather than the vendor's own official API. */
export const PROVIDER_SOURCED_ENGINES: readonly EngineId[] = ["google_ai_mode"];

// Trial workspaces get these engines open with no upgrade needed; the other
// 3 are locked behind a paid plan.
export const TRIAL_ENGINE_IDS: EngineId[] = ["chatgpt"];

export const ENGINE_META: Record<EngineId, { label: string; colorVar: string }> = {
  chatgpt: { label: "ChatGPT", colorVar: "var(--color-engine-chatgpt)" },
  gemini: { label: "Gemini", colorVar: "var(--color-engine-gemini)" },
  claude: { label: "Claude", colorVar: "var(--color-engine-claude)" },
  perplexity: { label: "Perplexity", colorVar: "var(--color-engine-perplexity)" },
  grok: { label: "Grok", colorVar: "var(--color-engine-grok)" },
  google_ai_mode: { label: "Google AI Mode", colorVar: "var(--color-engine-google)" },
};

export function sortByEngineOrder<T extends { id: string }>(items: T[]): T[] {
  return [...items].sort(
    (a, b) =>
      ENGINE_ORDER.indexOf(a.id as EngineId) - ENGINE_ORDER.indexOf(b.id as EngineId),
  );
}

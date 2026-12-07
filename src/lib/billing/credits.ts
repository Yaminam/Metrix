import type { EngineId } from "@/config/engines";
import type { ModelTier } from "@/lib/engines/model-tiers";

/** 1 credit is worth about one US cent of provider cost. Plans are sized in credits. */
export const CREDIT_USD = 0.01;

/**
 * Typical credits one answer costs per engine with web search on, analysis
 * step included. Used for cost PREVIEWS and for holding credits at run start;
 * the real charge is the measured cost of each answer (see costToCredits).
 * Based on list prices (see docs/peec-build-spec.md); recalibrate from real bills.
 */
export const ENGINE_CREDITS_PER_ANSWER: Record<EngineId, number> = {
  chatgpt: 1.9,
  perplexity: 1.3,
  claude: 2.5,
  gemini: 3.9,
  grok: 5.4,
  // One request to our search-data API (~$0.004) plus answer analysis. Recalibrate from real bills.
  google_ai_mode: 1.2,
};

/**
 * The same estimate per model tier. "cheap" is ENGINE_CREDITS_PER_ANSWER; the others add the token-price
 * difference of the stronger model for a typical searched answer (about 15k input tokens of search
 * context and 1.5k output tokens). Recalibrate from real bills once Pro and Advanced runs exist.
 */
export const CREDITS_PER_ANSWER_BY_TIER: Record<ModelTier, Record<EngineId, number>> = {
  cheap: ENGINE_CREDITS_PER_ANSWER,
  upgraded: { chatgpt: 6.8, perplexity: 1.3, claude: 7.0, gemini: 4.5, grok: 7.1, google_ai_mode: 1.2 },
  latest: { chatgpt: 6.1, perplexity: 1.3, claude: 9.3, gemini: 5.4, grok: 7.1, google_ai_mode: 1.2 },
};

export function creditsPerAnswer(engine: EngineId, tier: ModelTier = "cheap"): number {
  return CREDITS_PER_ANSWER_BY_TIER[tier][engine];
}

/** Credits for a measured USD cost (rounded to 2 decimals, never negative). */
export function costToCredits(costUsd: number): number {
  if (!Number.isFinite(costUsd) || costUsd <= 0) return 0;
  return Math.round((costUsd / CREDIT_USD) * 100) / 100;
}

export function creditsToUsd(credits: number): number {
  return Math.round(credits * CREDIT_USD * 10000) / 10000;
}

import type { EngineId } from "@/config/engines";
import type { CheckLocale, EngineCheckResult, EngineConnector, ModelTier } from "@/lib/engines/types";
import { checkOpenAI } from "./openai";
import { checkGemini } from "./gemini";
import { checkClaude } from "./claude";
import { checkPerplexity } from "./perplexity";
import { checkGrok } from "./grok";
import { checkGoogleAiMode } from "./google-ai-mode";

const CONNECTORS: Record<EngineId, EngineConnector> = {
  chatgpt: checkOpenAI,
  gemini: checkGemini,
  claude: checkClaude,
  perplexity: checkPerplexity,
  grok: checkGrok,
  google_ai_mode: checkGoogleAiMode,
};

/**
 * Longest prompt text ever sent to an engine. Credits are held from a per-answer estimate and a run
 * is never charged more than what was held, so an oversized prompt (written straight through the API)
 * would otherwise turn into provider cost nobody pays for. Matches the database limit on prompts.text.
 */
export const MAX_CHECK_PROMPT_CHARS = 500;

/** Trims and caps prompt text to MAX_CHECK_PROMPT_CHARS. */
export function clampPromptText(text: string): string {
  const t = String(text ?? "").trim();
  return t.length > MAX_CHECK_PROMPT_CHARS ? t.slice(0, MAX_CHECK_PROMPT_CHARS) : t;
}

export async function runCheck(
  engineId: EngineId,
  promptText: string,
  tier: ModelTier,
  locale: CheckLocale,
): Promise<EngineCheckResult> {
  const connector = CONNECTORS[engineId];
  return connector(clampPromptText(promptText), tier, locale);
}

export type { CheckLocale } from "@/lib/engines/types";
export type { ModelTier } from "@/lib/engines/model-tiers";
export { EngineConfigError, EngineApiError } from "@/lib/engines/types";

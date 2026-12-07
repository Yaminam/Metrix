import "server-only";
// Google AI Mode / AI Overviews through our own search-data API. Google offers no official API for
// either, so this is the one engine not answered by the vendor itself; the product labels it that way
// (PROVIDER_SOURCED_ENGINES in lib/engines.ts).
//
// ⚠ CONTRACT PENDING: the request and response shapes below are placeholders until the API's real
// contract is known. Everything else (engine id, credits, plan limits, key check, analysis, UI) is wired.
// To finish: set the request body in buildRequest() and the field names in parseGoogleAiModeResponse(),
// then add a fixture test in tests/engines-parsers.test.ts.
//
// Configuration (server only):
//   GOOGLE_AI_MODE_API_URL       endpoint to POST to
//   GOOGLE_AI_MODE_API_KEY       sent as "Authorization: Bearer <key>" (adjust in buildRequest if different)
//   GOOGLE_AI_MODE_COST_USD      what one request costs us, default 0.004
import { EngineConfigError, EngineApiError, type EngineCheckResult, type CheckLocale, type ModelTier } from "@/lib/engines/types";
import { postJsonWithRetry, normalizeCitations } from "./search-mode";

export const GOOGLE_AI_MODE_MODEL = "google-ai-mode";
const DEFAULT_COST_USD = 0.004;

export function googleAiModeCostUsd(env: Record<string, string | undefined> = process.env): number {
  const raw = (env.GOOGLE_AI_MODE_COST_USD ?? "").trim();
  const v = Number(raw);
  return raw && Number.isFinite(v) && v >= 0 ? v : DEFAULT_COST_USD;
}

/** PLACEHOLDER request: the question plus the brand's market. Replace with the API's real fields. */
export function buildRequest(promptText: string, locale: CheckLocale, apiKey: string): { headers: Record<string, string>; body: unknown } {
  return {
    headers: { Authorization: `Bearer ${apiKey}` },
    body: { query: promptText, country: locale.country, language: locale.language },
  };
}

const firstString = (...vals: unknown[]) => vals.find((v): v is string => typeof v === "string" && v.trim().length > 0) ?? "";

/**
 * PLACEHOLDER parser. Accepts the common shapes (answer / markdown / text, and references / sources /
 * citations as {url,title}) so a first live call can be tried before the contract is pinned down.
 * No AI answer for a query (Google showed none) is an empty rawText, which the analysis records as
 * "not mentioned"; the API should say so explicitly and this should map it once the contract is known.
 */
export function parseGoogleAiModeResponse(data: unknown, costUsd: number): EngineCheckResult {
  const d = (data ?? {}) as Record<string, unknown>;
  const root = (d.result && typeof d.result === "object" ? d.result : d) as Record<string, unknown>;
  const rawText = firstString(root.markdown, root.answer, root.text, root.content);
  const refs = [root.references, root.sources, root.citations].find(Array.isArray) as unknown[] | undefined;
  return {
    rawText,
    citations: normalizeCitations(refs ?? []),
    costUsd,
    searchCostUsd: costUsd,
    webSearchUsed: true,
    model: GOOGLE_AI_MODE_MODEL,
  };
}

export async function checkGoogleAiMode(promptText: string, _tier: ModelTier, locale: CheckLocale): Promise<EngineCheckResult> {
  const url = process.env.GOOGLE_AI_MODE_API_URL;
  const apiKey = process.env.GOOGLE_AI_MODE_API_KEY;
  if (!url) throw new EngineConfigError("GOOGLE_AI_MODE_API_URL is not set");
  if (!apiKey) throw new EngineConfigError("GOOGLE_AI_MODE_API_KEY is not set");
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new EngineConfigError("GOOGLE_AI_MODE_API_URL is not a valid URL");
  }
  if (parsed.protocol !== "https:") throw new EngineConfigError("GOOGLE_AI_MODE_API_URL must use https");

  const req = buildRequest(promptText, locale, apiKey);
  const costUsd = googleAiModeCostUsd();
  // Priced per request: a failed request the API likely billed costs that fixed price.
  const data = await postJsonWithRetry("Google AI Mode", url, req.headers, req.body, { failedCallCostUsd: costUsd });
  const result = parseGoogleAiModeResponse(data, costUsd);
  // The request was answered (and priced), just with nothing in it: it still cost the per-request price.
  if (!result.rawText && result.citations.length === 0) throw new EngineApiError("Google AI Mode returned no answer", costUsd);
  return result;
}

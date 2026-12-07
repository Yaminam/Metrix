import "server-only";
// Perplexity Agent API (the Sonar Chat Completions endpoint is retired: it now answers
// "Sonar is now the Agent API. Use /v1/responses"). Verified 2026-09-26 against
//   https://docs.perplexity.ai/docs/agent-api/migrate-from-sonar/overview
//   https://docs.perplexity.ai/docs/agent-api/quickstart   (POST /v1/agent, aliased as POST /v1/responses)
//   https://docs.perplexity.ai/docs/agent-api/tools/web-search  (tools:[{type:"web_search",user_location:{country}}])
//   https://docs.perplexity.ai/docs/getting-started/pricing  (web_search $0.0025 per call)
// and by one live call: model "perplexity/sonar" ($0.25 in / $2.50 out per 1M) returned
// output[] = search_results{queries[],results[{url,title}]} + message{content[{type:"output_text",text,annotations[]}]}
// and usage{input_tokens,output_tokens,cost{total_cost,tool_calls_cost}}.
//
// Both modes send the web_search tool (search_context_size "low", brand country): a no-tools call
// returned 0 citations. Search off keeps the old result shape (text, citations, cost).
import { EngineConfigError, type EngineCheckResult, type CheckLocale, type ModelTier } from "@/lib/engines/types";
import { modelForTier, SEARCH_FEES, type ModelInfo } from "@/lib/engines/model-tiers";
import { searchEnabled, postJsonWithRetry, normalizeCitations, uniqueStrings, num, tokenCost } from "./search-mode";
import { buildLocaleInstruction } from "@/lib/engines/localize";
import { estimateFailedCallCostUsd } from "@/lib/engines/failure-cost";

const ENDPOINT = "https://api.perplexity.ai/v1/responses";
const MAX_OUTPUT_TOKENS = 1500;

export async function checkPerplexity(promptText: string, tier: ModelTier, locale: CheckLocale): Promise<EngineCheckResult> {

  const apiKey = process.env.PERPLEXITY_API_KEY;
  if (!apiKey) throw new EngineConfigError("PERPLEXITY_API_KEY is not set");

  const search = searchEnabled();
  const info = modelForTier("perplexity", tier);
  const instructions = buildLocaleInstruction(locale);
  // Both modes send the web_search tool, so a billed failed call is assumed to have run one search.
  const failedCallCostUsd = estimateFailedCallCostUsd({
    inputChars: instructions.length + promptText.length,
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    inputPerM: info.inputPerM,
    outputPerM: info.outputPerM,
    searchFeeUsd: SEARCH_FEES.perplexityPerSearch,
  });
  const data = await postJsonWithRetry(
    "Perplexity",
    ENDPOINT,
    { Authorization: `Bearer ${apiKey}` },
    {
      model: info.model,
      instructions,
      input: promptText,
      max_output_tokens: MAX_OUTPUT_TOKENS,
      // Sonar always grounded on the web; the live no-tools call returned zero citations, so both
      // modes send the tool. The search flag only controls how search metadata is reported.
      tools: [{ type: "web_search", search_context_size: "low", user_location: { country: locale.country } }],
    },
    { failedCallCostUsd },
  );
  return parsePerplexityResponse(data, info, search);
}

export function parsePerplexityResponse(data: unknown, info: ModelInfo, search = true): EngineCheckResult {
  const d = (data ?? {}) as Record<string, unknown>;
  const output = Array.isArray(d.output) ? (d.output as Record<string, unknown>[]) : [];

  let rawText = "";
  const rawResults: unknown[] = [];
  const annotationUrls: unknown[] = [];
  const queries: unknown[] = [];
  for (const item of output) {
    if (!item || typeof item !== "object") continue;
    if (item.type === "search_results") {
      if (Array.isArray(item.results)) rawResults.push(...item.results);
      if (Array.isArray(item.queries)) queries.push(...item.queries);
    } else if (item.type === "message" && Array.isArray(item.content)) {
      for (const c of item.content as Record<string, unknown>[]) {
        if (c?.type !== "output_text") continue;
        if (typeof c.text === "string") rawText += (rawText ? "\n" : "") + c.text;
        if (Array.isArray(c.annotations)) annotationUrls.push(...c.annotations);
      }
    }
  }

  // search_results carry titles; annotations (url_citation) are the fallback.
  let citations = normalizeCitations(rawResults);
  if (citations.length === 0) citations = normalizeCitations(annotationUrls);

  const usage = (d.usage ?? {}) as Record<string, unknown>;
  const cost = (usage.cost ?? {}) as Record<string, unknown>;
  const tokensIn = num(usage.input_tokens);
  const tokensOut = num(usage.output_tokens);
  const details = ((usage.tool_calls_details ?? {}) as Record<string, Record<string, unknown>>).search_web;
  const invocations = num(details?.invocation);
  // Prefer what Perplexity billed; fall back to our own estimate.
  const searchCostUsd = search
    ? num(cost.tool_calls_cost) || invocations * SEARCH_FEES.perplexityPerSearch || (citations.length > 0 ? SEARCH_FEES.perplexityPerSearch : 0)
    : num(cost.tool_calls_cost);
  const costUsd = num(cost.total_cost) || tokenCost(tokensIn, tokensOut, info.inputPerM, info.outputPerM) + searchCostUsd;

  return {
    rawText,
    citations,
    costUsd,
    searchCostUsd,
    searchQueries: uniqueStrings(queries),
    webSearchUsed: invocations > 0 || (search && (citations.length > 0 || queries.length > 0)),
    model: info.model,
    tokensIn,
    tokensOut,
  };
}

import "server-only";
// Search mode (WEB_SEARCH_MODE=on): Messages API with the web search server tool.
// Verified 2026-09-26 against
//   https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool
// We use the basic `web_search_20250305` version (newer versions add dynamic
// filtering via code execution, which we do not want on the cheap tier).
// Tool: { type, name:"web_search", max_uses, user_location:{type:"approximate", country, timezone} }.
// Response: server_tool_use blocks (input.query), web_search_tool_result blocks, and text
// blocks whose citations[] are web_search_result_location {url,title,cited_text};
// usage.server_tool_use.web_search_requests. Price: $10 per 1,000 searches plus tokens.
import Anthropic from "@anthropic-ai/sdk";
import { EngineConfigError, EngineApiError, type EngineCheckResult, type CheckLocale, type ModelTier } from "@/lib/engines/types";
import { modelForTier, SEARCH_FEES, type ModelInfo } from "@/lib/engines/model-tiers";
import { searchEnabled, postJsonWithRetry, normalizeCitations, uniqueStrings, num, tokenCost, REQUEST_TIMEOUT_MS } from "./search-mode";
import { buildLocaleInstruction } from "@/lib/engines/localize";
import { estimateFailedCallCostUsd, failedCallCostUsd, type FailedCall } from "@/lib/engines/failure-cost";

// Trial/Starter run Haiku 4.5 (cheap/fast, high-volume tier). Pro/Advanced
// step up to Sonnet 5 for better answer quality.

const MAX_OUTPUT_TOKENS = 1024;
// Same attempt count the SDK used by default (1 + 2 retries), but run here so every billed attempt is counted.
const MAX_ATTEMPTS = 3;
const RETRY_BASE_DELAY_MS = 800;

/** Statuses and failures worth another attempt: rate limits, overload, server errors, timeouts, dropped connections. */
export function retryableSdkError(err: unknown): boolean {
  if (err instanceof Anthropic.APIUserAbortError) return false;
  if (err instanceof Anthropic.APIConnectionError) return true; // includes APIConnectionTimeoutError
  if (err instanceof Anthropic.APIError && typeof err.status === "number") {
    return err.status === 408 || err.status === 409 || err.status === 429 || err.status >= 500;
  }
  return false;
}

/** Maps an Anthropic SDK error onto the generic failure shape (status, timeout or network cause). */
export function sdkFailure(err: unknown): FailedCall {
  if (err instanceof Anthropic.APIConnectionTimeoutError) return { error: { name: "TimeoutError" } };
  if (err instanceof Anthropic.APIUserAbortError) return { error: { name: "AbortError" } };
  if (err instanceof Anthropic.APIConnectionError) return { error: (err as { cause?: unknown }).cause ?? err };
  if (err instanceof Anthropic.APIError && typeof err.status === "number") return { status: err.status };
  return { error: err };
}

export async function checkClaude(promptText: string, tier: ModelTier, locale: CheckLocale): Promise<EngineCheckResult> {

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new EngineConfigError("ANTHROPIC_API_KEY is not set");

  if (searchEnabled()) return checkClaudeWithSearch(apiKey, promptText, tier, locale);

  const { model, inputPerM, outputPerM } = modelForTier("claude", tier);
  // SDK retries are off so the loop below sees (and prices) every attempt; the SDK would retry invisibly.
  const client = new Anthropic({ apiKey, maxRetries: 0, timeout: REQUEST_TIMEOUT_MS });
  const system = buildLocaleInstruction(locale);
  const perCall = estimateFailedCallCostUsd({ inputChars: system.length + promptText.length, maxOutputTokens: MAX_OUTPUT_TOKENS, inputPerM, outputPerM });

  let response;
  let estimatedUsd = 0;
  for (let attempt = 1; ; attempt++) {
    try {
      response = await client.messages.create({
        model,
        max_tokens: MAX_OUTPUT_TOKENS,
        system,
        messages: [{ role: "user", content: promptText }],
      });
      break;
    } catch (err) {
      estimatedUsd += failedCallCostUsd(sdkFailure(err), perCall);
      if (attempt >= MAX_ATTEMPTS || !retryableSdkError(err)) {
        throw new EngineApiError(err instanceof Error ? err.message : "Claude request failed", estimatedUsd);
      }
      await new Promise((resolve) => setTimeout(resolve, RETRY_BASE_DELAY_MS * attempt));
    }
  }

  const text = response.content
    .filter((block): block is Anthropic.TextBlock => block.type === "text")
    .map((block) => block.text)
    .join("\n");

  const costUsd =
    (response.usage.input_tokens / 1_000_000) * inputPerM +
    (response.usage.output_tokens / 1_000_000) * outputPerM;

  return { rawText: text, citations: [], costUsd };
}

const MAX_SEARCHES = 3;
const MAX_SEARCH_OUTPUT_TOKENS = 1500;

export function parseClaudeResponse(data: unknown, info: ModelInfo): EngineCheckResult {
  const d = (data ?? {}) as Record<string, unknown>;
  const content = Array.isArray(d.content) ? (d.content as Record<string, unknown>[]) : [];
  const texts: string[] = [];
  const cited: unknown[] = [];
  const results: unknown[] = [];
  const queries: string[] = [];

  for (const b of content) {
    if (!b || typeof b !== "object") continue;
    if (b.type === "text" && typeof b.text === "string") {
      texts.push(b.text);
      if (Array.isArray(b.citations)) {
        for (const c of b.citations as Record<string, unknown>[]) {
          if (c?.type === "web_search_result_location") cited.push(c);
        }
      }
    } else if (b.type === "server_tool_use" && b.name === "web_search") {
      queries.push(...uniqueStrings([(b.input as Record<string, unknown> | undefined)?.query]));
    } else if (b.type === "web_search_tool_result" && Array.isArray(b.content)) {
      results.push(...b.content);
    }
  }

  let citations = normalizeCitations(cited);
  if (citations.length === 0) citations = normalizeCitations(results);

  const usage = (d.usage ?? {}) as Record<string, unknown>;
  const tokensIn = num(usage.input_tokens);
  const tokensOut = num(usage.output_tokens);
  const requests = num(((usage.server_tool_use ?? {}) as Record<string, unknown>).web_search_requests);
  const searchCostUsd = requests * SEARCH_FEES.anthropicPerSearch;
  return {
    rawText: texts.join(""),
    citations,
    costUsd: tokenCost(tokensIn, tokensOut, info.inputPerM, info.outputPerM) + searchCostUsd,
    searchCostUsd,
    searchQueries: [...new Set(queries)],
    webSearchUsed: requests > 0 || queries.length > 0,
    model: info.model,
    tokensIn,
    tokensOut,
  };
}

async function checkClaudeWithSearch(apiKey: string, promptText: string, tier: ModelTier, locale: CheckLocale): Promise<EngineCheckResult> {
  const info = modelForTier("claude", tier);
  const system = buildLocaleInstruction(locale);
  // One search assumed per billed failed call (up to MAX_SEARCHES may really have run).
  const failedCallCostUsd = estimateFailedCallCostUsd({
    inputChars: system.length + promptText.length,
    maxOutputTokens: MAX_SEARCH_OUTPUT_TOKENS,
    inputPerM: info.inputPerM,
    outputPerM: info.outputPerM,
    searchFeeUsd: SEARCH_FEES.anthropicPerSearch,
  });
  const data = await postJsonWithRetry(
    "Claude",
    "https://api.anthropic.com/v1/messages",
    { "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
    {
      model: info.model,
      max_tokens: MAX_SEARCH_OUTPUT_TOKENS,
      system,
      messages: [{ role: "user", content: promptText }],
      tools: [
        {
          type: "web_search_20250305",
          name: "web_search",
          max_uses: MAX_SEARCHES,
          user_location: { type: "approximate", country: locale.country, timezone: locale.timezone },
        },
      ],
    },
    { failedCallCostUsd },
  );
  return parseClaudeResponse(data, info);
}

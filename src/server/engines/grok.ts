import "server-only";
// Search mode (WEB_SEARCH_MODE=on): xAI Responses API (POST /v1/responses) with the
// server-side `web_search` tool. Verified 2026-09-26 against
//   https://docs.x.ai/docs/guides/tools/search-tools
//   https://docs.x.ai/developers/pricing (web search $5 per 1,000 calls)
//   https://docs.x.ai/docs/models (grok-4.3 $1.25 / $2.50 per 1M tokens)
// The old chat-completions Live Search (search_parameters) is not used.
// The docs list no max-results parameter and no user_location for web_search, so
// neither is sent: the 2-source cap is applied to the returned citations instead.
import { EngineConfigError, type EngineCheckResult, type CheckLocale, type ModelTier } from "@/lib/engines/types";
import { modelForTier, searchModelForTier, SEARCH_FEES, type ModelInfo } from "@/lib/engines/model-tiers";
import { searchEnabled, postJsonWithRetry, postJsonOnce, normalizeCitations, uniqueStrings, num, tokenCost, MAX_ANSWER_OUTPUT_TOKENS } from "./search-mode";
import { buildLocaleInstruction } from "@/lib/engines/localize";
import { estimateFailedCallCostUsd } from "@/lib/engines/failure-cost";

// Trial/Starter run grok-3-mini (cheap/fast). Pro/Advanced step up to
// grok-3. xAI's model catalog has moved fast historically; if either 404s,
// check https://docs.x.ai for the current model names and update
// model-tiers.ts. Pricing here is a rough estimate, not confirmed against
// xAI's published rate card.

export async function checkGrok(promptText: string, tier: ModelTier, locale: CheckLocale): Promise<EngineCheckResult> {

  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) throw new EngineConfigError("XAI_API_KEY is not set");

  if (searchEnabled()) return checkGrokWithSearch(apiKey, promptText, tier, locale);

  const { model, inputPerM, outputPerM } = modelForTier("grok", tier);

  const system = buildLocaleInstruction(locale);
  const failedCallCostUsd = estimateFailedCallCostUsd({ inputChars: system.length + promptText.length, maxOutputTokens: MAX_ANSWER_OUTPUT_TOKENS, inputPerM, outputPerM });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data: any = await postJsonOnce(
    "Grok",
    "https://api.x.ai/v1/chat/completions",
    { Authorization: `Bearer ${apiKey}` },
    {
      model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: promptText },
      ],
      max_tokens: MAX_ANSWER_OUTPUT_TOKENS,
    },
    failedCallCostUsd,
  );
  const text: string = data.choices?.[0]?.message?.content ?? "";
  const inputTokens: number = data.usage?.prompt_tokens ?? 0;
  const outputTokens: number = data.usage?.completion_tokens ?? 0;

  const costUsd = (inputTokens / 1_000_000) * inputPerM + (outputTokens / 1_000_000) * outputPerM;

  return { rawText: text, citations: [], costUsd };
}

export const GROK_MAX_SOURCES = 2;

export function parseGrokResponse(data: unknown, info: ModelInfo): EngineCheckResult {
  const d = (data ?? {}) as Record<string, unknown>;
  const output = Array.isArray(d.output) ? (d.output as Record<string, unknown>[]) : [];
  let text = "";
  const annotations: unknown[] = [];
  const queries: string[] = [];
  let calls = 0;

  for (const item of output) {
    if (!item || typeof item !== "object") continue;
    if (typeof item.type === "string" && item.type.includes("search_call")) {
      calls++;
      const action = (item.action ?? {}) as Record<string, unknown>;
      queries.push(...uniqueStrings(action.queries), ...uniqueStrings([action.query]));
      // Some builds return the query as JSON in `arguments`.
      if (typeof item.arguments === "string") {
        try {
          const a = JSON.parse(item.arguments) as Record<string, unknown>;
          queries.push(...uniqueStrings([a.query]));
        } catch {
          /* ignore */
        }
      }
    } else if (item.type === "message" && Array.isArray(item.content)) {
      for (const part of item.content as Record<string, unknown>[]) {
        if (typeof part?.text === "string") text += (text ? "\n" : "") + part.text;
        if (Array.isArray(part?.annotations)) {
          for (const a of part.annotations as Record<string, unknown>[]) {
            if (a?.type === "url_citation") annotations.push(a);
          }
        }
      }
    }
  }

  let citations = normalizeCitations(annotations, GROK_MAX_SOURCES);
  if (citations.length === 0) citations = normalizeCitations(d.citations, GROK_MAX_SOURCES);

  const usage = (d.usage ?? {}) as Record<string, unknown>;
  const tokensIn = num(usage.input_tokens);
  const tokensOut = num(usage.output_tokens);
  const toolUsage = (usage.server_side_tool_usage ?? d.server_side_tool_usage ?? {}) as Record<string, unknown>;
  const usageCalls = num(toolUsage.SERVER_SIDE_TOOL_WEB_SEARCH) || num(toolUsage.web_search_calls) || num(toolUsage.web_search);
  const billedCalls = Math.max(calls, usageCalls);
  const searchCostUsd = billedCalls * SEARCH_FEES.xaiPerCall;
  return {
    rawText: text,
    citations,
    costUsd: tokenCost(tokensIn, tokensOut, info.inputPerM, info.outputPerM) + searchCostUsd,
    searchCostUsd,
    searchQueries: [...new Set(queries)],
    webSearchUsed: billedCalls > 0 || citations.length > 0,
    model: info.model,
    tokensIn,
    tokensOut,
  };
}

async function checkGrokWithSearch(apiKey: string, promptText: string, tier: ModelTier, locale: CheckLocale): Promise<EngineCheckResult> {
  const info = searchModelForTier("grok", tier);
  const system = buildLocaleInstruction(locale);
  const failedCallCostUsd = estimateFailedCallCostUsd({
    inputChars: system.length + promptText.length,
    maxOutputTokens: MAX_ANSWER_OUTPUT_TOKENS,
    inputPerM: info.inputPerM,
    outputPerM: info.outputPerM,
    searchFeeUsd: SEARCH_FEES.xaiPerCall,
  });
  const data = await postJsonWithRetry(
    "Grok",
    "https://api.x.ai/v1/responses",
    { Authorization: `Bearer ${apiKey}` },
    {
      model: info.model,
      input: [
        { role: "system", content: system },
        { role: "user", content: promptText },
      ],
      tools: [{ type: "web_search" }],
      max_output_tokens: MAX_ANSWER_OUTPUT_TOKENS,
    },
    { failedCallCostUsd },
  );
  return parseGrokResponse(data, info);
}

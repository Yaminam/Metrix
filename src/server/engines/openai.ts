import "server-only";
// Search mode (WEB_SEARCH_MODE=on): OpenAI Responses API with the built-in
// `web_search` tool. Verified 2026-09-26 against
//   https://developers.openai.com/api/docs/guides/tools-web-search
//   https://developers.openai.com/api/docs/models/gpt-4o-mini (lists web_search as a supported tool)
//   https://developers.openai.com/api/docs/pricing (web search $10 / 1k calls)
// Request: { model, instructions, input, tools:[{type:"web_search", user_location:{type:"approximate", country}}],
//            include:["web_search_call.action.sources"] }
// Response: output[] of web_search_call (action.queries, action.sources) and message
// (content[].annotations of type url_citation {url,title}); usage.input_tokens/output_tokens.
import { EngineConfigError, type EngineCheckResult, type CheckLocale, type ModelTier } from "@/lib/engines/types";
import { modelForTier, SEARCH_FEES, type ModelInfo } from "@/lib/engines/model-tiers";
import { searchEnabled, postJsonWithRetry, postJsonOnce, normalizeCitations, uniqueStrings, num, tokenCost, MAX_ANSWER_OUTPUT_TOKENS } from "./search-mode";
import { buildLocaleInstruction } from "@/lib/engines/localize";
import { estimateFailedCallCostUsd } from "@/lib/engines/failure-cost";

export async function checkOpenAI(promptText: string, tier: ModelTier, locale: CheckLocale): Promise<EngineCheckResult> {

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new EngineConfigError("OPENAI_API_KEY is not set");

  if (searchEnabled()) return checkOpenAIWithSearch(apiKey, promptText, tier, locale);

  const { model, inputPerM, outputPerM } = modelForTier("chatgpt", tier);

  const system = buildLocaleInstruction(locale);
  const failedCallCostUsd = estimateFailedCallCostUsd({ inputChars: system.length + promptText.length, maxOutputTokens: MAX_ANSWER_OUTPUT_TOKENS, inputPerM, outputPerM });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data: any = await postJsonOnce(
    "OpenAI",
    "https://api.openai.com/v1/chat/completions",
    { Authorization: `Bearer ${apiKey}` },
    {
      model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: promptText },
      ],
      // Newer models (e.g. gpt-6.1-sol) reject max_tokens; max_completion_tokens works on every model.
      max_completion_tokens: MAX_ANSWER_OUTPUT_TOKENS,
    },
    failedCallCostUsd,
  );
  const text: string = data.choices?.[0]?.message?.content ?? "";
  const inputTokens: number = data.usage?.prompt_tokens ?? 0;
  const outputTokens: number = data.usage?.completion_tokens ?? 0;

  const costUsd = (inputTokens / 1_000_000) * inputPerM + (outputTokens / 1_000_000) * outputPerM;

  return { rawText: text, citations: [], costUsd };
}

export function parseOpenAIResponse(data: unknown, info: ModelInfo): EngineCheckResult {
  const d = (data ?? {}) as Record<string, unknown>;
  const output = Array.isArray(d.output) ? (d.output as Record<string, unknown>[]) : [];
  let text = "";
  const annotations: unknown[] = [];
  const sources: unknown[] = [];
  const queries: string[] = [];
  let searchCalls = 0;

  for (const item of output) {
    if (!item || typeof item !== "object") continue;
    if (item.type === "web_search_call") {
      const action = (item.action ?? {}) as Record<string, unknown>;
      if (action.type === undefined || action.type === "search") searchCalls++;
      queries.push(...uniqueStrings(action.queries), ...uniqueStrings([action.query]));
      if (Array.isArray(action.sources)) sources.push(...action.sources);
    } else if (item.type === "message" && Array.isArray(item.content)) {
      for (const part of item.content as Record<string, unknown>[]) {
        if (part?.type === "output_text" && typeof part.text === "string") {
          text += (text ? "\n" : "") + part.text;
          if (Array.isArray(part.annotations)) {
            for (const a of part.annotations as Record<string, unknown>[]) {
              if (a?.type === "url_citation") annotations.push(a);
            }
          }
        }
      }
    }
  }
  if (!text && typeof d.output_text === "string") text = d.output_text;

  let citations = normalizeCitations(annotations);
  if (citations.length === 0) citations = normalizeCitations(sources);

  const usage = (d.usage ?? {}) as Record<string, unknown>;
  const tokensIn = num(usage.input_tokens);
  const tokensOut = num(usage.output_tokens);
  const searchCostUsd = searchCalls * SEARCH_FEES.openaiPerCall;
  return {
    rawText: text,
    citations,
    costUsd: tokenCost(tokensIn, tokensOut, info.inputPerM, info.outputPerM) + searchCostUsd,
    searchCostUsd,
    searchQueries: [...new Set(queries)],
    webSearchUsed: searchCalls > 0,
    model: info.model,
    tokensIn,
    tokensOut,
  };
}

async function checkOpenAIWithSearch(apiKey: string, promptText: string, tier: ModelTier, locale: CheckLocale): Promise<EngineCheckResult> {
  const info = modelForTier("chatgpt", tier);
  const instructions = buildLocaleInstruction(locale);
  // tool_choice "required": a call that got far enough to bill ran at least one search.
  const failedCallCostUsd = estimateFailedCallCostUsd({
    inputChars: instructions.length + promptText.length,
    maxOutputTokens: MAX_ANSWER_OUTPUT_TOKENS,
    inputPerM: info.inputPerM,
    outputPerM: info.outputPerM,
    searchFeeUsd: SEARCH_FEES.openaiPerCall,
  });
  const data = await postJsonWithRetry(
    "OpenAI",
    "https://api.openai.com/v1/responses",
    { Authorization: `Bearer ${apiKey}` },
    {
      model: info.model,
      instructions,
      input: promptText,
      max_output_tokens: MAX_ANSWER_OUTPUT_TOKENS,
      tools: [{ type: "web_search", user_location: { type: "approximate", country: locale.country } }],
      // Always search: without this the model sometimes answers from memory (seen live), which loses sources.
      tool_choice: "required",
      include: ["web_search_call.action.sources"],
    },
    { failedCallCostUsd },
  );
  return parseOpenAIResponse(data, info);
}

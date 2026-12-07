import "server-only";
// Search mode (WEB_SEARCH_MODE=on): generateContent with the `google_search` grounding tool.
// Verified 2026-09-26 against
//   https://ai.google.dev/gemini-api/docs/google-search
//   https://ai.google.dev/gemini-api/docs/pricing (Gemini 3.x grounding: $14 per 1,000 search queries)
// NOTE: the current docs lead with the newer Interactions API; generateContent with
// tools:[{google_search:{}}] returns candidates[0].groundingMetadata {webSearchQueries,
// groundingChunks[].web{uri,title}}. Confirm with a real key (see report).
// Grounding chunk URIs are vertexaisearch redirect links whose title is the site domain,
// so the domain is taken from the title in that case, and the redirects are then resolved to
// the real URLs (gemini-redirects.ts).
import { EngineConfigError, EngineApiError, type EngineCheckResult, type CheckLocale, type ModelTier } from "@/lib/engines/types";
import { modelForTier, SEARCH_FEES, type ModelInfo } from "@/lib/engines/model-tiers";
import { searchEnabled, postJsonWithRetry, normalizeCitations, uniqueStrings, num, tokenCost, domainOf, MAX_ANSWER_OUTPUT_TOKENS } from "./search-mode";
import { buildLocaleInstruction } from "@/lib/engines/localize";
import { fetchGeminiWithRetry, type FailedCostTally } from "./gemini-client";
import { estimateFailedCallCostUsd } from "@/lib/engines/failure-cost";
import { GROUNDING_REDIRECT_HOST, resolveGroundingCitations } from "./gemini-redirects";

// "-latest" aliases, not pinned version numbers - Google rotates numbered
// models fast (2.0-flash was retired mid-project). Lite tier (trial/starter)
// also has a more generous free-tier rate limit than full Flash, and skips
// extended thinking by default (cheaper, no invisible thinking-token cost).

export async function checkGemini(promptText: string, tier: ModelTier, locale: CheckLocale): Promise<EngineCheckResult> {

  const apiKey = process.env.GOOGLE_API_KEY;
  if (!apiKey) throw new EngineConfigError("GOOGLE_API_KEY is not set");

  if (searchEnabled()) return checkGeminiWithSearch(apiKey, promptText, tier, locale);

  const { model, inputPerM, outputPerM } = modelForTier("gemini", tier);

  const system = buildLocaleInstruction(locale);
  const tally: FailedCostTally = {
    perCallUsd: estimateFailedCallCostUsd({ inputChars: system.length + promptText.length, maxOutputTokens: MAX_ANSWER_OUTPUT_TOKENS, inputPerM, outputPerM }),
    estimatedUsd: 0,
  };
  let res: Response;
  try {
    res = await fetchGeminiWithRetry(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ parts: [{ text: promptText }] }],
        generationConfig: { maxOutputTokens: MAX_ANSWER_OUTPUT_TOKENS },
      },
      tally,
    );
  } catch (err) {
    // Never the raw error: its message could carry the URL, which holds the API key.
    throw new EngineApiError(`Gemini request failed (no response): ${err instanceof Error && err.name ? err.name : "network error"}`, tally.estimatedUsd);
  }

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new EngineApiError(`Gemini request failed (${res.status}): ${body.slice(0, 300)}`, tally.estimatedUsd);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let data: any;
  try {
    data = await res.json();
  } catch (err) {
    // The answer was being generated when the body broke off: billed.
    throw new EngineApiError(`Gemini response could not be read: ${err instanceof Error && err.name ? err.name : "error"}`, tally.estimatedUsd + tally.perCallUsd);
  }
  const text: string =
    data.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
  const inputTokens: number = data.usageMetadata?.promptTokenCount ?? 0;
  // Full Flash (upgraded tier) thinks by default; thoughtsTokenCount is
  // billed as output whenever a model does use it.
  const outputTokens: number =
    (data.usageMetadata?.candidatesTokenCount ?? 0) + (data.usageMetadata?.thoughtsTokenCount ?? 0);

  const costUsd = (inputTokens / 1_000_000) * inputPerM + (outputTokens / 1_000_000) * outputPerM;

  return { rawText: text, citations: [], costUsd };
}

export function parseGeminiResponse(data: unknown, info: ModelInfo): EngineCheckResult {
  const d = (data ?? {}) as Record<string, unknown>;
  const cand = (Array.isArray(d.candidates) ? d.candidates[0] : undefined) as Record<string, unknown> | undefined;
  const parts = ((cand?.content as Record<string, unknown> | undefined)?.parts ?? []) as { text?: unknown; thought?: unknown }[];
  const text = Array.isArray(parts) ? parts.filter((p) => !p?.thought).map((p) => (typeof p?.text === "string" ? p.text : "")).join("") : "";

  const gm = (cand?.groundingMetadata ?? {}) as Record<string, unknown>;
  const queries = uniqueStrings(gm.webSearchQueries);
  const chunks = Array.isArray(gm.groundingChunks) ? (gm.groundingChunks as Record<string, unknown>[]) : [];
  const web = chunks.map((c) => (c?.web ?? {}) as Record<string, unknown>);
  const citations = normalizeCitations(web).map((c) => {
    if (domainOf(c.url) === GROUNDING_REDIRECT_HOST && c.title && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(c.title)) {
      return { ...c, domain: c.title.toLowerCase().replace(/^www\./, "") };
    }
    return c;
  });

  const usage = (d.usageMetadata ?? {}) as Record<string, unknown>;
  const tokensIn = num(usage.promptTokenCount) + num(usage.toolUsePromptTokenCount);
  // thoughtsTokenCount is billed as output.
  const tokensOut = num(usage.candidatesTokenCount) + num(usage.thoughtsTokenCount);
  const grounded = queries.length > 0 || chunks.length > 0;
  const billableQueries = grounded ? Math.max(queries.length, 1) : 0;
  const searchCostUsd = billableQueries * SEARCH_FEES.geminiPerQuery;
  return {
    rawText: text,
    citations,
    costUsd: tokenCost(tokensIn, tokensOut, info.inputPerM, info.outputPerM) + searchCostUsd,
    searchCostUsd,
    searchQueries: queries,
    webSearchUsed: grounded,
    model: info.model,
    tokensIn,
    tokensOut,
  };
}

async function checkGeminiWithSearch(apiKey: string, promptText: string, tier: ModelTier, locale: CheckLocale): Promise<EngineCheckResult> {
  const info = modelForTier("gemini", tier);
  const system = buildLocaleInstruction(locale);
  // One grounding query assumed per billed failed call.
  const failedCallCostUsd = estimateFailedCallCostUsd({
    inputChars: system.length + promptText.length,
    maxOutputTokens: MAX_ANSWER_OUTPUT_TOKENS,
    inputPerM: info.inputPerM,
    outputPerM: info.outputPerM,
    searchFeeUsd: SEARCH_FEES.geminiPerQuery,
  });
  const data = await postJsonWithRetry(
    "Gemini",
    `https://generativelanguage.googleapis.com/v1beta/models/${info.model}:generateContent`,
    { "x-goog-api-key": apiKey },
    {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: promptText }] }],
      tools: [{ google_search: {} }],
      generationConfig: { maxOutputTokens: MAX_ANSWER_OUTPUT_TOKENS },
    },
    { failedCallCostUsd },
  );
  const parsed = parseGeminiResponse(data, info);
  return { ...parsed, citations: await resolveGroundingCitations(parsed.citations) };
}

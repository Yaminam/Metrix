import { EngineApiError, type Citation } from "@/lib/engines/types";
import { failedCallCostUsd } from "@/lib/engines/failure-cost";

// WEB_SEARCH_MODE=on turns on every provider's official web search tool.
// Anything else (including unset) keeps the pre-search behaviour unchanged.
export function searchEnabled(): boolean {
  return (process.env.WEB_SEARCH_MODE ?? "").trim().toLowerCase() === "on";
}

export const REQUEST_TIMEOUT_MS = 60_000;

/**
 * Output cap per answer, so one answer cannot run up an unbounded bill. Generous on purpose: on
 * reasoning/thinking models (grok-4.x, Gemini flash) hidden reasoning tokens count toward it too.
 */
export const MAX_ANSWER_OUTPUT_TOKENS = 4096;
const RETRY_STATUS = new Set([429, 500, 502, 503, 504]);
const RETRY_DELAY_MS = 1500;
export const MAX_CITATIONS = 30;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// POST JSON with a 60s timeout and one retry (with backoff) on 429/5xx or a
// network error. Error text never includes headers or the request URL, so API
// keys (Gemini passes its key in the URL) cannot leak into messages.
// `failedCallCostUsd` is the estimated cost of one call the provider likely billed although it failed
// (timeout, 5xx, dropped connection; see failure-cost.ts). Every such attempt, retries included, is
// added up and carried on the thrown EngineApiError. A successful call is returned unchanged.
export async function postJsonWithRetry(
  label: string,
  url: string,
  headers: Record<string, string>,
  body: unknown,
  opts: { retryDelayMs?: number; failedCallCostUsd?: number } = {},
): Promise<unknown> {
  const retryDelayMs = opts.retryDelayMs ?? RETRY_DELAY_MS;
  const perCall = opts.failedCallCostUsd ?? 0;
  let lastStatus = 0;
  let lastBody = "";
  let estimatedCostUsd = 0;
  for (let attempt = 1; attempt <= 2; attempt++) {
    let answered = false;
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      answered = res.ok;
      if (res.ok) return await res.json();
      lastStatus = res.status;
      lastBody = (await res.text().catch(() => "")).slice(0, 300);
      estimatedCostUsd += failedCallCostUsd({ status: res.status }, perCall);
      if (!RETRY_STATUS.has(res.status)) break;
    } catch (err) {
      lastStatus = 0;
      lastBody = err instanceof Error && err.name ? err.name : "network error";
      // A 2xx whose body could not be read (dropped or timed out mid-answer) was being generated: billed.
      estimatedCostUsd += failedCallCostUsd(answered ? { afterResponse: true } : { error: err }, perCall);
    }
    if (attempt === 1) await sleep(retryDelayMs);
  }
  throw new EngineApiError(`${label} request failed (${lastStatus || "no response"}): ${lastBody}`, estimatedCostUsd);
}

/**
 * One POST with no retry (the legacy search-off connectors). A non-2xx throws EngineApiError with the
 * provider's status and body; a timeout, 5xx or dropped connection also carries `perCallUsd` (estimated).
 */
export async function postJsonOnce(label: string, url: string, headers: Record<string, string>, body: unknown, perCallUsd: number): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
  } catch (err) {
    throw new EngineApiError(`${label} request failed (no response): ${err instanceof Error && err.name ? err.name : "network error"}`, failedCallCostUsd({ error: err }, perCallUsd));
  }
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new EngineApiError(`${label} request failed (${res.status}): ${text.slice(0, 300)}`, failedCallCostUsd({ status: res.status }, perCallUsd));
  }
  try {
    return await res.json();
  } catch (err) {
    throw new EngineApiError(`${label} response could not be read: ${err instanceof Error && err.name ? err.name : "error"}`, failedCallCostUsd({ afterResponse: true }, perCallUsd));
  }
}

export function domainOf(url: string): string | undefined {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "") || undefined;
  } catch {
    return undefined;
  }
}

// Normalise anything citation-like into {url,title,domain}: http(s) only,
// deduped by URL, order kept, capped. Never throws on odd input.
export function normalizeCitations(items: unknown, max = MAX_CITATIONS): Citation[] {
  const out: Citation[] = [];
  const seen = new Set<string>();
  if (!Array.isArray(items)) return out;
  for (const it of items) {
    let url: unknown;
    let title: unknown;
    if (typeof it === "string") url = it;
    else if (it && typeof it === "object") {
      const o = it as Record<string, unknown>;
      url = o.url ?? o.uri;
      title = o.title;
    }
    if (typeof url !== "string") continue;
    url = url.trim();
    if (!/^https?:\/\//i.test(url as string) || seen.has(url as string)) continue;
    seen.add(url as string);
    const domain = domainOf(url as string);
    out.push({
      url: url as string,
      ...(typeof title === "string" && title.trim() ? { title: title.trim() } : {}),
      ...(domain ? { domain } : {}),
    });
    if (out.length >= max) break;
  }
  return out;
}

export function uniqueStrings(items: unknown): string[] {
  if (!Array.isArray(items)) return [];
  return [...new Set(items.filter((s): s is string => typeof s === "string" && s.trim().length > 0).map((s) => s.trim()))];
}

export function num(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

export function tokenCost(tokensIn: number, tokensOut: number, inputPerM: number, outputPerM: number): number {
  return (tokensIn / 1_000_000) * inputPerM + (tokensOut / 1_000_000) * outputPerM;
}

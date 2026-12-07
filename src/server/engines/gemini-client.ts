import { failedCallCostUsd } from "@/lib/engines/failure-cost";
import { REQUEST_TIMEOUT_MS } from "./search-mode";

// Gemini returns 503 "model is currently experiencing high demand" fairly
// often under normal load, and 429 on rate limits - both are transient, not
// real failures. Retry a few times with backoff before giving up, instead of
// failing the check on the first overload response.

const RETRYABLE_STATUS = new Set([429, 503]);
const MAX_ATTEMPTS = 3;
const BASE_DELAY_MS = 800;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Running estimate of what failed attempts likely cost (see failure-cost.ts). Pass one in to have every
 * attempt that hit a 5xx or a network failure after sending (retries included) added to `estimatedUsd`.
 */
export type FailedCostTally = { perCallUsd: number; estimatedUsd: number };

export async function fetchGeminiWithRetry(url: string, body: object, tally?: FailedCostTally): Promise<Response> {
  let lastRes!: Response;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      lastRes = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        // Same per-attempt limit as every other engine: a request that never answers must not hang the run.
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      if (tally) tally.estimatedUsd += failedCallCostUsd({ error: err }, tally.perCallUsd);
      throw err;
    }
    if (tally && !lastRes.ok) tally.estimatedUsd += failedCallCostUsd({ status: lastRes.status }, tally.perCallUsd);

    if (lastRes.ok || !RETRYABLE_STATUS.has(lastRes.status) || attempt === MAX_ATTEMPTS) {
      return lastRes;
    }

    await sleep(BASE_DELAY_MS * attempt);
  }

  return lastRes;
}

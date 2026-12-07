// What a failed engine call probably cost us. A call that throws before the provider reports usage
// (HTTP error, timeout, dropped connection) used to count as $0, so answers that fail on purpose
// (prompts built to time out, say) cost the platform money without counting toward the run's charge,
// its cost ceiling or the global spend. This estimates that cost for the failures a provider likely bills.
//
// Likely billed: the request reached the provider and it started (or may have started) generating:
//   - a timeout or abort (our AbortSignal.timeout fires after the request was sent),
//   - a 5xx response,
//   - the connection dropping mid-response (reset, socket closed, body read failed after a 2xx).
// Not billed: the provider refused the request or never got it:
//   - any 4xx (bad request, auth, rate limit 429, content policy),
//   - connection refused, DNS failure, TLS failure or a connect timeout (nothing was sent),
//   - a request we could not even build (fetch throws a bare TypeError with no network cause).
// An unrecognised network error counts as billed: we cannot show nothing was sent, and the customer's
// share stays capped by the run's hold like every other failure.

/** Error codes (Node / undici) meaning the request never reached the provider. */
const NOT_SENT_CODES = new Set([
  "ECONNREFUSED",
  "ENOTFOUND",
  "EAI_AGAIN",
  "EAI_NONAME",
  "ENETUNREACH",
  "EHOSTUNREACH",
  "EADDRNOTAVAIL",
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_INVALID_ARG",
  "ERR_INVALID_URL",
  "CERT_HAS_EXPIRED",
  "DEPTH_ZERO_SELF_SIGNED_CERT",
  "SELF_SIGNED_CERT_IN_CHAIN",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "ERR_TLS_CERT_ALTNAME_INVALID",
]);

const BILLED_ERROR_NAMES = new Set(["TimeoutError", "AbortError"]);

/** Rough token count of text sent to a model: ~4 characters per token. */
export const CHARS_PER_TOKEN = 4;

export type FailedCall = {
  /** HTTP status of the provider's response, when one arrived. */
  status?: number;
  /** What fetch / the SDK threw, when no usable response arrived. */
  error?: unknown;
  /** True when a 2xx arrived but reading its body failed (the answer was being generated). */
  afterResponse?: boolean;
};

function errorCode(err: unknown): string | undefined {
  if (!err || typeof err !== "object") return undefined;
  const code = (err as { code?: unknown }).code;
  return typeof code === "string" ? code : undefined;
}

/** True when the provider likely billed for this failed call. */
export function failureLikelyBilled(call: FailedCall): boolean {
  if (call.afterResponse) return true;
  if (typeof call.status === "number" && call.status > 0) return call.status >= 500;
  const err = call.error;
  if (err === undefined || err === null) return false;
  // Walk the error and its causes (undici wraps the socket error as `cause` of "fetch failed").
  let e: unknown = err;
  for (let depth = 0; e && typeof e === "object" && depth < 5; depth++) {
    const name = (e as { name?: unknown }).name;
    if (typeof name === "string" && BILLED_ERROR_NAMES.has(name)) return true;
    const code = errorCode(e);
    if (code && NOT_SENT_CODES.has(code)) return false;
    if (code && /^(ERR_TLS_|CERT_)/.test(code)) return false;
    e = (e as { cause?: unknown }).cause;
  }
  // fetch rejects with a bare TypeError (no network cause) when the request itself is invalid.
  if (err instanceof TypeError && !(err as { cause?: unknown }).cause) return false;
  return true;
}

export type CallPrice = {
  /** Characters of everything sent as input: system instruction plus prompt. */
  inputChars: number;
  /** The output cap sent with the request (the most it could have generated). */
  maxOutputTokens: number;
  inputPerM: number;
  outputPerM: number;
  /** Search / tool fee for one call, when search is on. */
  searchFeeUsd?: number;
  /** A provider priced per call, not per token: this replaces the token estimate. */
  fixedCostUsd?: number;
};

/**
 * Upper-end estimate of what one billed failed call cost: input tokens (chars / 4) at the input rate,
 * the full output cap at the output rate, plus one search fee. Fixed-price providers use their price.
 */
export function estimateFailedCallCostUsd(p: CallPrice): number {
  if (p.fixedCostUsd !== undefined) return Math.max(Number(p.fixedCostUsd) || 0, 0);
  const tokensIn = Math.ceil(Math.max(p.inputChars, 0) / CHARS_PER_TOKEN);
  const tokensOut = Math.max(p.maxOutputTokens, 0);
  const cost = (tokensIn / 1_000_000) * p.inputPerM + (tokensOut / 1_000_000) * p.outputPerM + Math.max(p.searchFeeUsd ?? 0, 0);
  return Number.isFinite(cost) ? cost : 0;
}

/** Estimated cost of a failed call: the per-call estimate when the provider likely billed, else 0. */
export function failedCallCostUsd(call: FailedCall, perCallUsd: number): number {
  return failureLikelyBilled(call) ? Math.max(perCallUsd, 0) : 0;
}

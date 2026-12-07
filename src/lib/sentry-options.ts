import type { ErrorEvent, init } from "@sentry/nextjs";

// @sentry/nextjs does not export the transaction event type, so take it from the option that receives it.
type TransactionEvent = Parameters<NonNullable<NonNullable<Parameters<typeof init>[0]>["beforeSendTransaction"]>>[0];

/**
 * Shared Sentry settings. Errors and light tracing only: session replay is
 * deliberately NOT enabled, because replays would capture customers' brand
 * names, prompts and AI answers. sendDefaultPii is off, and beforeSend strips
 * anything that could identify a person or carry customer content.
 */
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

// API keys, tokens and JWTs that a provider or SDK error message can echo back.
const SECRET_PATTERNS: RegExp[] = [
  /\bsk-ant-[A-Za-z0-9_-]{8,}/g, // Anthropic
  /\bsk-(?:proj-)?[A-Za-z0-9_-]{16,}/g, // OpenAI
  /\bxai-[A-Za-z0-9]{16,}/g, // xAI
  /\bpplx-[A-Za-z0-9]{16,}/g, // Perplexity
  /\bsbp_[A-Za-z0-9]{16,}/g, // Supabase management
  /\bre_[A-Za-z0-9_]{16,}/g, // Resend
  /\bAIza[0-9A-Za-z_-]{20,}/g, // Google API key
  /\bAQ\.[A-Za-z0-9_-]{16,}/g, // Google
  /\bgh[pousr]_[A-Za-z0-9]{20,}/g, // GitHub
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, // JWT (Supabase keys, sessions)
  /\bBearer\s+[A-Za-z0-9._~+/=-]{12,}/gi,
];

// A share-report link is a full credential and an invite link is too: /reports/<token> and /invite/<token>
// can appear in request URLs, breadcrumbs, spans, transaction names and referrer headers.
const PATH_TOKEN = /(\/(?:invite|reports)\/)[A-Za-z0-9_-]{24,}/g;

export function scrub(value: string) {
  let out = value.replace(EMAIL, "[email]").replace(PATH_TOKEN, "$1[token]");
  for (const re of SECRET_PATTERNS) out = out.replace(re, "[secret]");
  return out;
}

const SENSITIVE_KEY = /pass(word)?|secret|token|api[_-]?key|authorization|cookie|credential|service[_-]?role/i;

/** Redacts strings and sensitive-looking keys anywhere in an object tree (bounded depth). */
export function scrubDeep<T>(value: T, depth = 0): T {
  if (typeof value === "string") return scrub(value) as unknown as T;
  if (depth > 6 || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((v) => scrubDeep(v, depth + 1)) as unknown as T;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = SENSITIVE_KEY.test(k) ? "[filtered]" : scrubDeep(v, depth + 1);
  }
  return out as T;
}

export function scrubEvent(event: ErrorEvent): ErrorEvent | null {
  if (event.user) event.user = { id: event.user.id };
  if (event.request) {
    delete event.request.cookies;
    delete event.request.data;
    if (event.request.headers) {
      for (const h of Object.keys(event.request.headers)) {
        if (/^(cookie|authorization|x-forwarded-for|x-real-ip)$/i.test(h)) delete event.request.headers[h];
        else if (typeof event.request.headers[h] === "string") event.request.headers[h] = scrub(event.request.headers[h]); // e.g. Referer
      }
    }
    if (event.request.query_string && typeof event.request.query_string === "string") event.request.query_string = "[filtered]";
    if (event.request.url) event.request.url = scrub(event.request.url);
  }
  if (event.message) event.message = scrub(event.message);
  for (const ex of event.exception?.values ?? []) {
    if (ex.value) ex.value = scrub(ex.value);
    for (const frame of ex.stacktrace?.frames ?? []) {
      if (frame.vars) frame.vars = scrubDeep(frame.vars);
    }
  }
  if (event.breadcrumbs) event.breadcrumbs = scrubDeep(event.breadcrumbs);
  if (event.extra) event.extra = scrubDeep(event.extra);
  if (event.contexts) event.contexts = scrubDeep(event.contexts);
  if (event.tags) event.tags = scrubDeep(event.tags);
  return event;
}

/** Performance transactions: the URL, the transaction name and every span can carry a path token. */
export function scrubTransaction(event: TransactionEvent): TransactionEvent | null {
  if (event.user) event.user = { id: event.user.id };
  if (event.transaction) event.transaction = scrub(event.transaction);
  if (event.request) {
    delete event.request.cookies;
    delete event.request.data;
    if (event.request.headers) {
      for (const h of Object.keys(event.request.headers)) {
        if (/^(cookie|authorization|x-forwarded-for|x-real-ip)$/i.test(h)) delete event.request.headers[h];
        else if (typeof event.request.headers[h] === "string") event.request.headers[h] = scrub(event.request.headers[h]);
      }
    }
    if (event.request.query_string && typeof event.request.query_string === "string") event.request.query_string = "[filtered]";
    if (event.request.url) event.request.url = scrub(event.request.url);
  }
  for (const span of event.spans ?? []) {
    if (span.description) span.description = scrub(span.description);
    if (span.data) span.data = scrubDeep(span.data);
  }
  if (event.breadcrumbs) event.breadcrumbs = scrubDeep(event.breadcrumbs);
  if (event.extra) event.extra = scrubDeep(event.extra);
  if (event.contexts) event.contexts = scrubDeep(event.contexts);
  if (event.tags) event.tags = scrubDeep(event.tags);
  return event;
}

export const sentryOptions = {
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  enabled: Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN) && process.env.NODE_ENV === "production",
  environment: process.env.NODE_ENV,
  tracesSampleRate: 0.1,
  sendDefaultPii: false,
  beforeSend: scrubEvent,
  beforeSendTransaction: scrubTransaction,
};

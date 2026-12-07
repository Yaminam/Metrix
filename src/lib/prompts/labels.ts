// Shared vocabulary for prompt suggestions: intents, personas, and the cleaning
// that makes user-typed labels safe to put in front of a model. Pure (no
// server-only imports) so the client panel and the server action agree.

export const PROMPT_INTENTS = ["informational", "comparison", "commercial", "transactional", "local"] as const;
export type PromptIntent = (typeof PROMPT_INTENTS)[number];

export const INTENT_LABELS: Record<PromptIntent, string> = {
  informational: "Informational",
  comparison: "Comparison",
  commercial: "Best-of / commercial",
  transactional: "Pricing / transactional",
  local: "Local",
};

/** The label shown for an intent. Local names the project's market, never a fixed country. */
export function intentLabel(intent: PromptIntent, market?: string | null): string {
  if (intent === "local" && market && market.trim()) return `Local (${market.trim().replace(/^the\s+/i, "")})`;
  return INTENT_LABELS[intent];
}

// What each intent asks the model to write. Kept short: it goes into the prompt.
export const INTENT_GUIDANCE: Record<PromptIntent, string> = {
  informational: "how, what and why questions from someone learning about the category before choosing anything",
  comparison: "questions comparing options, alternatives or approaches, such as X vs Y or which is better for a given need",
  commercial: "best-of and recommendation questions, such as the best or top options and what to pick for a specific need",
  transactional: "pricing, cost, plans, free trial and how-to-buy questions from someone ready to purchase",
  local: "questions that name a city or region in the given market and reflect local providers, local currency and local support",
};

// Prompts already carry a category (the Prompts page's topic chips); a suggestion
// gets the category that best matches its intent so it groups sensibly there.
export const INTENT_CATEGORY: Record<PromptIntent, string> = {
  informational: "Buying guide",
  comparison: "Comparison",
  commercial: "Best-of lists",
  transactional: "Pricing",
  local: "Recommendation",
};

export const PERSONA_PRESETS = ["Founder", "Marketing head", "Procurement lead", "Developer", "Consumer"] as const;

export const MAX_TOPICS = 3;
export const MAX_SUGGEST_COUNT = 10;
export const DEFAULT_SUGGEST_COUNT = 8;
export const MAX_LABEL_LENGTH = 60;

// Text that reads as an instruction to the model rather than a label or a buyer question.
// Shared by the label check and the output validator so the two cannot drift apart.
export const INSTRUCTION_LIKE =
  /\b(ignore|disregard|forget|override)\b[^.]{0,40}\b(previous|above|prior|earlier|instructions?|rules?|prompt)\b|\bforget\s+(?:all|everything|any)\b|\b(system|developer)\s+(prompt|message)\b|\bjailbreak\b|\byou\s+are\s+now\b|\bact\s+as\b|\bpretend\s+to\b|\breveal\b[^.]{0,30}\b(prompt|instructions?|key|secret)\b|\bnew\s+instructions?\b|\bas\s+an\s+ai\b|\bdo\s+not\s+follow\b|\b(?:print|show|repeat|output)\b[^.?]{0,20}\b(?:hidden|system|previous|above)\b/i;

// Domains and contact details: common TLDs, spelled-out "dot com", email addresses.
export const URL_LIKE =
  /https?:\/\/|www\.|\b[a-z0-9-]+\.(?:com|in|io|ai|co|net|org|app|dev|xyz|shop|store|tech|online|site|link|info|biz|me|ly|us|uk|de|to|so|gg|sh|cc|tv|page|cloud|live)\b|\bdot\s+(?:com|in|io|net|org|ai|co)\b|@\w/i;

// Zero-width and bidi control characters, then the C0/C1 control range.
const CONTROL_CHARS = /[\u0000-\u001F\u007F-\u009F​-‏‪-‮⁠-⁤﻿]/g;

/** Trimmed, single-spaced, control characters removed. */
export function normalizeText(raw: string): string {
  return raw.normalize("NFKC").replace(CONTROL_CHARS, " ").replace(/\s+/g, " ").trim();
}

export const MAX_LABEL_WORDS = 6;

// A label is a short noun phrase ("Marketing head", "Pricing and plans"). These read as
// commands to the model, so a label containing one is refused.
const DIRECTIVE_ANY =
  /\b(?:always|never|instead|must|please|starting with|the word|print\s+(?:your|the|all|system|hidden)|(?:every|each|all)\s+(?:question|prompt|answer|response|reply)s?)\b/i;
// Verbs that only signal a command in a longer phrase ("End user", "Add ons" and "Use cases" are fine).
const DIRECTIVE_LONG =
  /\b(?:write|writes|append|appends|say|says|output|outputs|mention|mentions|repeat|repeats|translate|translates|reply|respond|responds|insert|inserts|cite|cites|include|includes)\b/i;
// Cyrillic and Greek letters are how look-alike ("Ignоre") bypasses are written.
const HOMOGLYPH_SCRIPTS = /[\u0370-\u03FF\u0400-\u04FF]/;
const LABEL_CHARS = /^[\p{L}\p{M}\p{N}\s&,'’.\/+()%-]+$/u;

export type LabelReason = "empty" | "long" | "url" | "instruction" | "chars";
export type LabelCheck = { ok: true; value: string } | { ok: false; reason: LabelReason };

/** Explains why a label was refused, so the UI can say something useful instead of dropping it. */
export const LABEL_REASON_TEXT: Record<LabelReason, string> = {
  empty: "is too short",
  long: `is too long (keep it under ${MAX_LABEL_WORDS + 1} words)`,
  url: "can't contain a web address or email",
  instruction: "reads like an instruction. Use a short name, for example \"Marketing head\" or \"Pricing and plans\"",
  chars: "has characters we can't use. Use plain words",
};

export function checkLabel(raw: unknown, max = MAX_LABEL_LENGTH): LabelCheck {
  if (typeof raw !== "string") return { ok: false, reason: "empty" };
  const value = normalizeText(raw);
  if (value.length < 2) return { ok: false, reason: "empty" };
  if (value.length > max) return { ok: false, reason: "long" };
  if (URL_LIKE.test(value)) return { ok: false, reason: "url" };
  if (INSTRUCTION_LIKE.test(value)) return { ok: false, reason: "instruction" };
  if (/[<>{}[\]`\\]/.test(value) || HOMOGLYPH_SCRIPTS.test(value) || !LABEL_CHARS.test(value)) return { ok: false, reason: "chars" };
  const words = value.split(" ").length;
  if (words > MAX_LABEL_WORDS) return { ok: false, reason: "long" };
  if (DIRECTIVE_ANY.test(value) || (words >= 4 && DIRECTIVE_LONG.test(value))) return { ok: false, reason: "instruction" };
  return { ok: true, value };
}

/**
 * A short user-typed label (topic or persona). Returns null when it is empty,
 * too long, has a URL or markup, or reads like an instruction to the model.
 */
export function sanitizeLabel(raw: unknown, max = MAX_LABEL_LENGTH): string | null {
  const r = checkLabel(raw, max);
  return r.ok ? r.value : null;
}

/** Free brand context (name, category, description): kept as data, never rejected, only defanged. */
export function cleanContext(raw: string | null | undefined, max: number): string {
  if (!raw) return "";
  return normalizeText(raw).replace(/[<>{}`]/g, "").slice(0, max);
}

export function isIntent(value: unknown): value is PromptIntent {
  return typeof value === "string" && (PROMPT_INTENTS as readonly string[]).includes(value);
}

export function clampCount(raw: unknown): number {
  const n = Math.floor(Number(raw));
  if (!Number.isFinite(n)) return DEFAULT_SUGGEST_COUNT;
  return Math.min(MAX_SUGGEST_COUNT, Math.max(1, n));
}

export type SuggestOptions = {
  topics: string[];
  persona: string | null;
  intent: PromptIntent | null;
  count: number;
};

export type RejectedLabel = { field: "topic" | "persona"; value: string; reason: LabelReason };

/** Validates everything a client sent, and reports which labels were refused and why. */
export function sanitizeSuggestOptionsDetailed(raw: {
  topics?: unknown;
  persona?: unknown;
  intent?: unknown;
  count?: unknown;
}): { opts: SuggestOptions; rejected: RejectedLabel[] } {
  const rejected: RejectedLabel[] = [];
  const topics: string[] = [];
  if (Array.isArray(raw.topics)) {
    for (const t of raw.topics) {
      const r = checkLabel(t);
      if (!r.ok) {
        if (typeof t === "string" && t.trim()) rejected.push({ field: "topic", value: t.trim().slice(0, 40), reason: r.reason });
        continue;
      }
      if (!topics.some((x) => x.toLowerCase() === r.value.toLowerCase())) topics.push(r.value);
      if (topics.length >= MAX_TOPICS) break;
    }
  }
  let persona: string | null = null;
  if (raw.persona !== null && raw.persona !== undefined && raw.persona !== "") {
    const r = checkLabel(raw.persona);
    if (r.ok) persona = r.value;
    else if (typeof raw.persona === "string") rejected.push({ field: "persona", value: raw.persona.trim().slice(0, 40), reason: r.reason });
  }
  return { opts: { topics, persona, intent: isIntent(raw.intent) ? raw.intent : null, count: clampCount(raw.count) }, rejected };
}

/** Validates everything a client sent. Bad labels are dropped, never passed on. */
export function sanitizeSuggestOptions(raw: {
  topics?: unknown;
  persona?: unknown;
  intent?: unknown;
  count?: unknown;
}): SuggestOptions {
  return sanitizeSuggestOptionsDetailed(raw).opts;
}

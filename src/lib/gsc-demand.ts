import type { GscQuery } from "@/lib/gsc-csv";

// "Search Console demand": impressions per month for queries that resemble a tracked
// prompt, taken from the customer's OWN Search Console data. It is not search volume
// and says nothing about how often the prompt is asked of an AI assistant.

const STOP = new Set([
  "the", "and", "for", "are", "was", "how", "what", "which", "who", "why", "when", "where", "does", "can", "should",
  "you", "your", "with", "that", "this", "any", "some", "best", "top", "good", "there", "from", "into", "about", "vs", "versus",
  "compare", "recommend", "recommended", "suggest", "please", "tell", "give", "list", "india",
]);

export function contentWords(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2 && !STOP.has(w)),
  );
}

/** A query matches a prompt when they share at least 2 content words and most of the shorter one. */
export function overlaps(a: Set<string>, b: Set<string>): boolean {
  if (a.size === 0 || b.size === 0) return false;
  let shared = 0;
  for (const w of a) if (b.has(w)) shared++;
  return shared >= 2 && shared / Math.min(a.size, b.size) >= 0.6;
}

const MAX_MATCHES = 20;

/**
 * Impressions per 30 days across the queries that match `prompt`, or null when nothing
 * matched (the column then shows a dash instead of a misleading zero).
 */
export function promptDemand(prompt: string, queries: GscQuery[], periodDays: number): { impressions: number; matches: number } | null {
  const words = contentWords(prompt);
  let impressions = 0;
  let matches = 0;
  for (const q of queries) {
    if (matches >= MAX_MATCHES) break;
    if (overlaps(words, contentWords(q.query))) {
      impressions += q.impressions;
      matches++;
    }
  }
  if (matches === 0) return null;
  return { impressions: Math.round((impressions * 30) / Math.max(1, periodDays)), matches };
}

export type QueryIdea = { text: string; impressions: number };

const QUESTION_START = /^(what|which|who|how|why|when|where|is|are|can|does|do|should|best|top)\b/i;

/**
 * Turns a raw search query into a buyer-style question so it reads like a prompt, without
 * changing its meaning. Callers still run the result through the standard prompt validation.
 */
export function queryToPrompt(query: string): string {
  const q = query.trim().replace(/\s+/g, " ").replace(/[?.!]+$/, "");
  if (QUESTION_START.test(q)) return /^(best|top)\b/i.test(q) ? `What are the ${q.toLowerCase()}?` : `${q.charAt(0).toUpperCase()}${q.slice(1)}?`;
  return `What should I know about ${q}?`;
}

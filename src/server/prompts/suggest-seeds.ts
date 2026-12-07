import "server-only";
import { createServiceClient } from "@/server/supabase/service";
import { withinRateLimit } from "@/server/security/rate-limit";
import { isSafePhrase } from "@/server/prompts/suggest";
import { normalizeText } from "@/lib/prompts/labels";

// OPTIONAL idea source: Google's autocomplete endpoint (unofficial, undocumented, no key).
// Off unless GOOGLE_SUGGEST=on. Server side only, cached, globally rate limited, and the
// results are only "seeds" that the prompt generator rewrites and validates like anything
// else. If Google changes or blocks the endpoint, suggestions simply have no seeds.

export const SUGGEST_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const TIMEOUT_MS = 4000;
const MAX_SEEDS = 12;
/** Global ceiling on outbound lookups, across all customers. */
const GLOBAL_PER_MINUTE = 30;

export function suggestEnabled(): boolean {
  return process.env.GOOGLE_SUGGEST === "on";
}

/** Cache key: lower-cased, single-spaced, capped. Also the query sent to Google. */
export function seedQuery(raw: string): string | null {
  const q = normalizeText(raw).toLowerCase().slice(0, 80);
  if (q.length < 3 || !isSafePhrase(q)) return null;
  return q;
}

/** Parses the `client=firefox` response: ["query", ["suggestion", ...], ...]. */
export function parseSuggestResponse(data: unknown, brandName = ""): string[] {
  const list = Array.isArray(data) ? data[1] : null;
  if (!Array.isArray(list)) return [];
  const brand = brandName.trim().toLowerCase();
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    if (typeof item !== "string") continue;
    const t = normalizeText(item);
    if (t.length < 6 || t.length > 100) continue;
    if (!isSafePhrase(t)) continue;
    if (brand.length >= 3 && t.toLowerCase().includes(brand)) continue;
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
    if (out.length >= MAX_SEEDS) break;
  }
  return out;
}

export function isCacheFresh(fetchedAt: string | null | undefined, now: number = Date.now()): boolean {
  if (!fetchedAt) return false;
  const t = Date.parse(fetchedAt);
  return Number.isFinite(t) && now - t >= 0 && now - t < SUGGEST_TTL_MS;
}

/**
 * Autocomplete phrases for a query such as a category or topic, or [] when the feature is off,
 * rate limited, or anything fails. Never throws.
 */
export async function getSuggestSeeds(query: string, opts: { brandName?: string; market?: string } = {}): Promise<string[]> {
  if (!suggestEnabled()) return [];
  const q = seedQuery(query);
  if (!q) return [];
  const gl = /^[A-Za-z]{2}$/.test(opts.market ?? "") ? (opts.market as string).toLowerCase() : "in";
  const key = `${gl}:${q}`;

  try {
    const db = createServiceClient();
    const { data: cached } = await db.from("suggest_cache").select("payload, fetched_at").eq("query_key", key).maybeSingle();
    if (cached && isCacheFresh(cached.fetched_at as string)) {
      return parseSuggestResponse([q, cached.payload], opts.brandName);
    }

    if (!(await withinRateLimit("google-suggest", GLOBAL_PER_MINUTE, 60))) {
      return cached ? parseSuggestResponse([q, cached.payload], opts.brandName) : [];
    }

    const url = new URL("https://suggestqueries.google.com/complete/search");
    url.search = new URLSearchParams({ client: "firefox", hl: "en", gl, q }).toString();
    const res = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(TIMEOUT_MS), headers: { accept: "application/json" } });
    if (!res.ok) return [];
    const json: unknown = await res.json();
    const list = Array.isArray(json) && Array.isArray(json[1]) ? (json[1] as unknown[]).filter((s) => typeof s === "string").slice(0, 20) : [];
    await db.from("suggest_cache").upsert({ query_key: key, payload: list, fetched_at: new Date().toISOString() }, { onConflict: "query_key" });
    return parseSuggestResponse([q, list], opts.brandName);
  } catch {
    return [];
  }
}

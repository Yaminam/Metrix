import { normalizeDomain } from "./net";
import type { ReadinessReport } from "./check";

/** A brand may list a primary domain plus regional aliases. Check at most this many per run. */
export const MAX_PROJECT_DOMAINS = 4;
/** Re-checks per user per hour (each re-check fetches up to MAX_PROJECT_DOMAINS sites). */
export const RECHECKS_PER_HOUR = 12;

/** Primary domain first, then aliases: normalised, de-duplicated, capped. Anything unsafe is dropped. */
export function collectDomains(primary: string | null | undefined, aliases: (string | null | undefined)[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of [primary, ...aliases]) {
    if (!raw) continue;
    const d = normalizeDomain(raw);
    // www and the bare domain are the same site: check whichever is listed first.
    const key = d?.replace(/^www\./, "");
    if (d && key && !seen.has(key)) {
      seen.add(key);
      out.push(d);
    }
    if (out.length >= MAX_PROJECT_DOMAINS) break;
  }
  return out;
}

export type StoredCheck = {
  domain: string;
  score: number;
  grade: string;
  report: ReadinessReport;
  created_at: string;
};

/** Latest stored row per domain, newest first, in the order the project lists its domains. */
export function latestByDomain(rows: StoredCheck[], order: string[]): StoredCheck[] {
  const seen = new Map<string, StoredCheck>();
  for (const r of [...rows].sort((a, b) => b.created_at.localeCompare(a.created_at))) {
    if (!seen.has(r.domain)) seen.set(r.domain, r);
  }
  const ranked = order.filter((d) => seen.has(d)).map((d) => seen.get(d)!);
  const extras = [...seen.values()].filter((r) => !order.includes(r.domain));
  return [...ranked, ...extras];
}

/** Oldest to newest scores for one domain, last `limit` runs. */
export function scoreHistory(rows: StoredCheck[], domain: string, limit = 10): { score: number; at: string }[] {
  return rows
    .filter((r) => r.domain === domain)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .slice(-limit)
    .map((r) => ({ score: r.score, at: r.created_at }));
}

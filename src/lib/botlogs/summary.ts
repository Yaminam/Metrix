import { botByName, type BotCategory } from "@/lib/botlogs/bots";

// Typed view of what metrics_bot_summary returns, plus the small pure helpers the page uses.

export type BotRow = { bot: string; category: BotCategory; hits: number; error_hits: number; last_day: string; prev_hits: number };
export type PathRow = { path: string; hits: number; s2: number; s3: number; s4: number; s5: number; bots: number };
export type ErrorPathRow = { path: string; hits: number; error_hits: number };

export type BotSummary = {
  empty: boolean;
  periodFrom: string | null;
  periodTo: string | null;
  days: number;
  totals: { hits: number; bots: number; paths: number; errorHits: number };
  byBot: BotRow[];
  byDay: { day: string; hits: number }[];
  byCategory: { category: BotCategory; hits: number }[];
  topPaths: PathRow[];
  erroringPaths: ErrorPathRow[];
  /** Up to 500 crawled pages, most crawled first. */
  crawledPaths: { path: string; hits: number }[];
  /** Hits on pages folded together because a log had too many distinct paths. */
  otherHits: number;
  uploads: number;
};

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);
const CATEGORIES: BotCategory[] = ["training", "search", "user-action", "other-ai"];
const cat = (v: unknown): BotCategory => (CATEGORIES.includes(v as BotCategory) ? (v as BotCategory) : "other-ai");
const arr = <T,>(v: unknown, f: (x: Record<string, unknown>) => T): T[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object").map((x) => f(x as Record<string, unknown>)) : []);

export function parseBotSummary(raw: unknown): BotSummary | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (r.empty === true) return null;
  const t = (r.totals ?? {}) as Record<string, unknown>;
  return {
    empty: false,
    periodFrom: typeof r.period_from === "string" ? r.period_from : null,
    periodTo: typeof r.period_to === "string" ? r.period_to : null,
    days: num(r.days) || 30,
    totals: { hits: num(t.hits), bots: num(t.bots), paths: num(t.paths), errorHits: num(t.error_hits) },
    byBot: arr(r.by_bot, (x) => ({ bot: String(x.bot ?? ""), category: cat(x.category), hits: num(x.hits), error_hits: num(x.error_hits), last_day: String(x.last_day ?? ""), prev_hits: num(x.prev_hits) })),
    byDay: arr(r.by_day, (x) => ({ day: String(x.day ?? ""), hits: num(x.hits) })),
    byCategory: arr(r.by_category, (x) => ({ category: cat(x.category), hits: num(x.hits) })),
    topPaths: arr(r.top_paths, (x) => ({ path: String(x.path ?? ""), hits: num(x.hits), s2: num(x.s2), s3: num(x.s3), s4: num(x.s4), s5: num(x.s5), bots: num(x.bots) })),
    erroringPaths: arr(r.erroring_paths, (x) => ({ path: String(x.path ?? ""), hits: num(x.hits), error_hits: num(x.error_hits) })),
    crawledPaths: arr(Array.isArray(r.crawled_paths) ? r.crawled_paths.map((p) => (typeof p === "string" ? { path: p, hits: 0 } : p)) : [], (x) => ({ path: String(x.path ?? ""), hits: num(x.hits) })).filter((p) => p.path),
    otherHits: num(r.other_hits),
    uploads: num(r.uploads),
  };
}

/** Error share (4xx and 5xx) as a whole percent, 0 when there are no hits. */
export function errorRate(errorHits: number, hits: number): number {
  return hits > 0 ? Math.round((errorHits / hits) * 100) : 0;
}

/** Change against the previous window as a whole percent, or null when there is nothing to compare. */
export function trendPercent(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

export function vendorFor(bot: string): string {
  return botByName(bot)?.vendor ?? "Other";
}

/** Fills the days with no hits so the chart shows gaps instead of joining across them. */
export function fillDays(byDay: { day: string; hits: number }[], from: string | null, to: string | null): { day: string; hits: number }[] {
  if (!from || !to) return byDay;
  const map = new Map(byDay.map((d) => [d.day, d.hits]));
  const out: { day: string; hits: number }[] = [];
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start || (end - start) / 86400000 > 120) return byDay;
  for (let t = start; t <= end; t += 86400000) {
    const day = new Date(t).toISOString().slice(0, 10);
    out.push({ day, hits: map.get(day) ?? 0 });
  }
  return out;
}

export const GREP_TIP =
  "grep -Ei 'GPTBot|OAI-SearchBot|ChatGPT-User|ClaudeBot|Claude-User|Claude-SearchBot|PerplexityBot|Perplexity-User|Bytespider|meta-external|Amazonbot|CCBot|DuckAssistBot' access.log > ai-bots.log";

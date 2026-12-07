import { botByName, classifyUserAgent, type BotCategory } from "@/lib/botlogs/bots";
import type { LogHit } from "@/lib/botlogs/parse";

export const MAX_PATHS_PER_UPLOAD = 5000;
/** Working-set guard: once this many distinct paths are tracked, new ones go straight to "(other)". */
const MAX_TRACKED_PATHS = 50_000;
/** Memory guard: distinct (day, bot, path, status) keys held while reading. Beyond it, new paths fold into "(other)". */
export const MAX_AGGREGATE_KEYS = 200_000;
/** Rows one upload may store. Beyond it, the smallest rows fold into "(other)" rows. */
export const MAX_ROWS_PER_UPLOAD = 100_000;
/** Log lines dated outside [today - 400 days, tomorrow] are ignored (rotated-in old data, clock errors, forged dates). */
export const MAX_LOG_AGE_DAYS = 400;
export const OTHER_PATH = "(other)";

const DAY_MS = 86_400_000;

export type StatusClass = 2 | 3 | 4 | 5;

export type DailyRow = {
  day: string;
  bot: string;
  category: BotCategory;
  path: string;
  status_class: StatusClass;
  hits: number;
};

export type AggregateResult = {
  rows: DailyRow[];
  linesTotal: number;
  linesParsed: number;
  linesMatched: number;
  /** Parsed lines whose timestamp fell outside the accepted window. */
  linesOutOfRange: number;
  periodFrom: string | null;
  periodTo: string | null;
  pathsCapped: boolean;
  rowsCapped: boolean;
};

export function statusClass(status: number): StatusClass | null {
  if (status >= 100 && status < 300) return 2;
  if (status >= 300 && status < 400) return 3;
  if (status >= 400 && status < 500) return 4;
  if (status >= 500 && status < 600) return 5;
  return null;
}

export function utcDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Collects AI-crawler hits into counts per day, bot, path and status class. Nothing else is kept. */
export class Aggregator {
  linesTotal = 0;
  linesParsed = 0;
  linesMatched = 0;
  linesOutOfRange = 0;
  private minTime = Infinity;
  private maxTime = -Infinity;
  private counts = new Map<string, number>();
  private pathTotals = new Map<string, number>();
  private readonly earliest: number;
  private readonly latest: number;

  constructor(opts: { now?: () => number } = {}) {
    const now = (opts.now ?? Date.now)();
    this.earliest = now - MAX_LOG_AGE_DAYS * DAY_MS;
    this.latest = now + DAY_MS;
  }

  countLine() {
    this.linesTotal++;
  }

  add(hit: LogHit) {
    this.linesParsed++;
    if (hit.time < this.earliest || hit.time > this.latest) {
      this.linesOutOfRange++;
      return;
    }
    if (hit.time < this.minTime) this.minTime = hit.time;
    if (hit.time > this.maxTime) this.maxTime = hit.time;
    const bot = classifyUserAgent(hit.userAgent);
    if (!bot) return;
    const sc = statusClass(hit.status);
    if (sc === null) return;
    this.linesMatched++;
    const day = utcDay(hit.time);
    let path = hit.path;
    if (!this.pathTotals.has(path) && this.pathTotals.size >= MAX_TRACKED_PATHS) path = OTHER_PATH;
    let key = `${day}\t${bot.name}\t${path}\t${sc}`;
    // Key cap: a log with endless distinct days x paths cannot grow memory without bound.
    if (path !== OTHER_PATH && !this.counts.has(key) && this.counts.size >= MAX_AGGREGATE_KEYS) {
      path = OTHER_PATH;
      key = `${day}\t${bot.name}\t${OTHER_PATH}\t${sc}`;
    }
    this.pathTotals.set(path, (this.pathTotals.get(path) ?? 0) + 1);
    this.counts.set(key, (this.counts.get(key) ?? 0) + 1);
  }

  result(): AggregateResult {
    // Keep the most crawled paths; fold the long tail into "(other)".
    const keep = new Set(
      Array.from(this.pathTotals.entries())
        .filter(([p]) => p !== OTHER_PATH)
        .sort((a, b) => b[1] - a[1])
        .slice(0, MAX_PATHS_PER_UPLOAD)
        .map(([p]) => p),
    );
    const pathsCapped = this.pathTotals.size > keep.size + (this.pathTotals.has(OTHER_PATH) ? 1 : 0);
    const merged = new Map<string, DailyRow>();
    for (const [key, hits] of this.counts) {
      const [day, botName, path, sc] = key.split("\t");
      const bot = classifyBotName(botName);
      if (!bot) continue;
      const finalPath = keep.has(path) ? path : OTHER_PATH;
      const k = `${day}\t${botName}\t${finalPath}\t${sc}`;
      const row = merged.get(k);
      if (row) row.hits += hits;
      else merged.set(k, { day, bot: botName, category: bot, path: finalPath, status_class: Number(sc) as StatusClass, hits });
    }

    let rows = Array.from(merged.values());
    let rowsCapped = false;
    if (rows.length > MAX_ROWS_PER_UPLOAD) {
      // Bounded because "(other)" rows are at most days x bots x 4 (a few tens of thousands).
      rowsCapped = true;
      const other = rows.filter((r) => r.path === OTHER_PATH);
      const named = rows.filter((r) => r.path !== OTHER_PATH).sort((a, b) => b.hits - a.hits);
      // Upper bound for the "(other)" rows after folding: one per distinct (day, bot, status) among all rows.
      const otherKeyCount = new Set(rows.map((r) => `${r.day}\t${r.bot}\t${r.status_class}`)).size;
      const room = Math.max(1000, MAX_ROWS_PER_UPLOAD - otherKeyCount);
      const kept = named.slice(0, room);
      const otherMap = new Map(other.map((r) => [`${r.day}\t${r.bot}\t${r.status_class}`, r]));
      for (const r of named.slice(room)) {
        const k = `${r.day}\t${r.bot}\t${r.status_class}`;
        const o = otherMap.get(k);
        if (o) o.hits += r.hits;
        else {
          const created = { ...r, path: OTHER_PATH };
          otherMap.set(k, created);
        }
      }
      rows = [...kept, ...otherMap.values()];
    }

    const hasRange = Number.isFinite(this.minTime) && Number.isFinite(this.maxTime);
    return {
      rows,
      linesTotal: this.linesTotal,
      linesParsed: this.linesParsed,
      linesMatched: this.linesMatched,
      linesOutOfRange: this.linesOutOfRange,
      periodFrom: hasRange ? utcDay(this.minTime) : null,
      periodTo: hasRange ? utcDay(this.maxTime) : null,
      pathsCapped,
      rowsCapped,
    };
  }
}

function classifyBotName(name: string): BotCategory | null {
  return botByName(name)?.category ?? null;
}

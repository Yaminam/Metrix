import type { SupabaseClient } from "@supabase/supabase-js";
import { selectInChunks } from "@/lib/supabase/in-chunks";
import { actionDelta, type MeasurementLike } from "@/lib/action-items/rules";

/**
 * Monthly report snapshot (Delta 4). One calendar month for one brand, compared with the month before,
 * computed from stored answers and frozen as JSON. Rates are % of answers, 1 decimal.
 */

export type MonthStats = {
  answers: number;
  mentioned: number;
  positions: number[];
  /** name -> answers that mention it (the brand is counted under its own name). */
  mentions: Record<string, number>;
  domains: Record<string, number>;
  perPrompt: Record<string, { answers: number; hits: number }>;
};

export type SnapshotAction = { title: string; shippedAt: string | null; delta: { before: number; after: number; delta: number; afterDays: number } | null };

export type SnapshotData = {
  version: 1;
  brand: string;
  period: { start: string; end: string; label: string };
  answers: { current: number; previous: number };
  visibility: { current: number | null; previous: number | null; delta: number | null };
  avgPosition: { current: number | null; previous: number | null };
  shareOfVoice: { name: string; pct: number; isBrand: boolean }[];
  sources: { top: { domain: string; count: number }[]; gained: string[]; lost: string[] };
  prompts: { won: { text: string; before: number; after: number }[]; lost: { text: string; before: number; after: number }[] };
  actions: { shipped: SnapshotAction[]; improved: number };
};

const r1 = (n: number) => Math.round(n * 10) / 10;
const rate = (hits: number, n: number) => (n ? r1((hits / n) * 100) : null);
/** A prompt counts as won or lost when its mention rate moves this many points month over month. */
export const PROMPT_MOVE_POINTS = 25;

export function emptyStats(): MonthStats {
  return { answers: 0, mentioned: 0, positions: [], mentions: {}, domains: {}, perPrompt: {} };
}

function competitorMentioned(v: unknown): boolean {
  if (typeof v === "boolean") return v;
  if (v && typeof v === "object") return (v as { mentioned?: unknown }).mentioned === true;
  return false;
}

/** Pure: adds one analysed answer to a month's stats. */
export function addAnswer(
  s: MonthStats,
  brand: string,
  a: { promptId: string; mentioned: boolean; position: number | null; competitorMentions: Record<string, unknown> | null; domains: string[] },
) {
  s.answers++;
  const p = (s.perPrompt[a.promptId] ??= { answers: 0, hits: 0 });
  p.answers++;
  if (a.mentioned) {
    s.mentioned++;
    p.hits++;
    s.mentions[brand] = (s.mentions[brand] ?? 0) + 1;
    if (typeof a.position === "number" && a.position > 0) s.positions.push(a.position);
  }
  for (const [name, v] of Object.entries(a.competitorMentions ?? {})) if (competitorMentioned(v)) s.mentions[name] = (s.mentions[name] ?? 0) + 1;
  for (const d of new Set(a.domains.map((x) => x.toLowerCase()))) s.domains[d] = (s.domains[d] ?? 0) + 1;
}

const monthLabel = (start: string) => new Date(`${start}T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

/** Pure: the snapshot from two months of stats and the brand's shipped actions. */
export function composeSnapshot(input: {
  brand: string;
  start: string;
  end: string;
  cur: MonthStats;
  prev: MonthStats;
  promptText: (id: string) => string;
  actions: { title: string; shippedAt: string | null; measurements: MeasurementLike[] }[];
}): SnapshotData {
  const { cur, prev, brand } = input;
  const visCur = rate(cur.mentioned, cur.answers);
  const visPrev = rate(prev.mentioned, prev.answers);
  const avg = (xs: number[]) => (xs.length ? r1(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

  const totalMentions = Object.values(cur.mentions).reduce((a, b) => a + b, 0);
  const sov = Object.entries(cur.mentions)
    .map(([name, n]) => ({ name, pct: totalMentions ? r1((n / totalMentions) * 100) : 0, isBrand: name === brand }))
    .sort((a, b) => b.pct - a.pct);
  const shareOfVoice = sov.slice(0, 5);
  if (!shareOfVoice.some((s) => s.isBrand)) {
    const own = sov.find((s) => s.isBrand);
    if (own) shareOfVoice.push(own);
  }

  const byCount = (d: Record<string, number>) => Object.entries(d).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const curTop = byCount(cur.domains);
  const prevTop = byCount(prev.domains);
  const gained = prev.answers ? curTop.filter(([d]) => !(d in prev.domains)).slice(0, 5).map(([d]) => d) : [];
  const lost = cur.answers ? prevTop.filter(([d]) => !(d in cur.domains)).slice(0, 5).map(([d]) => d) : [];

  const won: SnapshotData["prompts"]["won"] = [];
  const lostPrompts: SnapshotData["prompts"]["lost"] = [];
  for (const [id, c] of Object.entries(cur.perPrompt)) {
    const p = prev.perPrompt[id];
    if (!p) continue;
    const before = rate(p.hits, p.answers)!;
    const after = rate(c.hits, c.answers)!;
    if (after - before >= PROMPT_MOVE_POINTS) won.push({ text: input.promptText(id), before, after });
    if (before - after >= PROMPT_MOVE_POINTS) lostPrompts.push({ text: input.promptText(id), before, after });
  }
  won.sort((a, b) => b.after - b.before - (a.after - a.before));
  lostPrompts.sort((a, b) => a.after - a.before - (b.after - b.before));

  const shipped = input.actions.map((a) => ({ title: a.title, shippedAt: a.shippedAt, delta: actionDelta(a.measurements) }));
  return {
    version: 1,
    brand,
    period: { start: input.start, end: input.end, label: monthLabel(input.start) },
    answers: { current: cur.answers, previous: prev.answers },
    visibility: { current: visCur, previous: visPrev, delta: visCur !== null && visPrev !== null ? r1(visCur - visPrev) : null },
    avgPosition: { current: avg(cur.positions), previous: avg(prev.positions) },
    shareOfVoice,
    sources: { top: curTop.slice(0, 8).map(([domain, count]) => ({ domain, count })), gained, lost },
    prompts: { won: won.slice(0, 5), lost: lostPrompts.slice(0, 5) },
    actions: { shipped, improved: shipped.filter((s) => s.delta && s.delta.delta > 0).length },
  };
}

/** First day of the month containing `d`, and of the next one, as YYYY-MM-DD (UTC). */
export function monthBounds(year: number, month0: number): { start: string; end: string; prevStart: string } {
  const iso = (y: number, m: number) => new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  return { start: iso(year, month0), end: iso(year, month0 + 1), prevStart: iso(year, month0 - 1) };
}

/** Reads a brand's answers for the month and the one before, and its shipped actions, and builds the snapshot. */
export async function buildMonthlySnapshot(db: SupabaseClient, project: { id: string; brand_name: string }, year: number, month0: number): Promise<SnapshotData> {
  const { start, end, prevStart } = monthBounds(year, month0);
  const { data: prompts } = await db.from("prompts").select("id, text").eq("project_id", project.id);
  const promptIds = (prompts ?? []).map((p) => p.id as string);
  const texts = new Map((prompts ?? []).map((p) => [p.id as string, p.text as string]));

  const checks = (
    await selectInChunks(promptIds, (ids) =>
      db.from("checks").select("id, prompt_id, run_at").in("prompt_id", ids).eq("status", "success").gte("run_at", `${prevStart}T00:00:00Z`).limit(20000),
    )
  ).filter((c) => (c.run_at as string) < `${end}T00:00:00Z`);
  const checkIds = checks.map((c) => c.id as string);
  const [results, sources] = await Promise.all([
    selectInChunks(checkIds, (ids) => db.from("check_results").select("check_id, mentioned, position, competitor_mentions").in("check_id", ids)),
    selectInChunks(checkIds, (ids) => db.from("check_sources").select("check_id, domain").in("check_id", ids)),
  ]);
  const resultBy = new Map(results.map((r) => [r.check_id as string, r]));
  const domainsBy = new Map<string, string[]>();
  for (const s of sources) {
    const list = domainsBy.get(s.check_id as string) ?? [];
    list.push(s.domain as string);
    domainsBy.set(s.check_id as string, list);
  }

  const cur = emptyStats();
  const prev = emptyStats();
  for (const c of checks) {
    const r = resultBy.get(c.id as string);
    if (!r) continue;
    const target = (c.run_at as string) >= `${start}T00:00:00Z` ? cur : prev;
    addAnswer(target, project.brand_name, {
      promptId: c.prompt_id as string,
      mentioned: Boolean(r.mentioned),
      position: (r.position as number | null) ?? null,
      competitorMentions: (r.competitor_mentions as Record<string, unknown> | null) ?? null,
      domains: domainsBy.get(c.id as string) ?? [],
    });
  }

  const { data: actions } = await db
    .from("actions")
    .select("id, title, shipped_at")
    .eq("project_id", project.id)
    .eq("status", "shipped")
    .order("shipped_at", { ascending: false })
    .limit(50);
  const shipped = (actions ?? []).filter((a) => a.shipped_at && (a.shipped_at as string) < `${end}T00:00:00Z`);
  const { data: ms } = shipped.length
    ? await db.from("action_measurements").select("action_id, kind, offset_days, status, result, measured_at").in("action_id", shipped.map((a) => a.id as string))
    : { data: [] };
  // Only measurements taken before the month ended belong in that month's report.
  const inPeriod = (ms ?? []).filter((m) => m.status !== "done" || !m.measured_at || (m.measured_at as string) < `${end}T00:00:00Z`);

  return composeSnapshot({
    brand: project.brand_name,
    start,
    end,
    cur,
    prev,
    promptText: (id) => texts.get(id) ?? "A removed prompt",
    actions: shipped.map((a) => ({
      title: a.title as string,
      shippedAt: a.shipped_at as string,
      measurements: inPeriod
        .filter((m) => m.action_id === a.id)
        .map((m) => ({ kind: m.kind as "baseline" | "remeasure", offset_days: m.offset_days as number, status: m.status as string, result: m.result as never })),
    })),
  });
}

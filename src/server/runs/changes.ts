import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * What changed after a run (Delta 2). Each finished run is compared with the previous finished run of
 * the same brand and the same kind, so like is compared with like. The result is stored in run_changes;
 * a significant change on a scheduled run is emailed to the workspace's owners and admins.
 */

export type RunSnapshot = {
  answers: number;
  mentionRate: number | null;
  avgPosition: number | null;
  /** promptId -> mentioned in at least one engine's answer. */
  prompts: Record<string, boolean>;
  /** competitor name -> % of answers that mention it. */
  competitors: Record<string, number>;
  domains: string[];
};

export type PromptRef = { id: string; text: string };
export type CompetitorMove = { name: string; before: number; after: number; delta: number };
export type RunDiff = {
  visibility: { before: number | null; after: number | null; delta: number | null };
  position: { before: number | null; after: number | null };
  promptsWon: PromptRef[];
  promptsLost: PromptRef[];
  competitorMoves: CompetitorMove[];
  sourcesGained: string[];
  sourcesLost: string[];
};
export type ChangeSummary = { first: true; current: RunSnapshot } | ({ first: false } & RunDiff);

/** A move of this many points in visibility, or in a competitor's mention rate, counts as significant. */
export const VISIBILITY_ALERT_POINTS = 10;
export const COMPETITOR_ALERT_POINTS = 20;
const MAX_LISTED = 5;

const round1 = (n: number) => Math.round(n * 10) / 10;

type ResultRow = { check_id: string; mentioned: boolean | null; position: number | null; competitor_mentions: Record<string, unknown> | null };

function competitorMentioned(v: unknown): boolean {
  if (typeof v === "boolean") return v;
  if (v && typeof v === "object") return (v as { mentioned?: unknown }).mentioned === true;
  return false;
}

/** Pure: builds a run's snapshot from its answers. `checks` maps check id -> prompt id. */
export function buildSnapshot(checks: Map<string, string>, results: ResultRow[], sources: { check_id: string; domain: string }[]): RunSnapshot {
  const rows = results.filter((r) => checks.has(r.check_id));
  const answers = rows.length;
  const prompts: Record<string, boolean> = {};
  const compHits = new Map<string, number>();
  let mentioned = 0;
  const positions: number[] = [];
  for (const r of rows) {
    const promptId = checks.get(r.check_id)!;
    if (r.mentioned) {
      mentioned++;
      if (typeof r.position === "number" && r.position > 0) positions.push(r.position);
    }
    prompts[promptId] = Boolean(prompts[promptId] || r.mentioned);
    for (const [name, v] of Object.entries(r.competitor_mentions ?? {})) {
      if (competitorMentioned(v)) compHits.set(name, (compHits.get(name) ?? 0) + 1);
      else if (!compHits.has(name)) compHits.set(name, 0);
    }
  }
  const competitors: Record<string, number> = {};
  for (const [name, hits] of compHits) competitors[name] = answers ? round1((hits / answers) * 100) : 0;
  const domains = [...new Set(sources.filter((s) => checks.has(s.check_id)).map((s) => s.domain.toLowerCase()))].sort();
  return {
    answers,
    mentionRate: answers ? round1((mentioned / answers) * 100) : null,
    avgPosition: positions.length ? round1(positions.reduce((a, b) => a + b, 0) / positions.length) : null,
    prompts,
    competitors,
    domains,
  };
}

/** Pure: what changed between two snapshots. Prompts are only compared when both runs asked them. */
export function diffSnapshots(prev: RunSnapshot, cur: RunSnapshot, promptText: (id: string) => string): RunDiff {
  const delta = prev.mentionRate !== null && cur.mentionRate !== null ? round1(cur.mentionRate - prev.mentionRate) : null;
  const promptsWon: PromptRef[] = [];
  const promptsLost: PromptRef[] = [];
  for (const [id, now] of Object.entries(cur.prompts)) {
    if (!(id in prev.prompts)) continue;
    if (now && !prev.prompts[id]) promptsWon.push({ id, text: promptText(id) });
    if (!now && prev.prompts[id]) promptsLost.push({ id, text: promptText(id) });
  }
  const competitorMoves: CompetitorMove[] = [];
  for (const [name, after] of Object.entries(cur.competitors)) {
    const before = prev.competitors[name];
    if (before === undefined) continue;
    const d = round1(after - before);
    if (Math.abs(d) >= COMPETITOR_ALERT_POINTS) competitorMoves.push({ name, before, after, delta: d });
  }
  competitorMoves.sort((a, b) => b.delta - a.delta);
  const before = new Set(prev.domains);
  const after = new Set(cur.domains);
  return {
    visibility: { before: prev.mentionRate, after: cur.mentionRate, delta },
    position: { before: prev.avgPosition, after: cur.avgPosition },
    promptsWon: promptsWon.slice(0, MAX_LISTED),
    promptsLost: promptsLost.slice(0, MAX_LISTED),
    competitorMoves: competitorMoves.slice(0, MAX_LISTED),
    sourcesGained: cur.domains.filter((d) => !before.has(d)).slice(0, MAX_LISTED),
    sourcesLost: prev.domains.filter((d) => !after.has(d)).slice(0, MAX_LISTED),
  };
}

/** Significant = worth an email: a real visibility move, a lost prompt, or a competitor pulling ahead. */
export function isSignificant(d: RunDiff): boolean {
  return (
    (d.visibility.delta !== null && Math.abs(d.visibility.delta) >= VISIBILITY_ALERT_POINTS) ||
    d.promptsLost.length > 0 ||
    d.competitorMoves.some((m) => m.delta > 0)
  );
}

/** Plain-language lines for emails and the overview card. */
export function describeChanges(d: RunDiff): string[] {
  const lines: string[] = [];
  const v = d.visibility;
  if (v.delta !== null && v.delta !== 0) lines.push(`Visibility ${v.delta > 0 ? "rose" : "fell"} from ${v.before}% to ${v.after}% of answers.`);
  if (d.position.before !== null && d.position.after !== null && d.position.before !== d.position.after) {
    lines.push(`Average position moved from #${d.position.before} to #${d.position.after}.`);
  }
  for (const p of d.promptsLost) lines.push(`No longer mentioned for "${p.text}".`);
  for (const p of d.promptsWon) lines.push(`Now mentioned for "${p.text}".`);
  for (const m of d.competitorMoves) lines.push(`${m.name} ${m.delta > 0 ? "now appears in" : "dropped to"} ${m.after}% of answers (was ${m.before}%).`);
  if (d.sourcesGained.length) lines.push(`New sources cited: ${d.sourcesGained.join(", ")}.`);
  if (d.sourcesLost.length) lines.push(`Sources no longer cited: ${d.sourcesLost.join(", ")}.`);
  return lines;
}

async function readSnapshot(db: SupabaseClient, runId: string): Promise<{ snapshot: RunSnapshot; promptIds: string[] }> {
  const { data: checks } = await db.from("checks").select("id, prompt_id, status").eq("run_id", runId);
  const ok = (checks ?? []).filter((c) => c.status === "success");
  const byCheck = new Map(ok.map((c) => [c.id as string, c.prompt_id as string]));
  const ids = [...byCheck.keys()];
  if (ids.length === 0) return { snapshot: buildSnapshot(byCheck, [], []), promptIds: [] };
  const [{ data: results }, { data: sources }] = await Promise.all([
    db.from("check_results").select("check_id, mentioned, position, competitor_mentions").in("check_id", ids),
    db.from("check_sources").select("check_id, domain").in("check_id", ids),
  ]);
  return { snapshot: buildSnapshot(byCheck, (results ?? []) as ResultRow[], (sources ?? []) as never), promptIds: [...new Set(byCheck.values())] };
}

type RunInfo = { id: string; project_id: string; org_id: string; kind: string; status: string; created_at: string; done_jobs?: number | null };

/**
 * Records what changed for a finished run (shown on the overview).
 * Idempotent (one row per run). Best effort: callers do not wait on it and it never throws.
 */
export async function recordRunChanges(db: SupabaseClient, runId: string): Promise<void> {
  try {
    const { data: run } = await db.from("runs").select("id, project_id, org_id, kind, status, created_at, done_jobs").eq("id", runId).maybeSingle();
    if (!run || run.status !== "done") return;
    const r = run as RunInfo;
    // finalizeRun can be reached more than once for a run; the unique run_id is the backstop.
    const { data: existing } = await db.from("run_changes").select("id").eq("run_id", r.id).maybeSingle();
    if (existing) return;

    const { data: earlier } = await db
      .from("runs")
      .select("id, created_at, done_jobs, status, kind")
      .eq("project_id", r.project_id)
      .eq("kind", r.kind)
      .eq("status", "done")
      .order("created_at", { ascending: false })
      .limit(10);
    const prevRun = (earlier ?? []).find((e) => e.id !== r.id && e.created_at < r.created_at && Number(e.done_jobs) > 0);

    const cur = await readSnapshot(db, r.id);
    let summary: ChangeSummary;
    let significant = false;
    if (!prevRun) {
      summary = { first: true, current: cur.snapshot };
    } else {
      const prev = await readSnapshot(db, prevRun.id as string);
      const ids = [...new Set([...cur.promptIds, ...prev.promptIds])];
      const { data: prompts } = ids.length ? await db.from("prompts").select("id, text").in("id", ids) : { data: [] };
      const texts = new Map((prompts ?? []).map((p) => [p.id as string, p.text as string]));
      const diff = diffSnapshots(prev.snapshot, cur.snapshot, (id) => texts.get(id) ?? "a tracked prompt");
      significant = isSignificant(diff);
      summary = { first: false, ...diff };
    }

    const { error } = await db
      .from("run_changes")
      .insert({ run_id: r.id, previous_run_id: prevRun?.id ?? null, project_id: r.project_id, org_id: r.org_id, significant, summary });
    if (error) {
      if (error.code !== "23505") console.error(`recordRunChanges ${runId}: insert failed:`, error.message);
      return; // 23505: already recorded by an earlier call
    }
  } catch (err) {
    console.error(`recordRunChanges ${runId} failed:`, err instanceof Error ? err.message : err);
  }
}

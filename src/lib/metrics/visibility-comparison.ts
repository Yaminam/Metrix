import type { SupabaseClient } from "@supabase/supabase-js";
import { selectInChunks } from "@/lib/supabase/in-chunks";

export type PeriodStats = {
  /** Share of answers that mentioned the brand, 0–100 (1 decimal). */
  visibility: number | null;
  /** Mean rank when mentioned with a position - lower is better. */
  avgPosition: number | null;
  checks: number;
  successful: number;
};

export type VisibilityComparison = {
  current: PeriodStats;
  previous: PeriodStats;
  /** Daily average position across the current window (days without data are skipped). */
  positionTrend: number[];
  lastCheckedAt: string | null;
};

type CheckRow = { id: string; run_at: string; status: string };
type ResultRow = { check_id: string; mentioned: boolean; position: number | null };

function stats(checks: CheckRow[], resultByCheck: Map<string, ResultRow>): PeriodStats {
  let results = 0;
  let mentioned = 0;
  const positions: number[] = [];
  for (const c of checks) {
    const r = resultByCheck.get(c.id);
    if (!r) continue;
    results++;
    if (r.mentioned) mentioned++;
    const p = r.position === null || r.position === undefined ? null : Number(r.position);
    if (p !== null && p > 0) positions.push(p);
  }
  return {
    visibility: results ? Math.round((mentioned / results) * 1000) / 10 : null,
    avgPosition: positions.length ? Math.round((positions.reduce((a, b) => a + b, 0) / positions.length) * 10) / 10 : null,
    checks: checks.length,
    successful: checks.filter((c) => c.status === "success").length,
  };
}

// Compares the current window with the one immediately before it, straight
// off checks/check_results, so the Visibility page can show honest
// "vs. previous period" deltas rather than first-vs-last-day swings.
export async function getVisibilityComparison(
  supabase: SupabaseClient,
  projectId: string,
  windowDays = 30,
): Promise<VisibilityComparison> {
  const now = Date.now();
  const currentStart = new Date(now - windowDays * 86_400_000).toISOString();
  const previousStart = new Date(now - 2 * windowDays * 86_400_000).toISOString();
  const empty: PeriodStats = { visibility: null, avgPosition: null, checks: 0, successful: 0 };

  const { data: prompts } = await supabase.from("prompts").select("id").eq("project_id", projectId);
  const promptIds = (prompts ?? []).map((p) => p.id);
  if (!promptIds.length) return { current: empty, previous: empty, positionTrend: [], lastCheckedAt: null };

  const checks = await selectInChunks<CheckRow>(promptIds, (ids) =>
    supabase.from("checks").select("id, run_at, status").in("prompt_id", ids).gte("run_at", previousStart),
  );
  const results = checks.length
    ? await selectInChunks<ResultRow>(
        checks.map((c) => c.id),
        (ids) => supabase.from("check_results").select("check_id, mentioned, position").in("check_id", ids),
      )
    : [];
  const resultByCheck = new Map(results.map((r) => [r.check_id, r]));

  const currentChecks = checks.filter((c) => c.run_at >= currentStart);
  const previousChecks = checks.filter((c) => c.run_at < currentStart);

  const byDay = new Map<string, number[]>();
  for (const c of currentChecks) {
    const p = resultByCheck.get(c.id)?.position;
    if (p === null || p === undefined || Number(p) <= 0) continue;
    const day = c.run_at.slice(0, 10);
    byDay.set(day, [...(byDay.get(day) ?? []), Number(p)]);
  }
  const positionTrend = Array.from(byDay.entries())
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([, ps]) => ps.reduce((a, b) => a + b, 0) / ps.length);

  const lastCheckedAt = checks.reduce<string | null>((latest, c) => (!latest || c.run_at > latest ? c.run_at : latest), null);

  return {
    current: stats(currentChecks, resultByCheck),
    previous: stats(previousChecks, resultByCheck),
    positionTrend,
    lastCheckedAt,
  };
}

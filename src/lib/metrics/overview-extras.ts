import type { SupabaseClient } from "@supabase/supabase-js";
import { selectInChunks } from "@/lib/supabase/in-chunks";

export type RecentRun = {
  id: string;
  runAt: string;
  status: "completed" | "partial" | "failed";
  prompts: number;
  /** Share of successful answers that mentioned the brand, 0–100. */
  visibility: number | null;
  /** Visibility change in points versus the previous run. */
  change: number | null;
};

export type OverviewExtras = {
  detectionRate: number | null;
  top3Rate: number | null;
  activePromptsCount: number;
  lastCheckedAt: string | null;
  checkFrequencyHours: number | null;
  trialEndsAt: string | null;
  /** Where the brand ranks when it is mentioned, as % of positioned mentions. */
  positionDistribution: { label: string; pct: number }[] | null;
  recentRuns: RecentRun[];
};

function windowStartIso(windowDays: number) {
  return new Date(Date.now() - windowDays * 86_400_000).toISOString();
}

const POSITION_BUCKETS: { label: string; test: (p: number) => boolean }[] = [
  { label: "#1", test: (p) => p === 1 },
  { label: "#2–3", test: (p) => p >= 2 && p <= 3 },
  { label: "#4–10", test: (p) => p >= 4 && p <= 10 },
  { label: "#11+", test: (p) => p >= 11 },
];

// Fills in the handful of Overview KPIs that aren't already covered by
// getRealOverviewMetrics/getVisibilityPageMetrics. detectionRate is the same
// mention rate as the headline "Visibility score" (only analysed answers have
// a check_results row), so it is no longer shown next to it; the Dashboard
// report and prompt pages use it as their "Visibility score". Top-3 rate is
// positions 1-3 out of answers that have a position.
export async function getOverviewExtras(
  supabase: SupabaseClient,
  orgId: string,
  projectId: string,
  windowDays = 30,
): Promise<OverviewExtras> {
  const windowStart = windowStartIso(windowDays);

  const [{ data: project }, { data: org }, { data: prompts }, { count: activePromptsCount }] = await Promise.all([
    supabase.from("projects").select("check_frequency_hours").eq("id", projectId).single(),
    supabase.from("orgs").select("trial_ends_at").eq("id", orgId).single(),
    supabase.from("prompts").select("id").eq("project_id", projectId),
    supabase.from("prompts").select("id", { count: "exact", head: true }).eq("project_id", projectId).eq("is_active", true),
  ]);

  const promptIds = (prompts ?? []).map((p) => p.id);

  let lastCheckedAt: string | null = null;
  let detectionRate: number | null = null;
  let top3Rate: number | null = null;
  let positionDistribution: OverviewExtras["positionDistribution"] = null;
  let recentRuns: RecentRun[] = [];

  if (promptIds.length) {
    const [{ data: latest }, { data: windowChecks }] = await Promise.all([
      supabase
        .from("checks")
        .select("run_at")
        .in("prompt_id", promptIds)
        .order("run_at", { ascending: false })
        .limit(1),
      supabase
        .from("checks")
        .select("id, run_at, run_batch_id, status, prompt_id")
        .in("prompt_id", promptIds)
        .gte("run_at", windowStart),
    ]);

    lastCheckedAt = latest?.[0]?.run_at ?? null;
    const checks = windowChecks ?? [];
    const checkIds = checks.map((c) => c.id);

    if (checkIds.length) {
      // Chunked: a single .in() with hundreds of check ids exceeds the URL limit.
      const results = await selectInChunks<{ check_id: string; mentioned: boolean; position: number | null }>(checkIds, (ids) =>
        supabase.from("check_results").select("check_id, mentioned, position").in("check_id", ids),
      );

      const sample = results.length;
      const mentioned = results.filter((r) => r.mentioned).length;
      detectionRate = sample ? Math.round((mentioned / sample) * 100) : null;

      const positions = results
        .map((r) => (r.position === null || r.position === undefined ? null : Number(r.position)))
        .filter((p): p is number => p !== null && p > 0);
      top3Rate = positions.length ? Math.round((positions.filter((p) => p <= 3).length / positions.length) * 100) : null;
      positionDistribution = positions.length
        ? POSITION_BUCKETS.map((b) => ({
            label: b.label,
            pct: Math.round((positions.filter(b.test).length / positions.length) * 100),
          }))
        : null;

      // Group checks into runs (one "Run check now" or scheduled pass shares a
      // run_batch_id; older rows without one fall back to their timestamp).
      const resultByCheck = new Map(results.map((r) => [r.check_id, r]));
      const runs = new Map<string, { runAt: string; statuses: string[]; prompts: Set<string>; mentioned: number; results: number }>();
      for (const c of checks) {
        const key = c.run_batch_id ?? c.run_at;
        const run = runs.get(key) ?? { runAt: c.run_at, statuses: [] as string[], prompts: new Set<string>(), mentioned: 0, results: 0 };
        run.statuses.push(c.status);
        run.prompts.add(c.prompt_id);
        const result = resultByCheck.get(c.id);
        if (result) {
          run.results++;
          if (result.mentioned) run.mentioned++;
        }
        if (c.run_at > run.runAt) run.runAt = c.run_at;
        runs.set(key, run);
      }

      const ordered = Array.from(runs.entries())
        .map(([id, r]) => ({
          id,
          runAt: r.runAt,
          status: (r.statuses.every((s) => s === "success")
            ? "completed"
            : r.statuses.every((s) => s === "error")
              ? "failed"
              : "partial") as RecentRun["status"],
          prompts: r.prompts.size,
          visibility: r.results ? Math.round((r.mentioned / r.results) * 100) : null,
        }))
        .sort((a, b) => (a.runAt < b.runAt ? 1 : -1));

      recentRuns = ordered.slice(0, 4).map((run, i) => {
        // Compare against the next older run that actually produced results.
        const previous = ordered.slice(i + 1).find((r) => r.visibility !== null);
        return {
          ...run,
          change: run.visibility !== null && previous?.visibility != null ? run.visibility - previous.visibility : null,
        };
      });
    }
  }

  return {
    detectionRate,
    top3Rate,
    activePromptsCount: activePromptsCount ?? 0,
    lastCheckedAt,
    checkFrequencyHours: project?.check_frequency_hours ?? null,
    trialEndsAt: org?.trial_ends_at ?? null,
    positionDistribution,
    recentRuns,
  };
}

import type { SupabaseClient } from "@supabase/supabase-js";
import { ALL_PROMPT_CATEGORIES } from "@/lib/prompts/templates";
import type { EngineId } from "@/config/engines";
import { selectInChunks } from "@/lib/supabase/in-chunks";
import { priorityScore, type PriorityPart } from "@/lib/metrics/priority-score";
import { isIntent, type PromptIntent } from "@/lib/prompts/labels";
import { promptDemand } from "@/lib/gsc/demand";

export type PromptRow = {
  id: string;
  text: string;
  category: string | null;
  intent: PromptIntent | null;
  persona: string | null;
  /** 0 to 100 from this brand's own runs; null until the prompt has answers. Not search volume. */
  priorityScore: number | null;
  priorityParts: PriorityPart[];
  /** Search Console impressions per 30 days for queries like this prompt, from the brand's own data. Null when none matched or nothing is connected. Not AI search volume. */
  gscDemand: number | null;
  isActive: boolean;
  visibility: number | null;
  detected: boolean | null;
  avgPosition: number | null;
  hits: number;
  sampleSize: number;
  runs: number;
  citations: number;
  engineCoverage: EngineId[];
  trend: number[];
};

export type PromptsPageMetrics = {
  prompts: PromptRow[];
  /** Stored Search Console queries for this brand; the demand column shows only when this is above zero. */
  gscQueryCount: number;
  totalPrompts: number;
  avgVisibility: number | null;
  respondingCount: number;
  respondingPct: number;
  gapCount: number;
  categoryDistribution: { category: string; count: number; pct: number }[];
  categoryLeaderboard: { category: string; entries: { rank: number; name: string; mentionRate: number }[] }[];
};

function windowStartIso(windowDays: number) {
  return new Date(Date.now() - windowDays * 86_400_000).toISOString();
}

export async function getPromptsPageMetrics(
  supabase: SupabaseClient,
  projectId: string,
  windowDays = 30,
): Promise<PromptsPageMetrics> {
  const [{ data: promptRows }, { data: metricRows }, { data: leaderboardRows }, { data: gscRows }] = await Promise.all([
    supabase
      .from("prompts")
      .select("id, text, category, intent, persona, is_active")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false }),
    supabase.rpc("get_project_prompt_metrics", { target_project_id: projectId, window_days: windowDays }),
    supabase.rpc("get_project_category_leaderboard", { target_project_id: projectId, window_days: windowDays }),
    supabase
      .from("gsc_queries")
      .select("query, clicks, impressions, position, period_days")
      .eq("project_id", projectId)
      .order("impressions", { ascending: false })
      .limit(500),
  ]);
  const gscQueries = (gscRows ?? []).map((r) => ({
    query: r.query as string,
    clicks: Number(r.clicks),
    impressions: Number(r.impressions),
    position: Number(r.position),
  }));
  const gscPeriodDays = Number((gscRows ?? [])[0]?.period_days ?? 28);

  const prompts = promptRows ?? [];
  const promptIds = prompts.map((p) => p.id);

  type MetricRow = {
    prompt_id: string;
    mentions: number;
    sample_size: number;
    avg_position: number | null;
  };
  const metricsByPrompt = new Map<string, MetricRow>((metricRows ?? []).map((r: MetricRow) => [r.prompt_id, r]));

  const { data: checkRows } = promptIds.length
    ? await supabase
        .from("checks")
        .select("id, prompt_id, engine_id, run_at")
        .in("prompt_id", promptIds)
        .gte("run_at", windowStartIso(windowDays))
    : { data: [] as { id: string; prompt_id: string; engine_id: string; run_at: string }[] };

  const checksTyped = checkRows ?? [];
  const checkIds = checksTyped.map((c) => c.id);
  const checkById = new Map(checksTyped.map((c) => [c.id, c]));

  // Chunked: a single .in() with hundreds of ids exceeds the URL limit.
  const resultRows = await selectInChunks<{ check_id: string; citations: unknown; visibility_score: number | null }>(
    checkIds,
    (ids) => supabase.from("check_results").select("check_id, citations, visibility_score").in("check_id", ids),
  );

  // Brands named and sources cited per check (recorded since runs began storing them).
  // Older checks have neither, which the score treats as "not measured", not as zero.
  const [brandRows, sourceRows] = await Promise.all([
    selectInChunks<{ check_id: string; brands: { kind: string } | { kind: string }[] | null }>(checkIds, (ids) =>
      supabase.from("check_brands").select("check_id, brands(kind)").in("check_id", ids),
    ),
    selectInChunks<{ check_id: string; domain: string }>(checkIds, (ids) =>
      supabase.from("check_sources").select("check_id, domain").in("check_id", ids),
    ),
  ]);
  const checksWithAnyBrand = new Set<string>();
  const checksWithCompetitor = new Set<string>();
  for (const r of brandRows) {
    checksWithAnyBrand.add(r.check_id);
    const brand = Array.isArray(r.brands) ? r.brands[0] : r.brands;
    if (brand && brand.kind !== "own") checksWithCompetitor.add(r.check_id);
  }
  const domainsByPrompt = new Map<string, Set<string>>();
  for (const r of sourceRows) {
    const pid = checkById.get(r.check_id)?.prompt_id;
    if (!pid || !r.domain) continue;
    if (!domainsByPrompt.has(pid)) domainsByPrompt.set(pid, new Set());
    domainsByPrompt.get(pid)!.add(r.domain.toLowerCase());
  }
  const brandDataByPrompt = new Map<string, { any: number; competitor: number }>();
  const lastRunByPrompt = new Map<string, string>();
  for (const c of checksTyped) {
    const cur = brandDataByPrompt.get(c.prompt_id) ?? { any: 0, competitor: 0 };
    if (checksWithAnyBrand.has(c.id)) cur.any++;
    if (checksWithCompetitor.has(c.id)) cur.competitor++;
    brandDataByPrompt.set(c.prompt_id, cur);
    const last = lastRunByPrompt.get(c.prompt_id);
    if (!last || c.run_at > last) lastRunByPrompt.set(c.prompt_id, c.run_at);
  }

  const runsByPrompt = new Map<string, number>();
  const enginesByPrompt = new Map<string, Set<string>>();
  for (const c of checksTyped) {
    runsByPrompt.set(c.prompt_id, (runsByPrompt.get(c.prompt_id) ?? 0) + 1);
    if (!enginesByPrompt.has(c.prompt_id)) enginesByPrompt.set(c.prompt_id, new Set());
    enginesByPrompt.get(c.prompt_id)!.add(c.engine_id);
  }

  const citationsByPrompt = new Map<string, number>();
  const trendByPrompt = new Map<string, { runAt: string; value: number }[]>();
  for (const r of resultRows ?? []) {
    const check = checkById.get(r.check_id);
    if (!check) continue;
    const pid = check.prompt_id;
    const citCount = Array.isArray(r.citations) ? r.citations.length : 0;
    if (citCount) citationsByPrompt.set(pid, (citationsByPrompt.get(pid) ?? 0) + citCount);
    if (r.visibility_score !== null && r.visibility_score !== undefined) {
      const arr = trendByPrompt.get(pid) ?? [];
      arr.push({ runAt: check.run_at, value: Number(r.visibility_score) });
      trendByPrompt.set(pid, arr);
    }
  }

  const rows: PromptRow[] = prompts.map((p) => {
    const m = metricsByPrompt.get(p.id);
    const sampleSize = Number(m?.sample_size ?? 0);
    const mentions = Number(m?.mentions ?? 0);
    const trendSorted = (trendByPrompt.get(p.id) ?? []).sort((a, b) => a.runAt.localeCompare(b.runAt));

    const brandData = brandDataByPrompt.get(p.id);
    const sourceCount = domainsByPrompt.get(p.id)?.size ?? 0;
    const priority = priorityScore({
      intent: isIntent(p.intent) ? p.intent : null,
      answers: sampleSize,
      ownMentionRate: sampleSize ? mentions / sampleSize : null,
      competitorShare: brandData && brandData.any > 0 && sampleSize ? Math.min(1, brandData.competitor / sampleSize) : null,
      distinctSources: sourceCount > 0 ? sourceCount : null,
      lastRunAt: lastRunByPrompt.get(p.id) ?? null,
    });

    return {
      id: p.id,
      text: p.text,
      category: p.category,
      intent: isIntent(p.intent) ? p.intent : null,
      persona: (p.persona as string | null) ?? null,
      priorityScore: priority.score,
      priorityParts: priority.parts,
      gscDemand: gscQueries.length ? (promptDemand(p.text, gscQueries, gscPeriodDays)?.impressions ?? null) : null,
      isActive: p.is_active,
      visibility: sampleSize ? Math.round((mentions / sampleSize) * 100) : null,
      detected: sampleSize ? mentions > 0 : null,
      avgPosition: m?.avg_position !== null && m?.avg_position !== undefined ? Number(m.avg_position) : null,
      hits: mentions,
      sampleSize,
      runs: runsByPrompt.get(p.id) ?? 0,
      citations: citationsByPrompt.get(p.id) ?? 0,
      engineCoverage: Array.from(enginesByPrompt.get(p.id) ?? []) as EngineId[],
      trend: trendSorted.map((t) => t.value),
    };
  });

  const withData = rows.filter((r) => r.sampleSize > 0);
  const avgVisibility = withData.length
    ? Math.round(withData.reduce((s, r) => s + (r.visibility ?? 0), 0) / withData.length)
    : null;
  const gapCount = withData.filter((r) => r.hits === 0).length;

  const categoryCounts = new Map<string, number>();
  for (const cat of ALL_PROMPT_CATEGORIES) categoryCounts.set(cat, 0);
  let noTopicCount = 0;
  for (const r of rows) {
    if (r.category && categoryCounts.has(r.category)) {
      categoryCounts.set(r.category, categoryCounts.get(r.category)! + 1);
    } else {
      noTopicCount++;
    }
  }
  const total = rows.length || 1;
  const categoryDistribution = [
    ...Array.from(categoryCounts.entries()).map(([category, count]) => ({
      category,
      count,
      pct: Math.round((count / total) * 100),
    })),
    { category: "No topic", count: noTopicCount, pct: Math.round((noTopicCount / total) * 100) },
  ];

  type LeaderboardRow = { category: string; rank: number; name: string; mention_rate: number };
  const leaderboardByCategory = new Map<string, { rank: number; name: string; mentionRate: number }[]>();
  for (const r of (leaderboardRows ?? []) as LeaderboardRow[]) {
    const entries = leaderboardByCategory.get(r.category) ?? [];
    entries.push({ rank: r.rank, name: r.name, mentionRate: Number(r.mention_rate) });
    leaderboardByCategory.set(r.category, entries);
  }
  const categoryLeaderboard = Array.from(leaderboardByCategory.entries()).map(([category, entries]) => ({
    category,
    entries,
  }));

  return {
    prompts: rows,
    gscQueryCount: gscQueries.length,
    totalPrompts: rows.length,
    avgVisibility,
    respondingCount: withData.length,
    respondingPct: rows.length ? Math.round((withData.length / rows.length) * 100) : 0,
    gapCount,
    categoryDistribution,
    categoryLeaderboard,
  };
}

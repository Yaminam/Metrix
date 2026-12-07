import type { SupabaseClient } from "@supabase/supabase-js";
import { ENGINE_META, sortByEngineOrder, type EngineId } from "@/config/engines";
import { selectInChunks } from "@/lib/supabase/in-chunks";
import { isCompetitorMentioned } from "@/lib/competitor-mentions";

export type PromptRun = {
  id: string;
  engineId: EngineId;
  runAt: string;
  mentioned: boolean | null;
  position: number | null;
  sentiment: "positive" | "neutral" | "negative" | null;
  rawText: string;
  citations: { url: string; title?: string }[];
};

export type PromptDetailMetrics = {
  runsCount: number;
  sampleSize: number;
  visibilityScore: number | null;
  detectionRate: number | null;
  top3Rate: number | null;
  avgPosition: number | null;
  totalMentions: number;
  trend: { date: string; value: number }[];
  perEngine: { id: EngineId; label: string; colorVar: string; visibility: number; sampleSize: number }[];
  competitors: { name: string; mentions: number }[];
  citedDomains: { domain: string; count: number }[];
  runs: PromptRun[];
};

function domainFromUrl(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

export async function getPromptDetailMetrics(
  supabase: SupabaseClient,
  promptId: string,
  windowDays = 30,
): Promise<PromptDetailMetrics> {
  const windowStart = new Date(Date.now() - windowDays * 86_400_000).toISOString();

  const { data: checkRows } = await supabase
    .from("checks")
    .select("id, engine_id, run_at, raw_response")
    .eq("prompt_id", promptId)
    .gte("run_at", windowStart)
    .order("run_at", { ascending: false });

  const checks = checkRows ?? [];
  const checkIds = checks.map((c) => c.id);

  type ResultRow = {
    check_id: string;
    mentioned: boolean;
    position: number | null;
    sentiment: "positive" | "neutral" | "negative" | null;
    citations: { url: string; title?: string }[];
    competitor_mentions: Record<string, boolean | { mentioned: boolean; sentiment: string | null }>;
    visibility_score: number | null;
  };

  // Chunked: a single .in() with hundreds of ids exceeds the URL limit.
  const resultRows = await selectInChunks<ResultRow>(checkIds, (ids) =>
    supabase
      .from("check_results")
      .select("check_id, mentioned, position, sentiment, citations, competitor_mentions, visibility_score")
      .in("check_id", ids),
  );

  const resultByCheck = new Map<string, ResultRow>(resultRows.map((r: ResultRow) => [r.check_id, r]));

  let sumVis = 0;
  let visCount = 0;
  let mentions = 0;
  let sampleSize = 0;
  let sumPos = 0;
  let posCount = 0;
  let top3Count = 0;

  const perEngineAgg = new Map<string, { mentions: number; sample: number }>();
  const trendByDate = new Map<string, { sum: number; count: number }>();
  const competitorAgg = new Map<string, number>();
  const domainAgg = new Map<string, number>();
  const runs: PromptRun[] = [];

  for (const c of checks) {
    const r = resultByCheck.get(c.id);
    const rawText: string = c.raw_response?.text ?? "";
    const citations: { url: string; title?: string }[] = r?.citations ?? c.raw_response?.citations ?? [];

    runs.push({
      id: c.id,
      engineId: c.engine_id as EngineId,
      runAt: c.run_at,
      mentioned: r?.mentioned ?? null,
      position: r?.position ?? null,
      sentiment: r?.sentiment ?? null,
      rawText,
      citations,
    });

    if (!r) continue;
    sampleSize++;
    if (r.mentioned) mentions++;

    if (r.visibility_score !== null && r.visibility_score !== undefined) {
      const v = Number(r.visibility_score);
      sumVis += v;
      visCount++;
      const day = c.run_at.slice(0, 10);
      const t = trendByDate.get(day) ?? { sum: 0, count: 0 };
      t.sum += v;
      t.count++;
      trendByDate.set(day, t);
    }

    if (r.position !== null && r.position !== undefined) {
      const pos = Number(r.position);
      sumPos += pos;
      posCount++;
      if (pos <= 3) top3Count++;
    }

    const eAgg = perEngineAgg.get(c.engine_id) ?? { mentions: 0, sample: 0 };
    eAgg.sample++;
    if (r.mentioned) eAgg.mentions++;
    perEngineAgg.set(c.engine_id, eAgg);

    for (const [name, value] of Object.entries(r.competitor_mentions ?? {})) {
      if (isCompetitorMentioned(value)) competitorAgg.set(name, (competitorAgg.get(name) ?? 0) + 1);
    }

    for (const cit of citations) {
      const domain = domainFromUrl(cit.url);
      if (domain) domainAgg.set(domain, (domainAgg.get(domain) ?? 0) + 1);
    }
  }

  const perEngine = sortByEngineOrder(
    Array.from(perEngineAgg.entries())
      .filter(([id]) => id in ENGINE_META)
      .map(([id]) => ({ id })),
  ).map(({ id }) => {
    const agg = perEngineAgg.get(id)!;
    const engineId = id as EngineId;
    return {
      id: engineId,
      label: ENGINE_META[engineId].label,
      colorVar: ENGINE_META[engineId].colorVar,
      visibility: agg.sample ? Math.round((agg.mentions / agg.sample) * 100) : 0,
      sampleSize: agg.sample,
    };
  });

  const trend = Array.from(trendByDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, t]) => ({ date, value: Math.round(t.sum / t.count) }));

  const competitors = Array.from(competitorAgg.entries())
    .map(([name, count]) => ({ name, mentions: count }))
    .sort((a, b) => b.mentions - a.mentions);

  const citedDomains = Array.from(domainAgg.entries())
    .map(([domain, count]) => ({ domain, count }))
    .sort((a, b) => b.count - a.count);

  return {
    runsCount: checks.length,
    sampleSize,
    visibilityScore: visCount ? Math.round(sumVis / visCount) : null,
    detectionRate: sampleSize ? Math.round((mentions / sampleSize) * 100) : null,
    top3Rate: posCount ? Math.round((top3Count / posCount) * 100) : null,
    avgPosition: posCount ? Math.round((sumPos / posCount) * 10) / 10 : null,
    totalMentions: mentions,
    trend,
    perEngine,
    competitors,
    citedDomains,
    runs,
  };
}

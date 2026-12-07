import type { SupabaseClient } from "@supabase/supabase-js";
import { ENGINE_META, type EngineId } from "@/config/engines";
import { loadBrandPaths, ownCitationKeys } from "./own-keys";

// General, engine-specific GEO guidance - how each engine is known to ground
// its answers, not brand-specific claims. Paired below with each brand's own
// weakest prompts per engine (real data), not a substitute for it.
export const ENGINE_TIPS: Record<EngineId, string> = {
  chatgpt:
    "ChatGPT leans on well-indexed, clearly-structured pages when it browses. Make sure your site is indexed and answers common questions directly, in plain language.",
  gemini:
    "Gemini draws heavily on Google's own index and Search-linked sources - the SEO fundamentals that help you rank in Search (backlinks, structured data, page speed) carry over directly here.",
  claude:
    "Claude tends to favor established, consistently-published sources over one-off content. A steady publishing track record on your own domain builds up over time.",
  perplexity:
    "Perplexity cites its sources directly, so getting featured on frequently-cited third-party sites (review platforms, forums, comparison articles) is the fastest lever here - check the Citations page for which domains it's already pulling from.",
  google_ai_mode:
    "Google AI Mode builds its answers from Google Search results, so ranking in Google and being covered on the pages it cites is the lever here - check the Citations page for which domains it pulls from.",
  grok: "Grok draws on real-time conversation on X - an active, engaged presence there can move visibility here faster than on the other engines.",
};

export type EngineRecommendation = {
  id: EngineId;
  label: string;
  visibility: number;
  mentions: number;
  sampleSize: number;
  weakPrompts: { id: string; text: string; rate: number }[];
  tip: string;
};

export type RecommendationsPageMetrics = {
  hasData: boolean;
  engines: EngineRecommendation[];
  noDataEngineLabels: string[];
  ownDomainPct: number | null;
  opportunityCount: number;
};

export async function getRecommendationsPageMetrics(
  supabase: SupabaseClient,
  projectId: string,
  domain: string | null,
  enabledEngineIds: string[],
  windowDays = 30,
): Promise<RecommendationsPageMetrics> {
  const args = { target_project_id: projectId, window_days: windowDays };

  const [{ data: engineRows }, { data: gapRows }, { data: citationRows }, { data: oppRows }, { data: aliasRows }, brandPaths] =
    await Promise.all([
      supabase.rpc("get_project_engine_breakdown", args),
      supabase.rpc("get_project_engine_prompt_gaps", args),
      supabase.rpc("get_project_citation_leaderboard", { ...args, limit_n: 50 }),
      supabase.rpc("get_project_opportunities", args),
      supabase.from("project_domain_aliases").select("domain").eq("project_id", projectId),
      loadBrandPaths(supabase, projectId),
    ]);

  type EngineRow = { engine_id: string; sample_size: number; mentions: number; visibility_rate: number };
  const engineRowsTyped = (engineRows ?? []) as EngineRow[];
  const bySampleId = new Map(engineRowsTyped.map((r) => [r.engine_id, r]));

  type GapRow = { engine_id: string; prompt_id: string; prompt_text: string; mentions: number; sample_size: number };
  const gapRowsTyped = (gapRows ?? []) as GapRow[];

  const hasData = engineRowsTyped.some((r) => Number(r.sample_size) > 0);

  const engines: EngineRecommendation[] = [];
  const noDataEngineLabels: string[] = [];

  for (const engineId of enabledEngineIds) {
    if (!(engineId in ENGINE_META)) continue;
    const id = engineId as EngineId;
    const row = bySampleId.get(engineId);
    const sampleSize = Number(row?.sample_size ?? 0);

    if (sampleSize === 0) {
      noDataEngineLabels.push(ENGINE_META[id].label);
      continue;
    }

    const weakPrompts = gapRowsTyped
      .filter((g) => g.engine_id === engineId && Number(g.sample_size) > 0)
      .map((g) => ({
        id: g.prompt_id,
        text: g.prompt_text,
        rate: Math.round((Number(g.mentions) / Number(g.sample_size)) * 100),
      }))
      .filter((p) => p.rate < 100)
      .slice(0, 3);

    engines.push({
      id,
      label: ENGINE_META[id].label,
      visibility: Number(row?.visibility_rate ?? 0),
      mentions: Number(row?.mentions ?? 0),
      sampleSize,
      weakPrompts,
      tip: ENGINE_TIPS[id],
    });
  }

  engines.sort((a, b) => a.visibility - b.visibility);

  const citationRowsTyped = (citationRows ?? []) as { domain: string; citations: number }[];
  const citationTotal = citationRowsTyped.reduce((s, c) => s + Number(c.citations), 0);
  const ownDomains = ownCitationKeys(domain, (aliasRows ?? []).map((a) => a.domain as string), brandPaths);
  const ownCitations = ownDomains.size
    ? citationRowsTyped.filter((c) => ownDomains.has(c.domain)).reduce((s, c) => s + Number(c.citations), 0)
    : 0;
  const ownDomainPct = citationTotal ? Number(((ownCitations / citationTotal) * 100).toFixed(1)) : null;

  return {
    hasData,
    engines,
    noDataEngineLabels,
    ownDomainPct,
    opportunityCount: (oppRows ?? []).length,
  };
}

import type { SupabaseClient } from "@supabase/supabase-js";
import { getRealOverviewMetrics, getVisibilityPageMetrics } from "@/lib/metrics/real-metrics";
import { getOverviewExtras } from "@/lib/metrics/overview-extras";
import { getPromptDetailMetrics, type PromptDetailMetrics } from "@/lib/metrics/prompt-detail";
import { gatherOpportunityEvidence } from "@/lib/opportunities/evidence";
import { generateOpportunityAnalysis, generateImprovementPlan, type OpportunityAnalysis, type ImprovementPlan } from "@/server/opportunities/analyze";
import { EngineConfigError, EngineApiError } from "@/lib/engines/types";
import { createServiceClient } from "@/server/supabase/service";
import type { EngineId } from "@/config/engines";

export type ReportOpportunity = {
  promptText: string;
  brandMentionRate: number;
  topCompetitorName: string | null;
  topCompetitorRate: number | null;
  gap: number | null;
  analysis: OpportunityAnalysis | null;
};

export type PromptDetailSection = {
  id: string;
  text: string;
  metrics: PromptDetailMetrics;
};

export type DashboardReportData = {
  hasData: boolean;
  windowDays: number;
  visibilityScore: number | null;
  detectionRate: number | null;
  top3Rate: number | null;
  avgPosition: number | null;
  totalMentions: number;
  checksTotal: number;
  resultsTotal: number;
  activePromptsCount: number;
  ownDomainPct: number | null;
  sentiment: { positivePct: number | null; neutralPct: number | null; negativePct: number | null };
  engineBreakdown: {
    id: EngineId;
    label: string;
    visibility: number;
    mentions: number;
    sampleSize: number;
    avgPosition: number | null;
    sentiment: "positive" | "neutral" | "negative" | null;
  }[];
  shareOfVoice: { name: string; pct: number }[];
  trend: { dates: string[]; byEngine: { id: EngineId; label: string; color: string; values: number[] }[] };
  citationLeaderboard: { domain: string; citations: number; pct: number }[];
  promptMetrics: { id: string; text: string; visibility: number | null; hits: number; outOf: number }[];
  opportunities: ReportOpportunity[];
  improvementPlan: ImprovementPlan | null;
  promptDetails: PromptDetailSection[];
  promptDetailsTotalActive: number;
};

type RawOpportunity = {
  prompt_id: string;
  prompt_text: string;
  brand_mention_rate: number;
  top_competitor_name: string | null;
  top_competitor_rate: number | null;
  gap: number | null;
};

const ANALYSIS_TTL_HOURS = 24;
const MAX_ANALYZED_OPPORTUNITIES = 5;
const MAX_PLAN_GAPS = 3;
const MAX_DETAILED_PROMPTS = 20;

function hoursSince(iso: string): number {
  return (Date.now() - new Date(iso).getTime()) / (1000 * 60 * 60);
}

// Reuses a cached analysis if it's fresh; otherwise generates one from real
// evidence (actual response snippets + real cited domains) and caches it -
// same rules as the interactive "Analyze this gap" button on the
// Opportunities page, just invoked while a report is being assembled
// instead of from a click. Never fabricates a reason when there's no real
// evidence to ground one in.
export async function getOrGenerateOpportunityAnalysis(
  supabase: SupabaseClient,
  projectId: string,
  o: RawOpportunity,
  generate: boolean,
): Promise<OpportunityAnalysis | null> {
  if (!o.top_competitor_name) return null;

  const { data: existing } = await supabase
    .from("opportunity_analyses")
    .select("summary, likely_reason, recommended_action, created_at")
    .eq("prompt_id", o.prompt_id)
    .eq("competitor_name", o.top_competitor_name)
    .order("created_at", { ascending: false })
    .limit(1);

  const cached = existing?.[0]
    ? { summary: existing[0].summary, likelyReason: existing[0].likely_reason, recommendedAction: existing[0].recommended_action }
    : null;
  if (cached && existing && hoursSince(existing[0].created_at) < ANALYSIS_TTL_HOURS) return cached;
  // Reading a report must not spend money unless the caller explicitly allowed it.
  if (!generate) return cached;

  const evidence = await gatherOpportunityEvidence(
    supabase,
    projectId,
    o.prompt_id,
    o.top_competitor_name,
    o.brand_mention_rate,
    o.top_competitor_rate ?? 0,
  );
  if (!evidence) return cached;

  try {
    const { analysis, costUsd } = await generateOpportunityAnalysis(evidence);
    const service = createServiceClient();
    await service.from("opportunity_analyses").insert({
      prompt_id: o.prompt_id,
      competitor_name: o.top_competitor_name,
      summary: analysis.summary,
      likely_reason: analysis.likelyReason,
      recommended_action: analysis.recommendedAction,
      evidence_count: evidence.competitorSnippets.length + evidence.citedDomains.length,
      cost_usd: costUsd,
    });
    return analysis;
  } catch (err) {
    if (err instanceof EngineConfigError || err instanceof EngineApiError) return cached;
    return cached;
  }
}

export async function getOrGenerateImprovementPlan(
  supabase: SupabaseClient,
  projectId: string,
  rawOpportunities: RawOpportunity[],
  generate: boolean,
): Promise<ImprovementPlan | null> {
  const { data: existing } = await supabase
    .from("improvement_plans")
    .select("summary, actions, created_at")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(1);

  const cached = existing?.[0] ? { summary: existing[0].summary, actions: existing[0].actions as string[] } : null;
  if (cached && existing && hoursSince(existing[0].created_at) < ANALYSIS_TTL_HOURS) return cached;
  if (!generate) return cached;

  const topGaps = rawOpportunities.slice(0, MAX_PLAN_GAPS).filter((o) => o.top_competitor_name);
  if (topGaps.length === 0) return cached;

  const evidenceList = (
    await Promise.all(
      topGaps.map((o) =>
        gatherOpportunityEvidence(supabase, projectId, o.prompt_id, o.top_competitor_name as string, o.brand_mention_rate, o.top_competitor_rate ?? 0),
      ),
    )
  ).filter((e): e is NonNullable<typeof e> => e !== null);
  if (evidenceList.length === 0) return cached;

  try {
    const { plan, costUsd } = await generateImprovementPlan(evidenceList);
    const service = createServiceClient();
    await service.from("improvement_plans").insert({ project_id: projectId, summary: plan.summary, actions: plan.actions, cost_usd: costUsd });
    return plan;
  } catch {
    return cached;
  }
}

// Every figure a whole-brand report needs, pulled from the same real
// aggregation functions the live dashboard uses - a report must never
// present a different number than what the product itself shows. This also
// rolls in a full per-prompt detail section for every active prompt (capped
// at MAX_DETAILED_PROMPTS) and the grounded "how to improve" analysis, so
// the report is a complete standalone document rather than a summary that
// sends the reader back into the app for the real detail.
export async function getDashboardReportData(
  supabase: SupabaseClient,
  orgId: string,
  projectId: string,
  domain: string | null,
  windowDays = 30,
  // `generate` lets this call write fresh AI analyses (a paid provider call). Only a signed-in,
  // authorized caller inside the spend cap may pass true. The public share page never does:
  // it shows what has already been analysed and spends nothing.
  opts: { generate?: boolean } = {},
): Promise<DashboardReportData> {
  const generate = opts.generate === true;
  const [overview, visibility, extras, { data: opportunityRows }, { data: promptRows }] = await Promise.all([
    getRealOverviewMetrics(supabase, projectId, domain, windowDays),
    getVisibilityPageMetrics(supabase, projectId, windowDays),
    getOverviewExtras(supabase, orgId, projectId, windowDays),
    supabase.rpc("get_project_opportunities", { target_project_id: projectId }),
    supabase.from("prompts").select("id, text").eq("project_id", projectId).eq("is_active", true).order("created_at", { ascending: true }),
  ]);

  const rawOpportunities = (opportunityRows ?? []) as RawOpportunity[];
  const activePrompts = promptRows ?? [];

  const [opportunities, improvementPlan, promptDetailsRaw] = await Promise.all([
    Promise.all(
      rawOpportunities.slice(0, MAX_ANALYZED_OPPORTUNITIES).map(async (o) => ({
        promptText: o.prompt_text,
        brandMentionRate: o.brand_mention_rate,
        topCompetitorName: o.top_competitor_name,
        topCompetitorRate: o.top_competitor_rate,
        gap: o.gap,
        analysis: await getOrGenerateOpportunityAnalysis(supabase, projectId, o, generate),
      })),
    ).then((analyzed) => [
      ...analyzed,
      ...rawOpportunities.slice(MAX_ANALYZED_OPPORTUNITIES).map((o) => ({
        promptText: o.prompt_text,
        brandMentionRate: o.brand_mention_rate,
        topCompetitorName: o.top_competitor_name,
        topCompetitorRate: o.top_competitor_rate,
        gap: o.gap,
        analysis: null as OpportunityAnalysis | null,
      })),
    ]),
    getOrGenerateImprovementPlan(supabase, projectId, rawOpportunities, generate),
    Promise.all(
      activePrompts.slice(0, MAX_DETAILED_PROMPTS).map(async (p) => ({
        id: p.id,
        text: p.text,
        metrics: await getPromptDetailMetrics(supabase, p.id, windowDays),
      })),
    ),
  ]);

  return {
    hasData: overview.hasData,
    windowDays,
    visibilityScore: overview.visibilityScore,
    detectionRate: extras.detectionRate,
    top3Rate: extras.top3Rate,
    avgPosition: overview.avgPosition,
    totalMentions: overview.mentionedTotal,
    checksTotal: overview.checksTotal,
    resultsTotal: overview.resultsTotal,
    activePromptsCount: extras.activePromptsCount,
    ownDomainPct: overview.ownDomainPct,
    sentiment: {
      positivePct: overview.positivePct,
      neutralPct: overview.neutralPct,
      negativePct: overview.negativePct,
    },
    engineBreakdown: overview.engineBreakdown,
    shareOfVoice: overview.shareOfVoice,
    trend: { dates: visibility.dates, byEngine: visibility.trendByEngine },
    citationLeaderboard: overview.citationLeaderboard,
    promptMetrics: overview.promptMetrics.map((p) => ({ id: p.id, text: p.text, visibility: p.visibility, hits: p.hits, outOf: p.outOf })),
    opportunities,
    improvementPlan,
    promptDetails: promptDetailsRaw,
    promptDetailsTotalActive: activePrompts.length,
  };
}

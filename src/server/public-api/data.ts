import "server-only";
import { getRealOverviewMetrics } from "@/lib/metrics/real-metrics";
import { actionDelta, type MeasurementLike } from "@/lib/action-items/rules";
import type { ApiContext } from "./handler";

/**
 * What the read API returns. Field names are snake_case and stable: they are a public contract.
 * Definitions match the app: visibility = % of analysed AI answers that mention the brand; share of voice
 * = the brand's share of all brand mentions; rank = position among brands by share of voice.
 */

export async function listBrands(ctx: ApiContext) {
  const { data } = await ctx.db.from("projects").select("id, brand_name, domain, country, created_at").eq("org_id", ctx.orgId).order("created_at", { ascending: true });
  return (data ?? []).map((p) => ({ id: p.id, name: p.brand_name, domain: p.domain, country: p.country, created_at: p.created_at }));
}

export async function brandMetrics(ctx: ApiContext, brand: { id: string; brand_name: string; domain: string | null }, window: number) {
  const m = await getRealOverviewMetrics(ctx.db, brand.id, brand.domain, window);
  const rankIdx = m.mentionedTotal > 0 ? m.shareOfVoice.findIndex((s) => s.name === brand.brand_name) : -1;
  return {
    brand_id: brand.id,
    window_days: window,
    answers_analysed: m.resultsTotal,
    visibility_pct: m.visibilityScore,
    share_of_voice_pct: m.shareOfVoice.find((s) => s.name === brand.brand_name)?.pct ?? null,
    rank: rankIdx >= 0 ? rankIdx + 1 : null,
    avg_position: m.avgPosition,
    sentiment: { positive_pct: m.positivePct, neutral_pct: m.neutralPct, negative_pct: m.negativePct },
    engines: m.engineBreakdown.map((e) => ({ engine: e.id, visibility_pct: e.visibility, answers: e.sampleSize, avg_position: e.avgPosition })),
    share_of_voice: m.shareOfVoice.map((s) => ({ name: s.name, pct: s.pct, is_brand: s.name === brand.brand_name })),
    top_sources: m.citationLeaderboard.slice(0, 10).map((c) => ({ domain: c.domain, citations: c.citations, pct: c.pct })),
  };
}

export async function brandPrompts(ctx: ApiContext, brand: { id: string; domain: string | null }, window: number) {
  const m = await getRealOverviewMetrics(ctx.db, brand.id, brand.domain, window);
  return m.promptMetrics.map((p) => ({
    id: p.id,
    text: p.text,
    visibility_pct: p.outOf > 0 ? Math.round((p.hits / p.outOf) * 1000) / 10 : null,
    answers: p.outOf,
    mentions: p.hits,
    avg_position: p.avgPosition,
    sentiment: p.sentiment,
  }));
}

export async function brandRuns(ctx: ApiContext, brandId: string, limit: number) {
  const { data: runs } = await ctx.db
    .from("runs")
    .select("id, kind, trigger, status, total_jobs, done_jobs, failed_jobs, credits_used, created_at, finished_at")
    .eq("project_id", brandId)
    .eq("org_id", ctx.orgId)
    .order("created_at", { ascending: false })
    .limit(limit);
  const ids = (runs ?? []).map((r) => r.id as string);
  const { data: changes } = ids.length ? await ctx.db.from("run_changes").select("run_id, significant, summary").in("run_id", ids) : { data: [] };
  const byRun = new Map((changes ?? []).map((c) => [c.run_id as string, c]));
  return (runs ?? []).map((r) => {
    const c = byRun.get(r.id as string);
    return {
      id: r.id,
      kind: r.kind,
      trigger: r.trigger ?? "manual",
      status: r.status,
      answers: r.done_jobs,
      failed: r.failed_jobs,
      credits_used: Number(r.credits_used) || 0,
      created_at: r.created_at,
      finished_at: r.finished_at,
      changes: c ? { significant: c.significant, summary: c.summary } : null,
    };
  });
}

export async function brandActions(ctx: ApiContext, brandId: string) {
  const { data: actions } = await ctx.db
    .from("actions")
    .select("id, title, fix_type, status, prompt_ids, competitor, due_date, shipped_at, created_at")
    .eq("project_id", brandId)
    .eq("org_id", ctx.orgId)
    .order("created_at", { ascending: false })
    .limit(200);
  const ids = (actions ?? []).map((a) => a.id as string);
  const { data: ms } = ids.length ? await ctx.db.from("action_measurements").select("action_id, kind, offset_days, status, result").in("action_id", ids) : { data: [] };
  return (actions ?? []).map((a) => {
    const list = (ms ?? []).filter((m) => m.action_id === a.id) as unknown as MeasurementLike[];
    const d = actionDelta(list);
    return {
      id: a.id,
      title: a.title,
      fix_type: a.fix_type,
      status: a.status,
      prompt_ids: a.prompt_ids,
      competitor: a.competitor,
      due_date: a.due_date,
      shipped_at: a.shipped_at,
      created_at: a.created_at,
      result: d ? { before_pct: d.before, after_pct: d.after, delta_points: d.delta, after_days: d.afterDays } : null,
    };
  });
}

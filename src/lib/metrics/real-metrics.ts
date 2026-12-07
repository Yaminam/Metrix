import type { SupabaseClient } from "@supabase/supabase-js";
import { ENGINE_META, type EngineId } from "@/config/engines";
import { loadBrandPaths, ownCitationKeys } from "./own-keys";

export type RealMetrics = {
  hasData: boolean;
  checksTotal: number;
  resultsTotal: number;
  mentionedTotal: number;
  visibilityScore: number | null;
  avgPosition: number | null;
  positivePct: number | null;
  neutralPct: number | null;
  negativePct: number | null;
  engineBreakdown: {
    id: EngineId;
    label: string;
    visibility: number;
    mentions: number;
    sampleSize: number;
    avgPosition: number | null;
    sentiment: "positive" | "neutral" | "negative" | null;
  }[];
  shareOfVoice: { name: string; pct: number; sentiment: "positive" | "neutral" | "negative" | null }[];
  trend: { date: string; value: number }[];
  citationLeaderboard: { domain: string; citations: number; pct: number }[];
  ownDomainPct: number | null;
  promptMetrics: {
    id: string;
    text: string;
    visibility: number | null;
    avgPosition: number | null;
    sentiment: "positive" | "neutral" | "negative" | null;
    hits: number;
    outOf: number;
  }[];
};

export function normalizeDomain(d: string | null | undefined): string | null {
  if (!d) return null;
  return d.toLowerCase().replace(/^www\./, "").replace(/\/.*$/, "");
}

/**
 * Share of voice, one definition everywhere: of all brand mentions in the answers, the share that
 * names this brand. Mentions are the rate times the answers it was measured on (a brand's rate is a %
 * of answers). Without a sample size every row counts equally, which is the same thing when every
 * brand was measured on the same answers.
 */
export function normalizeShareOfVoice(
  rows: { name: string; mention_rate: number | null; sample_size?: number | string | null; dominant_sentiment?: string | null }[],
): { name: string; pct: number; sentiment: "positive" | "neutral" | "negative" | null }[] {
  const raw = rows.map((r) => {
    const sample = r.sample_size === undefined || r.sample_size === null ? 1 : Number(r.sample_size) || 0;
    return {
      name: r.name,
      mentions: ((Number(r.mention_rate) || 0) / 100) * sample,
      sentiment: (r.dominant_sentiment as "positive" | "neutral" | "negative" | null | undefined) ?? null,
    };
  });
  const total = raw.reduce((s, r) => s + r.mentions, 0) || 1;
  return raw
    .map((r) => ({ name: r.name, pct: Math.round((r.mentions / total) * 100), sentiment: r.sentiment }))
    .sort((a, b) => b.pct - a.pct);
}

export async function getRealOverviewMetrics(
  supabase: SupabaseClient,
  projectId: string,
  domain: string | null,
  windowDays = 30,
): Promise<RealMetrics> {
  const args = { target_project_id: projectId, window_days: windowDays };

  const [{ data: summaryRows }, { data: engineRows }, { data: sovRows }, { data: trendRows }, { data: citationRows }, { data: promptRows }, brandPaths] =
    await Promise.all([
      supabase.rpc("get_project_overview_summary", args),
      supabase.rpc("get_project_engine_breakdown", args),
      supabase.rpc("get_project_share_of_voice", args),
      supabase.rpc("get_project_visibility_trend", args),
      // limit_n is passed explicitly: two overloads of this function exist,
      // and a call with only (target_project_id, window_days) is ambiguous,
      // so PostgREST rejects it and the leaderboard silently came back empty.
      supabase.rpc("get_project_citation_leaderboard", { ...args, limit_n: 10 }),
      supabase.rpc("get_project_prompt_metrics", args),
      loadBrandPaths(supabase, projectId),
    ]);

  const summary = summaryRows?.[0];
  const checksTotal = Number(summary?.checks_total ?? 0);
  const resultsTotal = Number(summary?.results_total ?? 0);
  const mentionedTotal = Number(summary?.mentioned_total ?? 0);
  const hasData = resultsTotal > 0;

  type EngineBreakdownRow = {
    engine_id: string;
    sample_size: number;
    mentions: number;
    visibility_rate: number;
    avg_position: number | null;
    dominant_sentiment: "positive" | "neutral" | "negative" | null;
  };
  const engineBreakdown = ((engineRows ?? []) as EngineBreakdownRow[])
    .filter((r) => r.engine_id in ENGINE_META)
    .map((r) => ({
      id: r.engine_id as EngineId,
      label: ENGINE_META[r.engine_id as EngineId].label,
      visibility: Number(r.visibility_rate) || 0,
      mentions: Number(r.mentions) || 0,
      sampleSize: Number(r.sample_size) || 0,
      avgPosition: r.avg_position !== null ? Number(r.avg_position) : null,
      sentiment: r.dominant_sentiment,
    }));

  const shareOfVoice = normalizeShareOfVoice(sovRows ?? []);

  type TrendRow = { check_date: string; engine_id: string; mentions: number; sample_size: number };
  const trendRowsTyped = (trendRows ?? []) as TrendRow[];
  const dates = Array.from(new Set(trendRowsTyped.map((r) => r.check_date))).sort();
  const totalsByDate = new Map<string, { mentions: number; sampleSize: number }>();
  for (const r of trendRowsTyped) {
    const cur = totalsByDate.get(r.check_date) ?? { mentions: 0, sampleSize: 0 };
    totalsByDate.set(r.check_date, {
      mentions: cur.mentions + Number(r.mentions),
      sampleSize: cur.sampleSize + Number(r.sample_size),
    });
  }
  const trend = dates.map((date) => {
    const v = totalsByDate.get(date)!;
    return { date, value: v.sampleSize ? Math.round((v.mentions / v.sampleSize) * 100) : 0 };
  });

  const citationRowsTyped = (citationRows ?? []) as { domain: string; citations: number }[];
  const citationTotal = citationRowsTyped.reduce((s, c) => s + Number(c.citations), 0);
  const citationLeaderboard = citationRowsTyped.map((c) => ({
    domain: c.domain,
    citations: Number(c.citations),
    pct: citationTotal ? Number(((Number(c.citations) / citationTotal) * 100).toFixed(1)) : 0,
  }));
  const ownKeys = ownCitationKeys(domain, [], brandPaths);
  const ownDomainCitations = ownKeys.size
    ? citationRowsTyped.filter((c) => ownKeys.has(c.domain)).reduce((s, c) => s + Number(c.citations), 0)
    : 0;
  const ownDomainPct = citationTotal ? Number(((ownDomainCitations / citationTotal) * 100).toFixed(1)) : null;

  type PromptRow = {
    prompt_id: string;
    prompt_text: string;
    mentions: number;
    sample_size: number;
    avg_position: number | null;
    dominant_sentiment: "positive" | "neutral" | "negative" | null;
  };
  const promptMetrics = ((promptRows ?? []) as PromptRow[]).map((r) => {
    const sampleSize = Number(r.sample_size) || 0;
    const mentions = Number(r.mentions) || 0;
    return {
      id: r.prompt_id,
      text: r.prompt_text,
      visibility: sampleSize ? Math.round((mentions / sampleSize) * 100) : null,
      avgPosition: r.avg_position !== null ? Number(r.avg_position) : null,
      sentiment: r.dominant_sentiment,
      hits: mentions,
      outOf: sampleSize,
    };
  });

  return {
    hasData,
    checksTotal,
    resultsTotal,
    mentionedTotal,
    visibilityScore: summary?.visibility_score !== null && summary?.visibility_score !== undefined ? Number(summary.visibility_score) : null,
    avgPosition: summary?.avg_position !== null && summary?.avg_position !== undefined ? Number(summary.avg_position) : null,
    positivePct: summary?.positive_pct !== null && summary?.positive_pct !== undefined ? Number(summary.positive_pct) : null,
    neutralPct: summary?.neutral_pct !== null && summary?.neutral_pct !== undefined ? Number(summary.neutral_pct) : null,
    negativePct: summary?.negative_pct !== null && summary?.negative_pct !== undefined ? Number(summary.negative_pct) : null,
    engineBreakdown,
    shareOfVoice,
    trend,
    citationLeaderboard,
    ownDomainPct,
    promptMetrics,
  };
}

// ---------------------------------------------------------------------------
// Visibility page - full per-engine trend + full prompt list (deeper than
// the Overview summary, which collapses engines into one combined trend).
// ---------------------------------------------------------------------------

export type VisibilityPageMetrics = {
  hasData: boolean;
  checksTotal: number;
  resultsTotal: number;
  visibilityScore: number | null;
  avgPosition: number | null;
  engineBreakdown: RealMetrics["engineBreakdown"];
  dates: string[];
  trendAll: { date: string; value: number }[];
  trendByEngine: { id: EngineId; label: string; color: string; values: number[] }[];
  promptMetrics: RealMetrics["promptMetrics"];
};

export async function getVisibilityPageMetrics(
  supabase: SupabaseClient,
  projectId: string,
  windowDays = 30,
): Promise<VisibilityPageMetrics> {
  const args = { target_project_id: projectId, window_days: windowDays };

  const [{ data: summaryRows }, { data: engineRows }, { data: trendRows }, { data: promptRows }] = await Promise.all([
    supabase.rpc("get_project_overview_summary", args),
    supabase.rpc("get_project_engine_breakdown", args),
    supabase.rpc("get_project_visibility_trend", args),
    supabase.rpc("get_project_prompt_metrics", args),
  ]);

  const summary = summaryRows?.[0];
  const checksTotal = Number(summary?.checks_total ?? 0);
  const resultsTotal = Number(summary?.results_total ?? 0);
  const hasData = resultsTotal > 0;

  type EngineRow = {
    engine_id: string;
    sample_size: number;
    mentions: number;
    visibility_rate: number;
    avg_position: number | null;
    dominant_sentiment: "positive" | "neutral" | "negative" | null;
  };
  const engineBreakdown: RealMetrics["engineBreakdown"] = ((engineRows ?? []) as EngineRow[])
    .filter((r) => r.engine_id in ENGINE_META)
    .map((r) => ({
      id: r.engine_id as EngineId,
      label: ENGINE_META[r.engine_id as EngineId].label,
      visibility: Number(r.visibility_rate) || 0,
      mentions: Number(r.mentions) || 0,
      sampleSize: Number(r.sample_size) || 0,
      avgPosition: r.avg_position !== null ? Number(r.avg_position) : null,
      sentiment: r.dominant_sentiment,
    }));

  type TrendRow = { check_date: string; engine_id: string; mentions: number; sample_size: number };
  const trendRowsTyped = (trendRows ?? []) as TrendRow[];
  const dates = Array.from(new Set(trendRowsTyped.map((r) => r.check_date))).sort();

  const totalsByDate = new Map<string, { mentions: number; sampleSize: number }>();
  const byEngineByDate = new Map<string, Map<string, { mentions: number; sampleSize: number }>>();
  for (const r of trendRowsTyped) {
    const mentions = Number(r.mentions);
    const sampleSize = Number(r.sample_size);
    const cur = totalsByDate.get(r.check_date) ?? { mentions: 0, sampleSize: 0 };
    totalsByDate.set(r.check_date, { mentions: cur.mentions + mentions, sampleSize: cur.sampleSize + sampleSize });

    if (!byEngineByDate.has(r.engine_id)) byEngineByDate.set(r.engine_id, new Map());
    byEngineByDate.get(r.engine_id)!.set(r.check_date, { mentions, sampleSize });
  }

  const trendAll = dates.map((date) => {
    const v = totalsByDate.get(date)!;
    return { date, value: v.sampleSize ? Math.round((v.mentions / v.sampleSize) * 100) : 0 };
  });

  const trendByEngine = engineBreakdown.map((e) => {
    const dateMap = byEngineByDate.get(e.id) ?? new Map();
    return {
      id: e.id,
      label: e.label,
      color: ENGINE_META[e.id].colorVar,
      values: dates.map((d) => {
        const v = dateMap.get(d);
        return v && v.sampleSize ? Math.round((v.mentions / v.sampleSize) * 100) : 0;
      }),
    };
  });

  type PromptRow = {
    prompt_id: string;
    prompt_text: string;
    mentions: number;
    sample_size: number;
    avg_position: number | null;
    dominant_sentiment: "positive" | "neutral" | "negative" | null;
  };
  const promptMetrics = ((promptRows ?? []) as PromptRow[]).map((r) => {
    const sampleSize = Number(r.sample_size) || 0;
    const mentions = Number(r.mentions) || 0;
    return {
      id: r.prompt_id,
      text: r.prompt_text,
      visibility: sampleSize ? Math.round((mentions / sampleSize) * 100) : null,
      avgPosition: r.avg_position !== null ? Number(r.avg_position) : null,
      sentiment: r.dominant_sentiment,
      hits: mentions,
      outOf: sampleSize,
    };
  });

  return {
    hasData,
    checksTotal,
    resultsTotal,
    visibilityScore: summary?.visibility_score != null ? Number(summary.visibility_score) : null,
    avgPosition: summary?.avg_position != null ? Number(summary.avg_position) : null,
    engineBreakdown,
    dates,
    trendAll,
    trendByEngine,
    promptMetrics,
  };
}

// ---------------------------------------------------------------------------
// Share of Voice page - real daily trend per name (not a reused visibility
// proxy), full leaderboard, and a "where you're losing" preview.
// ---------------------------------------------------------------------------

export type ShareOfVoicePageMetrics = {
  hasData: boolean;
  shareOfVoice: { name: string; pct: number; rawRate: number; sampleSize: number }[];
  dates: string[];
  trendSeries: { name: string; color: string; values: number[] }[];
  opportunityPreview: {
    prompt_id: string;
    prompt_text: string;
    brand_mention_rate: number;
    top_competitor_name: string | null;
    top_competitor_rate: number | null;
    gap: number | null;
  }[];
};

const SOV_TREND_COLORS = [
  "var(--color-chart-positive)",
  "var(--color-engine-gemini)",
  "var(--color-engine-grok)",
  "var(--color-engine-claude)",
  "var(--color-engine-perplexity)",
  "var(--color-engine-chatgpt)",
];

export async function getShareOfVoicePageMetrics(
  supabase: SupabaseClient,
  projectId: string,
  windowDays = 30,
): Promise<ShareOfVoicePageMetrics> {
  const args = { target_project_id: projectId, window_days: windowDays };

  const [{ data: sovRows }, { data: trendRows }, { data: oppRows }] = await Promise.all([
    supabase.rpc("get_project_share_of_voice", args),
    supabase.rpc("get_project_share_of_voice_trend", args),
    supabase.rpc("get_project_opportunities", args),
  ]);

  type SovRow = { name: string; mention_rate: number | null; sample_size: number };
  const sovRowsTyped = (sovRows ?? []) as SovRow[];
  const normalized = normalizeShareOfVoice(sovRowsTyped);
  const shareOfVoice = normalized.map((n) => {
    const raw = sovRowsTyped.find((r) => r.name === n.name);
    return { name: n.name, pct: n.pct, rawRate: Number(raw?.mention_rate) || 0, sampleSize: Number(raw?.sample_size) || 0 };
  });
  const hasData = shareOfVoice.some((s) => s.sampleSize > 0);

  type TrendRow = { check_date: string; name: string; mentions: number; sample_size: number };
  const trendRowsTyped = (trendRows ?? []) as TrendRow[];
  const dates = Array.from(new Set(trendRowsTyped.map((r) => r.check_date))).sort();
  const names = Array.from(new Set(trendRowsTyped.map((r) => r.name)));

  // Each day's share of that day's brand mentions (sums to ~100%), the same definition as above.
  const trendSeries = names.map((name, i) => ({
    name,
    color: SOV_TREND_COLORS[i % SOV_TREND_COLORS.length],
    values: dates.map((date) => {
      const dayRows = trendRowsTyped.filter((r) => r.check_date === date);
      const total = dayRows.reduce((s, r) => s + (Number(r.mentions) || 0), 0) || 1;
      const mine = dayRows.find((r) => r.name === name);
      return mine ? Math.round(((Number(mine.mentions) || 0) / total) * 100) : 0;
    }),
  }));

  return {
    hasData,
    shareOfVoice,
    dates,
    trendSeries,
    opportunityPreview: (oppRows ?? []).slice(0, 3),
  };
}

// ---------------------------------------------------------------------------
// Citations page - full leaderboard + a recent-citations detail feed.
// ---------------------------------------------------------------------------

export type CitationsPageMetrics = {
  hasData: boolean;
  leaderboard: { domain: string; citations: number; pct: number }[];
  ownDomainPct: number | null;
  detail: {
    checkId: string;
    runAt: string;
    engineId: string;
    promptId: string;
    promptText: string;
    domain: string;
    url: string;
    title: string | null;
  }[];
};

export async function getCitationsPageMetrics(
  supabase: SupabaseClient,
  projectId: string,
  domain: string | null,
  windowDays = 30,
): Promise<CitationsPageMetrics> {
  const args = { target_project_id: projectId, window_days: windowDays };

  const [{ data: summaryRows }, { data: leaderboardRows }, { data: detailRows }, { data: aliasRows }, brandPaths] = await Promise.all([
    supabase.rpc("get_project_overview_summary", args),
    supabase.rpc("get_project_citation_leaderboard", { ...args, limit_n: 50 }),
    supabase.rpc("get_project_citations_detail", args),
    supabase.from("project_domain_aliases").select("domain").eq("project_id", projectId),
    loadBrandPaths(supabase, projectId),
  ]);

  const summary = summaryRows?.[0];
  const hasData = Number(summary?.results_total ?? 0) > 0;

  const leaderboardTyped = (leaderboardRows ?? []) as { domain: string; citations: number }[];
  const total = leaderboardTyped.reduce((s, c) => s + Number(c.citations), 0);
  const leaderboard = leaderboardTyped.map((c) => ({
    domain: c.domain,
    citations: Number(c.citations),
    pct: total ? Number(((Number(c.citations) / total) * 100).toFixed(1)) : 0,
  }));

  const ownDomains = ownCitationKeys(domain, (aliasRows ?? []).map((a) => a.domain as string), brandPaths);
  const ownCitations = ownDomains.size
    ? leaderboardTyped.filter((c) => ownDomains.has(c.domain)).reduce((s, c) => s + Number(c.citations), 0)
    : 0;
  const ownDomainPct = total ? Number(((ownCitations / total) * 100).toFixed(1)) : null;

  type DetailRow = {
    check_id: string;
    run_at: string;
    engine_id: string;
    prompt_id: string;
    prompt_text: string;
    domain: string;
    url: string;
    title: string | null;
  };
  const detail = ((detailRows ?? []) as DetailRow[]).map((r) => ({
    checkId: r.check_id,
    runAt: r.run_at,
    engineId: r.engine_id,
    promptId: r.prompt_id,
    promptText: r.prompt_text,
    domain: r.domain,
    url: r.url,
    title: r.title,
  }));

  return { hasData, leaderboard, ownDomainPct, detail };
}

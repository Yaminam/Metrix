import type { SupabaseClient } from "@supabase/supabase-js";
import { pct } from "./insight-filters";

export type BrandKind = "own" | "competitor" | "discovered";

/** One row of public.metrics_ranking(project, days, engine). Counts arrive as numbers or numeric strings. */
export type RankingRaw = {
  brand_id: string;
  name: string;
  domain: string | null;
  kind: BrandKind;
  total_answers: number | string;
  answers_mentioned: number | string;
  mentions: number | string;
  total_mentions: number | string;
  avg_position: number | string | null;
  positive: number | string;
  neutral: number | string;
  negative: number | string;
  prev_total_answers: number | string;
  prev_answers_mentioned: number | string;
  prev_mentions: number | string;
  prev_total_mentions: number | string;
};

export type RankingRow = {
  rank: number;
  brandId: string;
  name: string;
  domain: string | null;
  kind: BrandKind;
  visibilityPct: number;
  shareOfVoicePct: number;
  avgPosition: number | null;
  /** 0-100, or null when no sentiment was recorded. */
  sentimentScore: number | null;
  /** Visibility change in percentage points versus the previous period, null when there is no previous data. */
  trendPts: number | null;
  mentions: number;
};

const n = (v: number | string | null | undefined) => Number(v ?? 0) || 0;

/** Positive counts 100, neutral 50, negative 0, averaged over the answers with a sentiment. */
export function sentimentScore(positive: number, neutral: number, negative: number): number | null {
  const total = positive + neutral + negative;
  if (total <= 0) return null;
  return Math.round((positive * 100 + neutral * 50) / total);
}

export function sentimentWord(score: number | null): string {
  if (score === null) return "No data";
  if (score >= 66) return "Positive";
  if (score >= 40) return "Neutral";
  return "Negative";
}

export function buildRanking(rows: RankingRaw[]): RankingRow[] {
  const mapped = rows.map((r) => {
    const total = n(r.total_answers);
    const prevTotal = n(r.prev_total_answers);
    const visibilityPct = pct(n(r.answers_mentioned), total, 1);
    const trendPts = prevTotal > 0 ? Math.round((visibilityPct - pct(n(r.prev_answers_mentioned), prevTotal, 1)) * 10) / 10 : null;
    return {
      brandId: r.brand_id,
      name: r.name,
      domain: r.domain,
      kind: r.kind,
      visibilityPct,
      shareOfVoicePct: pct(n(r.mentions), n(r.total_mentions), 1),
      avgPosition: r.avg_position === null || r.avg_position === undefined ? null : Math.round(n(r.avg_position) * 10) / 10,
      sentimentScore: sentimentScore(n(r.positive), n(r.neutral), n(r.negative)),
      trendPts,
      mentions: n(r.mentions),
    };
  });
  mapped.sort((a, b) => b.visibilityPct - a.visibilityPct || b.shareOfVoicePct - a.shareOfVoicePct || a.name.localeCompare(b.name));
  return mapped.map((m, i) => ({ rank: i + 1, ...m }));
}

export async function getRanking(
  supabase: SupabaseClient,
  projectId: string,
  days: number | null,
  engine: string | null,
): Promise<{ rows: RankingRow[]; totalAnswers: number }> {
  const { data, error } = await supabase.rpc("metrics_ranking", { p_project: projectId, p_days: days, p_engine: engine });
  if (error) {
    console.error("metrics_ranking failed", error.message);
    return { rows: [], totalAnswers: 0 };
  }
  const raw = (data ?? []) as RankingRaw[];
  return { rows: buildRanking(raw), totalAnswers: raw.length ? n(raw[0].total_answers) : 0 };
}

/** Whether any successful answer exists at all in the window (used to pick the right empty state). */
export async function hasAnswers(supabase: SupabaseClient, projectId: string, days: number | null, engine: string | null): Promise<boolean> {
  const { data } = await supabase.rpc("metrics_chats_stats", { p_project: projectId, p_days: days, p_engine: engine });
  const row = (data ?? [])[0] as { total_answers: number | string } | undefined;
  return n(row?.total_answers) > 0;
}

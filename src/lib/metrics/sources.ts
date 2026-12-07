import type { SupabaseClient } from "@supabase/supabase-js";
import { pct } from "./insight-filters";

export const DOMAIN_TYPE_ORDER = ["corporate", "ugc", "editorial", "reference", "institutional", "review", "you", "other"] as const;

const TYPE_LABELS: Record<string, string> = {
  corporate: "Corporate",
  ugc: "UGC",
  editorial: "Editorial",
  reference: "Reference",
  institutional: "Institutional",
  review: "Review",
  you: "You",
  other: "Other",
};

export function domainTypeLabel(type: string | null | undefined): string {
  if (!type) return TYPE_LABELS.other;
  return TYPE_LABELS[type] ?? type.charAt(0).toUpperCase() + type.slice(1);
}

export type DomainRaw = {
  domain: string;
  domain_type: string | null;
  retrievals: number | string;
  answers_citing: number | string;
  total_answers: number | string;
  is_own: boolean;
};
export type DomainRow = {
  domain: string;
  type: string;
  retrievals: number;
  /** Percent of answers in the period that cite this domain at least once. */
  citationRatePct: number;
  /** Bar width relative to the top row, 0-100. */
  barPct: number;
  isOwn: boolean;
};
export type TypeRaw = { domain_type: string; retrievals: number | string; domains: number | string };
export type TypeShare = { type: string; label: string; retrievals: number; domains: number; sharePct: number };
export type UrlRaw = {
  url: string;
  title: string | null;
  domain: string;
  url_type: string | null;
  retrievals: number | string;
  answers_citing: number | string;
};
export type UrlRow = { url: string; title: string; domain: string; urlType: string; retrievals: number; citationRatePct: number };
export type GapRaw = { domain: string; domain_type: string | null; gap_answers: number | string; competitors: string[] | null };
export type GapRow = { domain: string; type: string; gapAnswers: number; competitors: string[] };

const n = (v: number | string | null | undefined) => Number(v ?? 0) || 0;

export function buildDomainRows(rows: DomainRaw[]): DomainRow[] {
  const max = Math.max(...rows.map((r) => n(r.retrievals)), 1);
  return rows.map((r) => ({
    domain: r.domain,
    type: r.domain_type || "other",
    retrievals: n(r.retrievals),
    citationRatePct: pct(n(r.answers_citing), n(r.total_answers), 1),
    barPct: Math.round((n(r.retrievals) / max) * 100),
    isOwn: Boolean(r.is_own),
  }));
}

/** Types in the fixed display order, then unknown types by size. Shares add up to about 100. */
export function buildTypeBreakdown(rows: TypeRaw[]): TypeShare[] {
  const total = rows.reduce((s, r) => s + n(r.retrievals), 0);
  const rank = (t: string) => {
    const i = (DOMAIN_TYPE_ORDER as readonly string[]).indexOf(t);
    return i === -1 ? DOMAIN_TYPE_ORDER.length : i;
  };
  return rows
    .map((r) => ({
      type: r.domain_type,
      label: domainTypeLabel(r.domain_type),
      retrievals: n(r.retrievals),
      domains: n(r.domains),
      sharePct: pct(n(r.retrievals), total, 1),
    }))
    .sort((a, b) => rank(a.type) - rank(b.type) || b.retrievals - a.retrievals);
}

export function buildUrlRows(rows: UrlRaw[], totalAnswers: number): UrlRow[] {
  return rows.map((r) => ({
    url: r.url,
    title: r.title || r.domain,
    domain: r.domain,
    urlType: r.url_type || "other",
    retrievals: n(r.retrievals),
    citationRatePct: pct(n(r.answers_citing), totalAnswers, 1),
  }));
}

export function buildGapRows(rows: GapRaw[]): GapRow[] {
  return rows.map((r) => ({
    domain: r.domain,
    type: r.domain_type || "other",
    gapAnswers: n(r.gap_answers),
    competitors: r.competitors ?? [],
  }));
}

/** Readable path for a URL row, without protocol or host. */
export function urlPath(url: string): string {
  try {
    const u = new URL(url);
    const p = `${u.pathname}${u.search}`;
    return p === "/" ? "/" : p;
  } catch {
    return url;
  }
}

export type SourcesData = {
  domains: DomainRow[];
  types: TypeShare[];
  urls: UrlRow[];
  gap: GapRow[];
  totalAnswers: number;
};

export async function getSources(supabase: SupabaseClient, projectId: string, days: number | null, engine: string | null): Promise<SourcesData> {
  const args = { p_project: projectId, p_days: days, p_engine: engine };
  const [dom, types, urls, gap, stats] = await Promise.all([
    supabase.rpc("metrics_sources_domains", { ...args, p_limit: 100 }),
    supabase.rpc("metrics_sources_types", args),
    supabase.rpc("metrics_sources_urls", { ...args, p_limit: 100 }),
    supabase.rpc("metrics_sources_gap", { ...args, p_limit: 50 }),
    supabase.rpc("metrics_chats_stats", args),
  ]);
  for (const r of [dom, types, urls, gap, stats]) if (r.error) console.error("sources metrics failed", r.error.message);
  const totalAnswers = n(((stats.data ?? [])[0] as { total_answers?: number | string } | undefined)?.total_answers);
  return {
    domains: buildDomainRows((dom.data ?? []) as DomainRaw[]),
    types: buildTypeBreakdown((types.data ?? []) as TypeRaw[]),
    urls: buildUrlRows((urls.data ?? []) as UrlRaw[], totalAnswers),
    gap: buildGapRows((gap.data ?? []) as GapRaw[]),
    totalAnswers,
  };
}

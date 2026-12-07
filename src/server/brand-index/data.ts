import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { compactName } from "@/lib/analysis/brands";
import { countryLabel } from "@/config/countries";
import { INDEX_ENGINES } from "./runner";
import { middleOfPack } from "@/lib/brand-index/score";
import { INDEX_AIS, type IndexAi, type IndexRow, type NicheStatus, type NicheView } from "@/lib/brand-index/model";

// Reads for the Brand Index pages (tables in 0090_brand_index.sql). Service-role client only: callers check
// staff access or the customer's membership and plan first.

/** Names seen in this many answers or more must be decided before a month can be published. */
export const FLAG_BLOCKS_PUBLISH_AT = 3;

const AI_LABEL = Object.fromEntries(INDEX_ENGINES.map((e, i) => [e, INDEX_AIS[i]])) as Record<string, IndexAi>;

export const marketLabel = (market: string) => (market === "Global" ? "Global" : countryLabel(market));
export const monthLabel = (month: string, style: "long" | "short" = "long") =>
  new Date(`${month}T00:00:00Z`).toLocaleDateString("en-GB", style === "long" ? { month: "long", year: "numeric", timeZone: "UTC" } : { month: "short", timeZone: "UTC" });

type NicheRow = { id: string; sector: string; industry: string; name: string; market: string; status: NicheStatus; question_version: number };
type ScoreRow = { brand_id: string; rank: number; score: number; change: number | null; by_engine: Record<string, number> };

function toRows(scores: ScoreRow[], names: Map<string, string>): IndexRow[] {
  return [...scores]
    .sort((a, b) => a.rank - b.rank)
    .map((s) => ({
      brand: names.get(s.brand_id) ?? "Unknown",
      score: Number(s.score),
      change: s.change === null ? null : Number(s.change),
      byAi: Object.fromEntries(INDEX_AIS.map((label) => [label, 0])) as Record<IndexAi, number>,
      _by: s.by_engine,
    }))
    .map(({ _by, ...r }) => {
      for (const [engine, v] of Object.entries(_by ?? {})) if (AI_LABEL[engine]) r.byAi[AI_LABEL[engine]] = Number(v);
      return r;
    });
}

async function brandNames(db: SupabaseClient, nicheId: string) {
  const { data } = await db.from("index_brands").select("id, name").eq("niche_id", nicheId);
  return new Map((data ?? []).map((b) => [b.id as string, b.name as string]));
}

export type NicheListItem = {
  id: string;
  name: string;
  sector: string;
  industry: string;
  market: string;
  status: NicheStatus;
  questionVersion: number;
  questions: number;
  brandsRanked: number;
  month: string | null;
  requests: number;
};

export async function listNiches(db: SupabaseClient): Promise<NicheListItem[]> {
  const [{ data: niches }, { data: questions }, { data: months }, { data: requests }] = await Promise.all([
    db.from("index_niches").select("id, sector, industry, name, market, status, question_version").order("name"),
    db.from("index_questions").select("niche_id, version").eq("approved", true),
    db.from("index_months").select("niche_id, month").order("month", { ascending: false }),
    db.from("index_niche_requests").select("niche_id"),
  ]);
  const latest = new Map<string, string>();
  for (const m of months ?? []) if (!latest.has(m.niche_id)) latest.set(m.niche_id, m.month);
  const ranked = await Promise.all(
    [...latest].map(async ([nicheId, month]) => {
      const { count } = await db.from("index_scores").select("brand_id", { count: "exact", head: true }).eq("niche_id", nicheId).eq("month", month);
      return [nicheId, count ?? 0] as const;
    }),
  );
  const rankedBy = new Map(ranked);
  return ((niches ?? []) as NicheRow[]).map((n) => ({
    id: n.id,
    name: n.name,
    sector: n.sector,
    industry: n.industry,
    market: marketLabel(n.market),
    status: n.status,
    questionVersion: n.question_version,
    questions: (questions ?? []).filter((q) => q.niche_id === n.id && q.version === n.question_version).length,
    brandsRanked: rankedBy.get(n.id) ?? 0,
    month: latest.has(n.id) ? monthLabel(latest.get(n.id)!) : null,
    requests: (requests ?? []).filter((r) => r.niche_id === n.id).length,
  }));
}

export type FlaggedName = { name: string; seen: number };

export type StaffNiche = {
  id: string;
  name: string;
  sector: string;
  industry: string;
  market: string;
  status: NicheStatus;
  questionVersion: number;
  /** Names marked "Not a brand", never flagged or ranked in this niche. */
  ignoredNames: string[];
  questions: { id: string; text: string }[];
  brands: { id: string; name: string; aliases: string[]; domain: string | null }[];
  runs: { id: string; label: string; month: string; status: string; answers: number; cost: number; startedAt: string | null }[];
  month: { key: string; label: string; status: "in_review" | "published"; answers: number; rows: IndexRow[]; flagged: FlaggedName[]; publishedBy: string | null } | null;
};

export async function loadStaffNiche(db: SupabaseClient, nicheId: string): Promise<StaffNiche | null> {
  const { data: niche } = await db.from("index_niches").select("id, sector, industry, name, market, status, question_version, ignored_names").eq("id", nicheId).maybeSingle();
  if (!niche) return null;
  const n = niche as NicheRow;
  const ignoredNames: string[] = niche.ignored_names ?? [];
  const [{ data: questions }, { data: brands }, { data: runs }, { data: month }] = await Promise.all([
    db.from("index_questions").select("id, text").eq("niche_id", nicheId).eq("version", n.question_version).order("sort"),
    db.from("index_brands").select("id, name, aliases, domain").eq("niche_id", nicheId).eq("active", true).order("name"),
    db.from("index_runs").select("id, month, run_no, status, answers, cost_usd, started_at").eq("niche_id", nicheId).order("month", { ascending: false }).order("run_no"),
    db.from("index_months").select("month, status, published_by").eq("niche_id", nicheId).order("month", { ascending: false }).limit(1).maybeSingle(),
  ]);

  let monthView: StaffNiche["month"] = null;
  if (month) {
    const monthRuns = (runs ?? []).filter((r) => r.month === month.month).map((r) => r.id);
    const [{ data: scores }, names, answerIds] = await Promise.all([
      db.from("index_scores").select("brand_id, rank, score, change, by_engine").eq("niche_id", nicheId).eq("month", month.month),
      brandNames(db, nicheId),
      successfulAnswerIds(db, monthRuns),
    ]);
    monthView = {
      key: month.month,
      label: monthLabel(month.month),
      status: month.status,
      answers: answerIds.length,
      rows: toRows((scores ?? []) as ScoreRow[], names),
      flagged: await flaggedNames(db, answerIds, ignoredNames),
      publishedBy: month.published_by,
    };
  }

  return {
    id: n.id,
    name: n.name,
    sector: n.sector,
    industry: n.industry,
    market: marketLabel(n.market),
    status: n.status,
    questionVersion: n.question_version,
    ignoredNames,
    questions: questions ?? [],
    brands: (brands ?? []).map((b) => ({ ...b, aliases: b.aliases ?? [] })),
    runs: (runs ?? []).map((r) => ({
      id: r.id,
      label: `${monthLabel(r.month, "short")} · run ${r.run_no}`,
      month: r.month,
      status: r.status,
      answers: r.answers,
      cost: Number(r.cost_usd),
      startedAt: r.started_at,
    })),
    month: monthView,
  };
}

export async function successfulAnswerIds(db: SupabaseClient, runIds: string[]): Promise<string[]> {
  if (!runIds.length) return [];
  const { data } = await db.from("index_answers").select("id").in("run_id", runIds).eq("status", "success");
  return (data ?? []).map((a) => a.id);
}

/**
 * Unmatched, undismissed names in these answers, most seen first (counted once per answer). Names on the
 * niche's ignore list are left out, which also covers answers stored before the name was ignored.
 */
export async function flaggedNames(db: SupabaseClient, answerIds: string[], ignored: readonly string[] = []): Promise<FlaggedName[]> {
  const skip = new Set(ignored.map(compactName));
  const counts = new Map<string, { name: string; answers: Set<string> }>();
  for (let i = 0; i < answerIds.length; i += 200) {
    const { data } = await db
      .from("index_mentions")
      .select("answer_id, raw_name")
      .in("answer_id", answerIds.slice(i, i + 200))
      .is("brand_id", null)
      .eq("dismissed", false);
    for (const m of data ?? []) {
      if (skip.has(compactName(m.raw_name))) continue;
      const key = m.raw_name.trim().toLowerCase();
      const entry = counts.get(key) ?? { name: m.raw_name.trim(), answers: new Set<string>() };
      entry.answers.add(m.answer_id);
      counts.set(key, entry);
    }
  }
  return [...counts.values()].map((c) => ({ name: c.name, seen: c.answers.size })).sort((a, b) => b.seen - a.seen || a.name.localeCompare(b.name));
}

/**
 * The customer view of a niche: its latest published month plus history, in the shape the Brand Index page
 * renders, and the name of the customer's own listed brand (projects.index_brand_id, set when linking; see
 * link.ts). Null when nothing is published yet.
 */
export async function loadPublishedIndex(db: SupabaseClient, nicheId: string, ownBrandId: string | null): Promise<{ niche: NicheView; myBrand: string | null } | null> {
  const [{ data: niche }, { data: months }] = await Promise.all([
    db.from("index_niches").select("id, sector, industry, name, market, status, question_version").eq("id", nicheId).maybeSingle(),
    db.from("index_months").select("month, question_version, cited_sites").eq("niche_id", nicheId).eq("status", "published").order("month", { ascending: false }).limit(12),
  ]);
  if (!niche || !months?.length) return null;
  const n = niche as NicheRow;
  const latest = months[0];
  const [{ data: scores }, { data: brands }, { data: runs }] = await Promise.all([
    db.from("index_scores").select("niche_id, month, brand_id, rank, score, change, by_engine").eq("niche_id", nicheId).in("month", months.map((m) => m.month)),
    db.from("index_brands").select("id, name, aliases").eq("niche_id", nicheId),
    db.from("index_runs").select("answers").eq("niche_id", nicheId).eq("month", latest.month).eq("question_version", latest.question_version),
  ]);
  const names = new Map((brands ?? []).map((b) => [b.id as string, b.name as string]));
  const mine = ownBrandId ? (brands ?? []).find((b) => b.id === ownBrandId) : undefined;
  const byMonth = new Map<string, ScoreRow[]>();
  for (const s of (scores ?? []) as (ScoreRow & { month: string })[]) byMonth.set(s.month, [...(byMonth.get(s.month) ?? []), s]);

  const niche_: NicheView = {
    id: n.id,
    sector: n.sector,
    industry: n.industry,
    name: n.name,
    market: marketLabel(n.market),
    status: n.status,
    questionVersion: latest.question_version,
    month: monthLabel(latest.month),
    answers: (runs ?? []).reduce((sum, r) => sum + r.answers, 0),
    previousMonth: months[1] && months[1].question_version === latest.question_version ? monthLabel(months[1].month) : null,
    rows: toRows(byMonth.get(latest.month) ?? [], names),
    history: [...months].reverse().map((m) => {
      const rows = byMonth.get(m.month) ?? [];
      const s = rows.map((x) => Number(x.score));
      const you = mine ? rows.find((x) => x.brand_id === mine.id) : undefined;
      return { month: monthLabel(m.month, "short"), leader: s.length ? Math.max(...s) : 0, middle: middleOfPack(s), you: you ? Number(you.score) : null };
    }),
    citedSites: ((latest.cited_sites ?? []) as { domain: string; share: number }[]).slice(0, 5),
    questions: [],
    brandList: [],
    flagged: [],
    runs: [],
    requestedBy: [],
  };
  return { niche: niche_, myBrand: mine?.name ?? null };
}

export type NicheOption = { id: string; label: string; status: NicheStatus };

export async function listNicheOptions(db: SupabaseClient): Promise<NicheOption[]> {
  const { data } = await db.from("index_niches").select("id, name, market, status").order("name");
  return (data ?? []).map((n) => ({ id: n.id, label: `${n.name} · ${marketLabel(n.market)}`, status: n.status }));
}

export type LinkedProject = { projectId: string; brandName: string; domain: string | null; workspace: string; plan: string; brandId: string | null };

/** Customer brands linked to a niche, with the listed brand each one is matched to. */
export async function loadNicheCustomers(db: SupabaseClient, nicheId: string): Promise<LinkedProject[]> {
  const { data: projects } = await db.from("projects").select("id, brand_name, domain, org_id, index_brand_id").eq("index_niche_id", nicheId).order("brand_name");
  if (!projects?.length) return [];
  const { data: orgs } = await db.from("orgs").select("id, name, plan").in("id", [...new Set(projects.map((p) => p.org_id))]);
  const org = new Map((orgs ?? []).map((o) => [o.id, o]));
  return projects.map((p) => ({
    projectId: p.id,
    brandName: p.brand_name,
    domain: p.domain,
    workspace: org.get(p.org_id)?.name ?? "",
    plan: org.get(p.org_id)?.plan ?? "",
    brandId: p.index_brand_id,
  }));
}

export type IndustryRequest = { id: string; projectId: string; brandName: string; workspace: string; asked: string; nicheId: string | null; createdAt: string };

/** Brands that asked for an industry the index doesn't cover (or hasn't published) yet, newest first. */
export async function loadIndustryRequests(db: SupabaseClient): Promise<IndustryRequest[]> {
  const { data: requests } = await db.from("index_niche_requests").select("id, project_id, niche_id, requested_text, created_at").order("created_at", { ascending: false }).limit(200);
  if (!requests?.length) return [];
  const { data: projects } = await db.from("projects").select("id, brand_name, org_id").in("id", [...new Set(requests.map((r) => r.project_id))]);
  const { data: orgs } = await db.from("orgs").select("id, name").in("id", [...new Set((projects ?? []).map((p) => p.org_id))]);
  const project = new Map((projects ?? []).map((p) => [p.id, p]));
  const org = new Map((orgs ?? []).map((o) => [o.id, o.name]));
  return requests.map((r) => ({
    id: r.id,
    projectId: r.project_id,
    brandName: project.get(r.project_id)?.brand_name ?? "",
    workspace: org.get(project.get(r.project_id)?.org_id ?? "") ?? "",
    asked: r.requested_text ?? "",
    nicheId: r.niche_id,
    createdAt: r.created_at,
  }));
}

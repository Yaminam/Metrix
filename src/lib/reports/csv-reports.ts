import type { SupabaseClient } from "@supabase/supabase-js";
import { getRealOverviewMetrics, getCitationsPageMetrics } from "@/lib/metrics/real-metrics";
import { selectInChunks } from "@/lib/supabase/in-chunks";
import { getRanking, sentimentWord } from "@/lib/metrics/ranking";
import { getSources, domainTypeLabel } from "@/lib/metrics/sources";

// csvEscape lives in a pure module so client components can share it; re-exported for the existing imports.
import { csvEscape } from "@/lib/csv";
export { csvEscape };

// UTF-8 byte order mark: without it Excel opens the file as Windows-1252 and garbles
// non-Latin brand and prompt text (Devanagari, accented names).
const BOM = "\uFEFF";

/** A filename that is safe on every OS and in a Content-Disposition header. Keeps letters of any script. */
export function safeFilename(brand: string, suffix: string): string {
  const base = brand
    .normalize("NFKC")
    .replace(/[\u0000-\u001f\u007f\\/:*?"<>|]/g, " ")
    .replace(/\s+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 60);
  return `${base || "brand"}-${suffix}.csv`;
}

function toCsv(headers: string[], rows: (string | number)[][]): string {
  const lines = [headers.map(csvEscape).join(",")];
  for (const row of rows) lines.push(row.map(csvEscape).join(","));
  return BOM + lines.join("\r\n") + "\r\n";
}

export type CsvResult = { filename: string; csv: string };

const MAX_PROMPT_ROWS = 300;
const MAX_CITATION_ROWS = 100;

// Per-day visibility/detection/avg-position/top-3 across every tracked
// prompt and engine - a project-wide equivalent of the per-prompt daily
// trend already computed in src/lib/metrics/prompt-detail.ts.
export async function buildBrandSummaryCsv(
  supabase: SupabaseClient,
  brandName: string,
  projectId: string,
  windowDays: number,
): Promise<CsvResult> {
  const windowStart = new Date(Date.now() - windowDays * 86_400_000).toISOString();

  const { data: prompts } = await supabase.from("prompts").select("id").eq("project_id", projectId);
  const promptIds = (prompts ?? []).map((p) => p.id);

  const { data: checks } = promptIds.length
    ? await supabase
        .from("checks")
        .select("id, run_at")
        .in("prompt_id", promptIds)
        .eq("status", "success")
        .gte("run_at", windowStart)
    : { data: [] as { id: string; run_at: string }[] };

  const checkIds = (checks ?? []).map((c) => c.id);
  // Chunked: a single .in() with hundreds of ids exceeds the URL limit.
  const results = await selectInChunks<{ check_id: string; mentioned: boolean; position: number | null; visibility_score: number | null }>(
    checkIds,
    (ids) => supabase.from("check_results").select("check_id, mentioned, position, visibility_score").in("check_id", ids),
  );

  const resultByCheck = new Map(results.map((r) => [r.check_id, r]));

  type DayAgg = { visSum: number; visCount: number; mentioned: number; total: number; posSum: number; posCount: number; top3: number };
  const byDay = new Map<string, DayAgg>();

  for (const c of checks ?? []) {
    const r = resultByCheck.get(c.id);
    if (!r) continue;
    const day = c.run_at.slice(0, 10);
    const agg = byDay.get(day) ?? { visSum: 0, visCount: 0, mentioned: 0, total: 0, posSum: 0, posCount: 0, top3: 0 };
    agg.total += 1;
    if (r.mentioned) agg.mentioned += 1;
    if (r.visibility_score !== null && r.visibility_score !== undefined) {
      agg.visSum += Number(r.visibility_score);
      agg.visCount += 1;
    }
    if (r.position !== null && r.position !== undefined) {
      agg.posSum += Number(r.position);
      agg.posCount += 1;
      if (Number(r.position) <= 3) agg.top3 += 1;
    }
    byDay.set(day, agg);
  }

  const rows = Array.from(byDay.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, agg]) => [
      day,
      agg.visCount ? Math.round((agg.visSum / agg.visCount) * 10) / 10 : "",
      agg.total ? Math.round((agg.mentioned / agg.total) * 1000) / 10 : "",
      agg.posCount ? Math.round((agg.posSum / agg.posCount) * 10) / 10 : "",
      agg.posCount ? Math.round((agg.top3 / agg.posCount) * 1000) / 10 : "",
    ]);

  return {
    filename: safeFilename(brandName, `brand-summary-${windowDays}d`),
    csv: toCsv(["date", "answer_quality_score", "visibility_pct", "avg_position", "top3_rate_pct"], rows),
  };
}

export async function buildPromptDetailsCsv(
  supabase: SupabaseClient,
  brandName: string,
  projectId: string,
  domain: string | null,
  windowDays: number,
): Promise<CsvResult> {
  const overview = await getRealOverviewMetrics(supabase, projectId, domain, windowDays);

  const rows = overview.promptMetrics.slice(0, MAX_PROMPT_ROWS).map((p) => [
    p.text,
    p.outOf > 0 ? Math.round((p.hits / p.outOf) * 1000) / 10 : "",
    p.avgPosition ?? "",
    p.sentiment ?? "",
    p.hits,
    p.outOf,
  ]);

  return {
    filename: safeFilename(brandName, `prompt-details-${windowDays}d`),
    csv: toCsv(["prompt", "visibility_pct", "avg_position", "sentiment", "mentions", "checks"], rows),
  };
}

export async function buildCitationsCsv(
  supabase: SupabaseClient,
  brandName: string,
  projectId: string,
  domain: string | null,
  windowDays: number,
): Promise<CsvResult> {
  const metrics = await getCitationsPageMetrics(supabase, projectId, domain, windowDays);

  const rows = metrics.leaderboard
    .slice(0, MAX_CITATION_ROWS)
    .map((c) => [c.domain, c.citations, c.pct]);

  return {
    filename: safeFilename(brandName, `citations-${windowDays}d`),
    csv: toCsv(["domain", "citations", "share_pct"], rows),
  };
}

// Sentiment is only extracted for the tracked brand, not per competitor (see
// src/server/engines/extract.ts) - this CSV only claims the columns we actually
// have real data for, rather than padding out a sentiment column with
// invented values.
export async function buildCompetitorsCsv(
  supabase: SupabaseClient,
  brandName: string,
  projectId: string,
  domain: string | null,
  windowDays: number,
): Promise<CsvResult> {
  const overview = await getRealOverviewMetrics(supabase, projectId, domain, windowDays);

  const rows = overview.shareOfVoice.map((s) => [
    s.name,
    s.pct,
    s.name === brandName ? pctString(overview.positivePct) + "/" + pctString(overview.neutralPct) + "/" + pctString(overview.negativePct) : "n/a",
  ]);

  return {
    filename: safeFilename(brandName, `competitors-${windowDays}d`),
    csv: toCsv(["brand", "share_of_voice_pct", "sentiment_pos_neu_neg_pct"], rows),
  };
}

function pctString(v: number | null): string {
  return v === null ? "-" : String(v);
}

// Every brand named in the answers, including the ones the assistants brought up that were never
// added as competitors. Same function and window as the Ranking page, so the numbers match it.
export async function buildRankingCsv(supabase: SupabaseClient, brandName: string, projectId: string, windowDays: number): Promise<CsvResult> {
  const { rows } = await getRanking(supabase, projectId, windowDays, null);
  const kind = { own: "you", competitor: "competitor", discovered: "discovered" } as const;
  return {
    filename: safeFilename(brandName, `ranking-${windowDays}d`),
    csv: toCsv(
      ["rank", "brand", "domain", "type", "visibility_pct", "share_of_voice_pct", "avg_position", "sentiment", "sentiment_score", "visibility_change_pts", "mentions"],
      rows.map((r) => [r.rank, r.name, r.domain ?? "", kind[r.kind], r.visibilityPct, r.shareOfVoicePct, r.avgPosition ?? "", sentimentWord(r.sentimentScore), r.sentimentScore ?? "", r.trendPts ?? "", r.mentions]),
    ),
  };
}

// The domains the assistants retrieved, from the same source data as the Sources page.
export async function buildSourcesCsv(supabase: SupabaseClient, brandName: string, projectId: string, windowDays: number): Promise<CsvResult> {
  const data = await getSources(supabase, projectId, windowDays, null);
  return {
    filename: safeFilename(brandName, `sources-${windowDays}d`),
    csv: toCsv(
      ["domain", "type", "retrievals", "answers_citing_pct", "is_your_domain"],
      data.domains.map((d) => [d.domain, domainTypeLabel(d.type), d.retrievals, d.citationRatePct, d.isOwn ? "yes" : "no"]),
    ),
  };
}

const MAX_ANSWER_ROWS = 5000;

// One row per answer in the window. Deliberately no cost or credit columns: this file is
// meant to be shared, and internal spend is not the customer's report.
export async function buildAnswersCsv(supabase: SupabaseClient, brandName: string, projectId: string, windowDays: number): Promise<CsvResult> {
  const windowStart = new Date(Date.now() - windowDays * 86_400_000).toISOString();
  const { data: prompts } = await supabase.from("prompts").select("id, text, topic_id, intent, persona").eq("project_id", projectId);
  const promptById = new Map((prompts ?? []).map((p) => [p.id as string, p]));

  type CheckRow = { id: string; prompt_id: string; engine_id: string; model: string | null; web_search: boolean | null; run_id: string | null; run_at: string };
  const checks = (
    await selectInChunks<CheckRow>(
      Array.from(promptById.keys()),
      (ids) =>
        supabase
          .from("checks")
          .select("id, prompt_id, engine_id, model, web_search, run_id, run_at")
          .in("prompt_id", ids)
          .eq("status", "success")
          .gte("run_at", windowStart)
          .order("run_at", { ascending: false })
          .limit(MAX_ANSWER_ROWS),
      50,
    )
  )
    .sort((a, b) => b.run_at.localeCompare(a.run_at))
    .slice(0, MAX_ANSWER_ROWS);

  type ResultRow = { check_id: string; mentioned: boolean; position: number | null; sentiment: string | null };
  const results = await selectInChunks<ResultRow>(
    checks.map((c) => c.id),
    (ids) => supabase.from("check_results").select("check_id, mentioned, position, sentiment").in("check_id", ids),
  );
  const resultByCheck = new Map(results.map((r) => [r.check_id, r]));
  const sources = await selectInChunks<{ check_id: string }>(
    checks.map((c) => c.id),
    (ids) => supabase.from("check_sources").select("check_id").in("check_id", ids),
  );
  const sourceCount = new Map<string, number>();
  for (const s of sources) sourceCount.set(s.check_id, (sourceCount.get(s.check_id) ?? 0) + 1);

  const rows = checks.map((c) => {
    const p = promptById.get(c.prompt_id);
    const r = resultByCheck.get(c.id);
    return [
      c.run_at.slice(0, 19).replace("T", " "),
      String(p?.text ?? ""),
      c.engine_id,
      c.model ?? "",
      c.web_search === null ? "" : c.web_search ? "yes" : "no",
      r ? (r.mentioned ? "yes" : "no") : "",
      r?.position ?? "",
      r?.sentiment ?? "",
      sourceCount.get(c.id) ?? 0,
      String(p?.intent ?? ""),
      String(p?.persona ?? ""),
      c.run_id ?? "",
    ];
  });

  return {
    filename: safeFilename(brandName, `answers-${windowDays}d`),
    csv: toCsv(["date_utc", "prompt", "engine", "model", "web_search", "brand_mentioned", "position", "sentiment", "sources", "intent", "persona", "run_id"], rows),
  };
}

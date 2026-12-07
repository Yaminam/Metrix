import type { SupabaseClient } from "@supabase/supabase-js";
import { MARKETED_ENGINES, type MarketedEngineId } from "@/config/engines";
import { runCheck as defaultRunCheck, EngineApiError, type CheckLocale } from "@/server/engines/run-check";
import { analyseAnswer as defaultAnalyse } from "@/server/analysis";
import { compactName, normaliseDomain, rootDomain } from "@/lib/analysis/brands";
import type { BrandMention } from "@/lib/analysis/types";
import { findAllMentionRanges, findFirstMentionIndex, type MentionRange } from "@/lib/text-match";
import { checkSpend as defaultCheckSpend, type SpendVerdict } from "@/lib/spend/guard";
import { middleOfPack, scoreChange, scoreMonth } from "@/lib/brand-index/score";

// The Brand Index monthly runner (see 0090_brand_index.sql for the tables and score.ts for the formula).
//
//   startRun        creates run 1 or 2 of a month for a niche, pinned to the niche's approved question set
//   processRunBatch asks up to `maxAnswers` missing question x AI pairs, analyses each answer and stores the
//                   brands it names; call again until `remaining` is 0. Safe to re-run: a pair that already has
//                   a successful answer is skipped, a failed one is retried.
//   scoreNicheMonth scores every successful answer of the month and writes it as in_review for staff
//
// Index answers use the fast models (same as every plan today) and the niche's market as the locale.

export const INDEX_ENGINES: readonly MarketedEngineId[] = MARKETED_ENGINES;

/**
 * Most one niche may cost in a month (both runs, retries included): about twice the expected $3.12, so a
 * normal month never hits it and a runaway one (failing provider, repeated triggers) stops early.
 */
export const NICHE_MONTH_CAP_USD = 6;

/** Index runs are not one of the cheap run kinds, so they also stop at 90% of the global cap. */
const SPEND_KIND = "brand_index";

export class IndexSpendError extends Error {
  /** "global": every index run must wait; "niche": only this niche has hit its monthly cap. */
  constructor(message: string, readonly scope: "global" | "niche") {
    super(message);
  }
}

/** Pure rule: may another batch start, given the global verdict and what this niche has spent this month? */
export function indexSpendBlock(global: SpendVerdict, nicheMonthUsd: number, capUsd = NICHE_MONTH_CAP_USD): string | null {
  if (!global.ok) {
    return global.reason === "paused"
      ? "AI spend is paused in the control panel"
      : global.reason === "cap"
        ? "The monthly AI spend cap is reached"
        : "AI spend is over 90% of the monthly cap; customer checks go first";
  }
  if (nicheMonthUsd >= capUsd) return `This niche has used its $${capUsd} for the month`;
  return null;
}

const DEFAULT_TIMEZONE: Record<string, string> = { IN: "Asia/Kolkata", US: "America/New_York", GB: "Europe/London" };

export function nicheLocale(market: string): CheckLocale {
  const country = market === "Global" ? "US" : market;
  return { country, language: "en", timezone: DEFAULT_TIMEZONE[country] ?? "UTC" };
}

/** First day of the month, as stored in index_runs.month / index_months.month. */
export function monthKey(d: Date | string): string {
  const date = typeof d === "string" ? new Date(`${d.length === 7 ? `${d}-01` : d}T00:00:00Z`) : d;
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

type IndexBrand = { id: string; name: string; aliases: string[]; domain: string | null };
type FoundMention = { brandId: string | null; rawName: string; position: number };

/**
 * Maps the analysis's brands onto the niche's brand list. Unknown names are kept with brand_id null so staff
 * can add them, except names staff marked "Not a brand" (`ignored`, as compactName keys), which are dropped. A listed
 * brand the analysis missed but whose full name is in the text is added as well.
 */
export function matchMentions(text: string, found: BrandMention[], brands: IndexBrand[], ignored: ReadonlySet<string> = new Set()): FoundMention[] {
  const byKey = new Map<string, IndexBrand>();
  for (const b of brands) for (const n of [b.name, ...b.aliases]) byKey.set(compactName(n), b);
  const domainCount = new Map<string, number>();
  for (const b of brands) if (b.domain) domainCount.set(rootDomain(b.domain), (domainCount.get(rootDomain(b.domain)) ?? 0) + 1);
  const byDomain = new Map(brands.filter((b) => b.domain && domainCount.get(rootDomain(b.domain)) === 1).map((b) => [rootDomain(b.domain!), b]));

  const hits: { brandId: string | null; rawName: string; order: number }[] = [];
  const seen = new Set<string>();
  found.forEach((m, i) => {
    const d = normaliseDomain(m.domain);
    const brand = byKey.get(compactName(m.name)) ?? (d ? byDomain.get(rootDomain(d)) : undefined);
    if (!brand && ignored.has(compactName(m.name))) return;
    const key = brand ? brand.id : `?${compactName(m.name)}`;
    if (seen.has(key)) return;
    seen.add(key);
    hits.push({ brandId: brand?.id ?? null, rawName: m.name, order: i });
  });
  for (const b of brands) {
    if (!seen.has(b.id) && findFirstMentionIndex(text, b.name) !== -1) {
      seen.add(b.id);
      hits.push({ brandId: b.id, rawName: b.name, order: found.length });
    }
  }

  // Position = order of first appearance in the text. Longer names claim their text first, so "Zoho" is not
  // placed at the "Zoho" inside an earlier "Zoho Bigin". A name not found literally keeps the analysis order, last.
  const claimed: MentionRange[] = [];
  const at = new Map<(typeof hits)[number], number>();
  for (const h of [...hits].sort((a, b) => b.rawName.length - a.rawName.length)) {
    const free = findAllMentionRanges(text, h.rawName).find((r) => !claimed.some((c) => r.start < c.end && c.start < r.end));
    if (free) claimed.push(free);
    at.set(h, free ? free.start : Number.MAX_SAFE_INTEGER - found.length + h.order);
  }
  return hits.sort((a, b) => at.get(a)! - at.get(b)!).map((h, i) => ({ brandId: h.brandId, rawName: h.rawName.slice(0, 120), position: i + 1 }));
}

export async function startRun(db: SupabaseClient, nicheId: string, month: string, runNo: 1 | 2) {
  const { data: niche, error } = await db.from("index_niches").select("id, question_version").eq("id", nicheId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!niche) throw new Error(`Unknown niche ${nicheId}`);
  if (niche.question_version < 1) throw new Error("This niche has no approved questions yet");

  await db
    .from("index_runs")
    .upsert({ niche_id: nicheId, month, run_no: runNo, question_version: niche.question_version }, { onConflict: "niche_id,month,run_no", ignoreDuplicates: true });
  const { data: run, error: runError } = await db.from("index_runs").select("*").eq("niche_id", nicheId).eq("month", month).eq("run_no", runNo).single();
  if (runError) throw new Error(runError.message);
  return run as { id: string; status: string; question_version: number };
}

export type RunnerDeps = { runCheck?: typeof defaultRunCheck; analyseAnswer?: typeof defaultAnalyse; checkSpend?: typeof defaultCheckSpend };

export type BatchResult = { runId: string; asked: number; failed: number; done: number; total: number; remaining: number; costUsd: number; status: string };

export async function processRunBatch(
  db: SupabaseClient,
  runId: string,
  opts: { maxAnswers?: number; concurrency?: number } = {},
  deps: RunnerDeps = {},
): Promise<BatchResult> {
  const runCheck = deps.runCheck ?? defaultRunCheck;
  const analyse = deps.analyseAnswer ?? defaultAnalyse;
  const maxAnswers = opts.maxAnswers ?? 25;
  const concurrency = opts.concurrency ?? 5;

  const { data: run, error: runError } = await db.from("index_runs").select("id, niche_id, month, question_version, status, started_at").eq("id", runId).single();
  if (runError) throw new Error(runError.message);

  // Spend guard, before every batch, so a run stops part way when a limit is hit and resumes once it clears.
  const [verdict, { data: monthRuns }] = await Promise.all([
    (deps.checkSpend ?? defaultCheckSpend)(db, SPEND_KIND),
    db.from("index_runs").select("cost_usd").eq("niche_id", run.niche_id).eq("month", run.month),
  ]);
  const block = indexSpendBlock(verdict, (monthRuns ?? []).reduce((sum, r) => sum + Number(r.cost_usd ?? 0), 0));
  if (block) throw new IndexSpendError(block, verdict.ok ? "niche" : "global");

  const [{ data: niche }, { data: questions }, { data: brands }, { data: existing }] = await Promise.all([
    db.from("index_niches").select("market, ignored_names").eq("id", run.niche_id).single(),
    db.from("index_questions").select("id, text").eq("niche_id", run.niche_id).eq("version", run.question_version).eq("approved", true).order("sort"),
    db.from("index_brands").select("id, name, aliases, domain").eq("niche_id", run.niche_id).eq("active", true),
    db.from("index_answers").select("question_id, engine_id, status").eq("run_id", runId),
  ]);
  if (!niche || !questions?.length) throw new Error("Run has no approved questions");
  const brandList = (brands ?? []) as IndexBrand[];
  const ignored = new Set<string>(((niche.ignored_names ?? []) as string[]).map(compactName));
  const locale = nicheLocale(niche.market);

  const ok = new Set((existing ?? []).filter((a) => a.status === "success").map((a) => `${a.question_id}:${a.engine_id}`));
  const pending = questions.flatMap((q) => INDEX_ENGINES.filter((e) => !ok.has(`${q.id}:${e}`)).map((engine) => ({ q, engine })));
  const batch = pending.slice(0, maxAnswers);

  if (batch.length && run.status !== "running") {
    await db.from("index_runs").update({ status: "running", started_at: run.started_at ?? new Date().toISOString() }).eq("id", runId);
  }

  let failed = 0;
  const work = async ({ q, engine }: (typeof batch)[number]) => {
    const key = { run_id: runId, question_id: q.id, engine_id: engine };
    try {
      const answer = await runCheck(engine, q.text, "cheap", locale);
      const analysis = await analyse({
        engineId: engine,
        rawText: answer.rawText,
        citations: answer.citations,
        own: { names: [], domain: null },
        trackedCompetitors: brandList.map((b) => b.name),
        related: [],
      });
      const { data: saved, error } = await db
        .from("index_answers")
        .upsert(
          {
            ...key,
            status: "success",
            answer_text: answer.rawText,
            cited_urls: answer.citations.map((c) => c.url).filter(Boolean).slice(0, 50),
            cost_usd: answer.costUsd + analysis.costUsd,
            error_message: null,
          },
          { onConflict: "run_id,question_id,engine_id" },
        )
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      await db.from("index_mentions").delete().eq("answer_id", saved.id);
      const mentions = matchMentions(answer.rawText, analysis.brands, brandList, ignored);
      if (mentions.length) {
        const { error: mErr } = await db.from("index_mentions").insert(mentions.map((m) => ({ answer_id: saved.id, brand_id: m.brandId, raw_name: m.rawName, position: m.position })));
        if (mErr) throw new Error(mErr.message);
      }
    } catch (err) {
      failed++;
      const message = err instanceof Error ? err.message : String(err);
      await db
        .from("index_answers")
        .upsert(
          { ...key, status: "error", error_message: message.slice(0, 500), cost_usd: err instanceof EngineApiError ? err.estimatedCostUsd : 0 },
          { onConflict: "run_id,question_id,engine_id" },
        );
    }
  };

  for (let i = 0; i < batch.length; i += concurrency) await Promise.all(batch.slice(i, i + concurrency).map(work));

  const { data: after } = await db.from("index_answers").select("status, cost_usd").eq("run_id", runId);
  const done = (after ?? []).filter((a) => a.status === "success").length;
  const costUsd = Math.round((after ?? []).reduce((s, a) => s + Number(a.cost_usd ?? 0), 0) * 100000) / 100000;
  const total = questions.length * INDEX_ENGINES.length;
  const status = done === total ? "done" : batch.length && failed === batch.length ? "failed" : "running";
  await db
    .from("index_runs")
    .update({ status, answers: done, cost_usd: costUsd, finished_at: status === "running" ? null : new Date().toISOString(), error_message: status === "failed" ? "Every answer in the last batch failed" : null })
    .eq("id", runId);

  return { runId, asked: batch.length, failed, done, total, remaining: total - done, costUsd, status };
}

const TOP_CITED_SITES = 8;

/** Scores the month from every successful answer of its runs and stores it for staff review. */
export async function scoreNicheMonth(db: SupabaseClient, nicheId: string, month: string) {
  const { data: existing } = await db.from("index_months").select("status").eq("niche_id", nicheId).eq("month", month).maybeSingle();
  if (existing?.status === "published") throw new Error("This month is published; it can't be re-scored");
  const { data: runs } = await db.from("index_runs").select("id, question_version").eq("niche_id", nicheId).eq("month", month);
  if (!runs?.length) throw new Error("No runs for this month");
  const questionVersion = Math.max(...runs.map((r) => r.question_version));
  const runIds = runs.filter((r) => r.question_version === questionVersion).map((r) => r.id);

  const { data: answers } = await db.from("index_answers").select("id, engine_id, cited_urls").in("run_id", runIds).eq("status", "success");
  if (!answers?.length) throw new Error("No successful answers to score");
  const mentions: { answer_id: string; brand_id: string }[] = [];
  for (let i = 0; i < answers.length; i += 200) {
    const { data } = await db
      .from("index_mentions")
      .select("answer_id, brand_id")
      .in("answer_id", answers.slice(i, i + 200).map((a) => a.id))
      .not("brand_id", "is", null)
      .eq("dismissed", false);
    mentions.push(...((data ?? []) as typeof mentions));
  }
  const byAnswer = new Map<string, string[]>();
  for (const m of mentions) byAnswer.set(m.answer_id, [...(byAnswer.get(m.answer_id) ?? []), m.brand_id]);

  const scores = scoreMonth(
    answers.map((a) => ({ ai: a.engine_id as MarketedEngineId, brandIds: byAnswer.get(a.id) ?? [] })),
    INDEX_ENGINES,
  );

  const { data: prev } = await db
    .from("index_months")
    .select("month, question_version")
    .eq("niche_id", nicheId)
    .eq("status", "published")
    .lt("month", month)
    .order("month", { ascending: false })
    .limit(1)
    .maybeSingle();
  const prevScores = new Map<string, number>();
  if (prev) {
    const { data } = await db.from("index_scores").select("brand_id, score").eq("niche_id", nicheId).eq("month", prev.month);
    for (const s of data ?? []) prevScores.set(s.brand_id, Number(s.score));
  }
  const sameQuestions = prev?.question_version === questionVersion;

  const siteCounts = new Map<string, number>();
  for (const a of answers) {
    const domains = new Set(((a.cited_urls ?? []) as string[]).map((u) => normaliseDomain(u)).filter((d): d is string => Boolean(d)).map(rootDomain));
    for (const d of domains) siteCounts.set(d, (siteCounts.get(d) ?? 0) + 1);
  }
  const citedSites = [...siteCounts]
    .sort((a, b) => b[1] - a[1])
    .slice(0, TOP_CITED_SITES)
    .map(([domain, n]) => ({ domain, share: Math.round((n / answers.length) * 100) }));

  const { error: monthError } = await db
    .from("index_months")
    .upsert({ niche_id: nicheId, month, question_version: questionVersion, status: "in_review", cited_sites: citedSites, published_at: null, published_by: null }, { onConflict: "niche_id,month" });
  if (monthError) throw new Error(monthError.message);
  await db.from("index_scores").delete().eq("niche_id", nicheId).eq("month", month);
  if (scores.length) {
    const { error } = await db.from("index_scores").insert(
      scores.map((s) => ({
        niche_id: nicheId,
        month,
        brand_id: s.brandId,
        rank: s.rank,
        score: s.score,
        change: scoreChange(s.score, prevScores.get(s.brandId), sameQuestions),
        by_engine: s.byAi,
      })),
    );
    if (error) throw new Error(error.message);
  }
  await db.from("index_niches").update({ status: "in_review", updated_at: new Date().toISOString() }).eq("id", nicheId);

  return { answers: answers.length, brandsRanked: scores.length, leader: scores[0]?.score ?? 0, middle: middleOfPack(scores.map((s) => s.score)), citedSites };
}

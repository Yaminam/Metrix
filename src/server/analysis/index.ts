import type { SupabaseClient } from "@supabase/supabase-js";
import { computeVisibilityScore, extractAnswerSignals } from "@/server/engines/extract";
import { compactName, detectOwnInText, isOwnDomain, normaliseBrands, normaliseDomain, type OwnBrand } from "@/lib/analysis/brands";
import type { Provider, StructuredCaller } from "./llm";
import { buildSourceRows, classifyUnknownDomains } from "./sources";
import type { AnalyseInput, AnswerAnalysis, BrandMention, SourceRow } from "@/lib/analysis/types";

export type { AnalyseInput, AnswerAnalysis, BrandMention, SourceRow } from "@/lib/analysis/types";

export type AnalyseDeps = {
  /** Replaces the network model call (tests). */
  caller?: StructuredCaller;
  /** Override ANALYSIS_PRIMARY. */
  primary?: Provider;
  /** Used for the domain_types cache. Without it (and without SUPABASE env) classification just skips the cache. */
  supabase?: SupabaseClient | null;
};

async function cacheClient(deps: AnalyseDeps): Promise<SupabaseClient | null> {
  if (deps.supabase !== undefined) return deps.supabase;
  if (deps.caller) return null; // injected model means a test or dry run: no implicit DB
  try {
    const { createServiceClient } = await import("@/server/supabase/service");
    return createServiceClient();
  } catch {
    return null;
  }
}

/**
 * Reads one stored answer and returns brands, sources and the existing
 * per-answer signals. One model call for signals + brands; an optional small
 * batched call for domains no rule could classify (cached in domain_types).
 * Throws only when the main extraction fails on both providers.
 */
export async function analyseAnswer(input: AnalyseInput, deps: AnalyseDeps = {}): Promise<AnswerAnalysis> {
  const own: OwnBrand = { names: input.own.names.filter((n) => n && n.trim()), domain: input.own.domain, aliasesDomains: input.own.aliasesDomains, paths: input.own.paths };

  const extraction = await extractAnswerSignals({
    rawText: input.rawText,
    brandNames: own.names,
    competitorNames: input.trackedCompetitors,
    relatedEntities: input.related,
    caller: deps.caller,
    primary: deps.primary,
  });
  let costUsd = extraction.costUsd;

  // Sources: rules first, LLM only for unknown domains. Never blocks the answer.
  let sources: SourceRow[] = [];
  try {
    const rows = buildSourceRows(input.citations, own);
    const needsLlm = rows.some((r) => !r.domainType);
    const sb = needsLlm ? await cacheClient(deps) : null;
    const classified = await classifyUnknownDomains(rows, { supabase: sb, caller: deps.caller, primary: deps.primary });
    sources = classified.rows;
    costUsd += classified.costUsd;
  } catch (e) {
    console.error("source classification failed:", e instanceof Error ? e.message : e);
  }

  const brands = normaliseBrands({
    raw: extraction.brands,
    text: input.rawText,
    citationDomains: [...new Set(sources.map((s) => s.domain))],
    own,
  });

  // Deterministic own-brand safety net (name, alias or domain in the text).
  const signals = extraction.signals;
  const detection = detectOwnInText(input.rawText, input.citations.map((c) => c.url), own);
  const ownBrand = brands.find((b) => b.isOwn) ?? null;
  let { mentioned, position } = signals;
  const { sentiment } = signals;
  if (!mentioned && detection.inText) {
    mentioned = true;
    position = ownBrand?.position ?? 1;
  }
  if (ownBrand && !ownBrand.sentiment && sentiment) ownBrand.sentiment = sentiment;
  const visibilityScore = mentioned === signals.mentioned && position === signals.position ? signals.visibilityScore : computeVisibilityScore(mentioned, position, sentiment);

  return {
    mentioned,
    position,
    sentiment,
    visibilityScore,
    entityConfusion: signals.entityConfusion,
    competitorMentions: signals.competitorMentions,
    brands,
    sources,
    costUsd,
  };
}

type BrandRow = { id: string; name: string; domain: string | null; kind: "own" | "competitor" | "discovered"; aliases: string[] | null };

const KIND_RANK = { discovered: 0, competitor: 1, own: 2 } as const;

/**
 * Writes an analysis: check_results (existing columns), brands (upsert),
 * check_brands and check_sources for the given check. Idempotent per check.
 * Each stage is isolated: a partial failure is logged and the rest still
 * saves. Throws only when nothing at all could be saved.
 */
export async function persistAnalysis(args: {
  supabase: SupabaseClient;
  checkId: string;
  projectId: string;
  analysis: AnswerAnalysis;
  citations: { url: string; title?: string }[];
}): Promise<void> {
  const { supabase, checkId, projectId, analysis, citations } = args;
  let saved = 0;
  let firstError: unknown = null;
  const fail = (stage: string, e: unknown) => {
    firstError = firstError ?? e;
    console.error(`persistAnalysis ${stage} failed for check ${checkId}:`, e instanceof Error ? e.message : e);
  };

  // 1. check_results, same meaning as before. Unique on check_id, so upsert is idempotent.
  try {
    const { error } = await supabase.from("check_results").upsert(
      {
        check_id: checkId,
        mentioned: analysis.mentioned,
        position: analysis.position,
        sentiment: analysis.sentiment,
        citations,
        competitor_mentions: analysis.competitorMentions,
        entity_confusion: analysis.entityConfusion,
        visibility_score: analysis.visibilityScore,
      },
      { onConflict: "check_id" },
    );
    if (error) throw new Error(error.message);
    saved++;
  } catch (e) {
    fail("check_results", e);
  }

  // 2. brands + check_brands
  try {
    const brandIds = await upsertBrands(supabase, projectId, analysis.brands);
    const rows = new Map<string, { check_id: string; brand_id: string; position: number | null; sentiment: string | null; mentions: number; snippet: string | null }>();
    for (const b of analysis.brands) {
      const id = brandIds.get(b.name);
      if (!id) continue;
      const prev = rows.get(id);
      if (prev) {
        prev.mentions += b.mentions;
        continue;
      }
      rows.set(id, { check_id: checkId, brand_id: id, position: b.position, sentiment: b.sentiment, mentions: Math.max(1, b.mentions), snippet: b.snippet });
    }
    const del = await supabase.from("check_brands").delete().eq("check_id", checkId);
    if (del.error) throw new Error(del.error.message);
    if (rows.size) {
      const ins = await supabase.from("check_brands").insert([...rows.values()]);
      if (ins.error) throw new Error(ins.error.message);
    }
    saved++;
  } catch (e) {
    fail("brands", e);
  }

  // 3. check_sources
  try {
    const del = await supabase.from("check_sources").delete().eq("check_id", checkId);
    if (del.error) throw new Error(del.error.message);
    if (analysis.sources.length) {
      const ins = await supabase.from("check_sources").insert(
        analysis.sources.map((s) => ({
          check_id: checkId,
          url: s.url,
          domain: s.domain,
          title: s.title,
          url_type: s.urlType,
          domain_type: s.domainType,
          position: s.position,
        })),
      );
      if (ins.error) throw new Error(ins.error.message);
    }
    saved++;
  } catch (e) {
    fail("check_sources", e);
  }

  // 4. cost
  try {
    const { error } = await supabase.from("checks").update({ analysis_cost_usd: analysis.costUsd }).eq("id", checkId);
    if (error) throw new Error(error.message);
    saved++;
  } catch (e) {
    fail("analysis_cost_usd", e);
  }

  if (saved === 0) throw firstError instanceof Error ? firstError : new Error("Could not save the analysis");
}

/** Upserts the project's brand rows for one analysis; returns analysis brand name -> brand id. */
async function upsertBrands(supabase: SupabaseClient, projectId: string, brands: BrandMention[]): Promise<Map<string, string>> {
  const [{ data: project }, { data: comps }, { data: existingRaw }] = await Promise.all([
    supabase.from("projects").select("brand_name, brand_aliases, domain, brand_paths").eq("id", projectId).maybeSingle(),
    supabase.from("competitors").select("name, website").eq("project_id", projectId),
    supabase.from("brands").select("id, name, domain, kind, aliases").eq("project_id", projectId),
  ]);
  const existing = (existingRaw ?? []) as BrandRow[];
  const own: OwnBrand = { names: [project?.brand_name as string | undefined, ...((project?.brand_aliases as string[] | null) ?? [])].filter((n): n is string => Boolean(n)), domain: (project?.domain as string | null) ?? null, paths: (project?.brand_paths as string[] | null) ?? [] };
  const competitors = ((comps ?? []) as { name: string; website: string | null }[]).map((c) => ({ name: c.name, domain: normaliseDomain(c.website) }));

  const find = (name: string, domain: string | null, kind?: BrandRow["kind"]): BrandRow | undefined =>
    (kind && existing.find((r) => r.kind === kind && (compactName(r.name) === compactName(name) || (domain && r.domain === domain)))) ||
    existing.find((r) => r.name.toLowerCase() === name.toLowerCase()) ||
    existing.find((r) => compactName(r.name) === compactName(name)) ||
    (domain ? existing.find((r) => r.domain === domain) : undefined);

  const ensure = async (name: string, domain: string | null, kind: BrandRow["kind"]): Promise<BrandRow | null> => {
    const hit = (kind === "own" ? existing.find((r) => r.kind === "own") : undefined) ?? find(name, domain, kind === "discovered" ? undefined : kind);
    if (hit) {
      const patch: Record<string, unknown> = {};
      if (KIND_RANK[kind] > KIND_RANK[hit.kind]) patch.kind = kind;
      if (!hit.domain && domain) patch.domain = domain;
      if (Object.keys(patch).length) {
        const { error } = await supabase.from("brands").update(patch).eq("id", hit.id);
        if (error) console.error("brands update failed:", error.message);
        else Object.assign(hit, patch);
      }
      return hit;
    }
    const ins = await supabase.from("brands").insert({ project_id: projectId, name, domain, kind }).select("id, name, domain, kind, aliases").single();
    if (ins.error) {
      // Lost a race on the unique (project_id, lower(name)) index: read the winner.
      const { data } = await supabase.from("brands").select("id, name, domain, kind, aliases").eq("project_id", projectId).ilike("name", name.replace(/[%_]/g, (m) => `\\${m}`)).maybeSingle();
      if (!data) {
        console.error("brands insert failed:", ins.error.message);
        return null;
      }
      const row = data as BrandRow;
      existing.push(row);
      return row;
    }
    const row = ins.data as BrandRow;
    existing.push(row);
    return row;
  };

  // Own brand row always exists, tracked competitors are kept as competitor rows.
  if (own.names[0]) await ensure(own.names[0], normaliseDomain(own.domain), "own");
  for (const c of competitors) await ensure(c.name, c.domain, "competitor");

  const ids = new Map<string, string>();
  for (const b of brands) {
    const isCompetitor = !b.isOwn && competitors.some((c) => compactName(c.name) === compactName(b.name) || (c.domain && b.domain && isOwnDomain(b.domain, { names: [], domain: c.domain })));
    const kind: BrandRow["kind"] = b.isOwn ? "own" : isCompetitor ? "competitor" : "discovered";
    const row = await ensure(b.name, b.domain, kind);
    if (row) ids.set(b.name, row.id);
  }
  return ids;
}

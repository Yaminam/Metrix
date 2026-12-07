import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/server/supabase/service";
import { isFresh, lookupWikidata, lookupWikipedia, type WikidataFact, type WikipediaFact } from "@/lib/entity/wiki";

export type EntityFacts = {
  wikipedia: { fact: WikipediaFact; fetchedAt: string } | null;
  wikidata: { fact: WikidataFact; fetchedAt: string } | null;
};

/**
 * Refreshes the Wikipedia and Wikidata facts for a brand, using the 7-day cache unless
 * `force` is set. Writes go through the service client, so the caller MUST have checked
 * that the user may access this project. Never throws: enrichment is optional.
 */
export async function refreshEntityFacts(projectId: string, brandName: string, opts: { force?: boolean } = {}): Promise<void> {
  try {
    const db = createServiceClient();
    const { data: rows } = await db.from("entity_lookups").select("source, fetched_at").eq("project_id", projectId);
    const fresh = new Set((rows ?? []).filter((r) => isFresh(r.fetched_at as string)).map((r) => r.source as string));

    const [wp, wd] = await Promise.all([
      !opts.force && fresh.has("wikipedia") ? null : lookupWikipedia(brandName),
      !opts.force && fresh.has("wikidata") ? null : lookupWikidata(brandName),
    ]);

    const now = new Date().toISOString();
    const upserts: { project_id: string; source: string; query: string; payload: unknown; fetched_at: string }[] = [];
    // A failed lookup (null) keeps whatever is already stored rather than overwriting it.
    if (wp) upserts.push({ project_id: projectId, source: "wikipedia", query: brandName, payload: wp, fetched_at: now });
    if (wd) upserts.push({ project_id: projectId, source: "wikidata", query: brandName, payload: wd, fetched_at: now });
    if (upserts.length > 0) await db.from("entity_lookups").upsert(upserts, { onConflict: "project_id,source" });
  } catch (err) {
    console.error("refreshEntityFacts failed:", err instanceof Error ? err.message : err);
  }
}

/** Reads cached facts with the caller's own (RLS-scoped) client. Makes no outside requests. */
export async function readEntityFacts(supabase: SupabaseClient, projectId: string): Promise<EntityFacts> {
  const { data } = await supabase.from("entity_lookups").select("source, payload, fetched_at").eq("project_id", projectId);
  const out: EntityFacts = { wikipedia: null, wikidata: null };
  for (const r of (data ?? []) as { source: string; payload: unknown; fetched_at: string }[]) {
    if (r.source === "wikipedia") out.wikipedia = { fact: r.payload as WikipediaFact, fetchedAt: r.fetched_at };
    if (r.source === "wikidata") out.wikidata = { fact: r.payload as WikidataFact, fetchedAt: r.fetched_at };
  }
  return out;
}

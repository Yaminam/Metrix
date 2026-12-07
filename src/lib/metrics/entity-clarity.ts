import type { SupabaseClient } from "@supabase/supabase-js";
import { selectInChunks } from "@/lib/supabase/in-chunks";

export type RelatedEntityRow = { id: string; name: string; relationship: string; notes: string | null };

export type EntityConfusionInstance = {
  entityName: string;
  relationship: string;
  engineId: string;
  runAt: string;
  promptText: string;
  evidence: string | null;
};

export type EntityClarityMetrics = {
  entities: RelatedEntityRow[];
  instances: EntityConfusionInstance[];
  checksAnalyzed: number;
};

const MAX_INSTANCES = 20;

function windowStartIso(windowDays: number) {
  return new Date(Date.now() - windowDays * 86_400_000).toISOString();
}

// Configured related entities are the brand's own setup, not derived from
// checks - always returned regardless of window. Confusion instances are
// real evidence pulled from actual check runs in the window, same "show
// your work" convention as the Opportunities evidence snippets - an empty
// list here means genuinely no conflation was found, not that nothing was
// checked (see checksAnalyzed for that).
export async function getEntityClarityMetrics(
  supabase: SupabaseClient,
  projectId: string,
  windowDays = 30,
): Promise<EntityClarityMetrics> {
  const [{ data: entityRows }, { data: promptRows }] = await Promise.all([
    supabase
      .from("brand_related_entities")
      .select("id, name, relationship, notes")
      .eq("project_id", projectId)
      .order("created_at", { ascending: true }),
    supabase.from("prompts").select("id, text").eq("project_id", projectId),
  ]);

  const entities = entityRows ?? [];
  const promptTextById = new Map((promptRows ?? []).map((p) => [p.id, p.text]));
  const promptIds = (promptRows ?? []).map((p) => p.id);

  if (entities.length === 0 || promptIds.length === 0) {
    return { entities, instances: [], checksAnalyzed: 0 };
  }

  type CheckRow = { id: string; prompt_id: string; engine_id: string; run_at: string };
  const checkRows = await selectInChunks<CheckRow>(promptIds, (ids) =>
    supabase
      .from("checks")
      .select("id, prompt_id, engine_id, run_at")
      .in("prompt_id", ids)
      .eq("status", "success")
      .gte("run_at", windowStartIso(windowDays)),
  );
  const checkById = new Map(checkRows.map((c) => [c.id, c]));
  const checkIds = checkRows.map((c) => c.id);

  type ResultRow = { check_id: string; entity_confusion: { name: string; confused: boolean; evidence: string | null }[] | null };
  const resultRows = await selectInChunks<ResultRow>(checkIds, (ids) =>
    supabase.from("check_results").select("check_id, entity_confusion").in("check_id", ids),
  );

  const relationshipByName = new Map(entities.map((e) => [e.name, e.relationship]));
  const instances: EntityConfusionInstance[] = [];
  // Only counts checks whose entity_confusion array is non-empty - i.e. ones
  // that actually ran the entity-aware extraction pass. A check that ran
  // before any related entity was configured has an empty array (see
  // combineSignals in src/server/engines/extract.ts), so it must not count
  // toward "checked" or "No conflation found" becomes a false assurance for
  // responses that were never actually analyzed for this entity.
  let checksAnalyzed = 0;

  for (const row of resultRows) {
    const check = checkById.get(row.check_id);
    if (!check) continue;
    const confusion = row.entity_confusion ?? [];
    if (confusion.length > 0) checksAnalyzed++;
    for (const c of confusion) {
      if (!c.confused) continue;
      instances.push({
        entityName: c.name,
        relationship: relationshipByName.get(c.name) ?? "other",
        engineId: check.engine_id,
        runAt: check.run_at,
        promptText: promptTextById.get(check.prompt_id) ?? "",
        evidence: c.evidence,
      });
    }
  }

  instances.sort((a, b) => (a.runAt < b.runAt ? 1 : -1));

  return { entities, instances: instances.slice(0, MAX_INSTANCES), checksAnalyzed };
}

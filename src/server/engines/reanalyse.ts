import { createServiceClient } from "@/server/supabase/service";
import { extractCheckSignals } from "./extract";

/**
 * Re-runs analysis for successful checks that have a stored answer but no
 * result row (an extraction failure at run time). Uses the stored answer, so
 * it never re-asks the AI engines and costs only the small extraction call.
 */
export async function reanalyseMissingResults(limit = 40) {
  const supabase = createServiceClient();
  const { data: checks } = await supabase
    .from("checks")
    .select("id, engine_id, prompt_id, raw_response, check_results(id)")
    .eq("status", "success")
    .not("raw_response", "is", null)
    .order("run_at", { ascending: false })
    .limit(400);

  const todo = (checks ?? []).filter((c) => !(c.check_results as unknown[] | null)?.length && (c.raw_response as { text?: string } | null)?.text).slice(0, limit);
  const ctx = new Map<string, { names: string[]; comps: string[]; related: { name: string; relationship: string }[] }>();
  let fixed = 0;
  let failed = 0;

  for (const c of todo) {
    try {
      const { data: pr } = await supabase.from("prompts").select("project_id").eq("id", c.prompt_id).single();
      const pid = pr?.project_id as string | undefined;
      if (!pid) continue;
      if (!ctx.has(pid)) {
        const [{ data: p }, { data: comps }, { data: rel }] = await Promise.all([
          supabase.from("projects").select("brand_name, brand_aliases").eq("id", pid).single(),
          supabase.from("competitors").select("name").eq("project_id", pid),
          supabase.from("brand_related_entities").select("name, relationship").eq("project_id", pid),
        ]);
        ctx.set(pid, {
          names: [p?.brand_name, ...((p?.brand_aliases as string[] | null) ?? [])].filter((n): n is string => Boolean(n)),
          comps: (comps ?? []).map((x) => x.name),
          related: (rel ?? []).map((r) => ({ name: r.name, relationship: r.relationship as string })),
        });
      }
      const k = ctx.get(pid)!;
      const raw = c.raw_response as { text: string; citations?: unknown };
      const { signals } = await extractCheckSignals(c.engine_id as never, raw.text, k.names, k.comps, k.related);
      const { error } = await supabase.from("check_results").insert({
        check_id: c.id,
        mentioned: signals.mentioned,
        position: signals.position,
        sentiment: signals.sentiment,
        citations: raw.citations ?? [],
        competitor_mentions: signals.competitorMentions,
        entity_confusion: signals.entityConfusion,
        visibility_score: signals.visibilityScore,
      });
      if (error) throw new Error(error.message);
      fixed++;
    } catch (e) {
      failed++;
      console.error(`re-analysis failed for check ${c.id}:`, e instanceof Error ? e.message : e);
    }
  }
  return { attempted: todo.length, fixed, failed };
}

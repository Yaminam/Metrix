import type { SupabaseClient } from "@supabase/supabase-js";
import { getPromptDetailMetrics } from "./prompt-detail";
import { pickWeakPrompts, type PromptEvidence } from "./improvement-plan";
import type { RealMetrics } from "./real-metrics";

/** Who the assistants named instead, and which sites they cited, for the questions the advice covers. */
export async function loadPromptEvidence(supabase: SupabaseClient, metrics: RealMetrics): Promise<Record<string, PromptEvidence>> {
  const out: Record<string, PromptEvidence> = {};
  await Promise.all(
    pickWeakPrompts(metrics).map(async (p) => {
      try {
        const d = await getPromptDetailMetrics(supabase, p.id, 30);
        out[p.id] = { competitors: d.competitors, citedDomains: d.citedDomains };
      } catch (err) {
        console.error(`could not load evidence for prompt ${p.id}:`, err instanceof Error ? err.message : err);
      }
    }),
  );
  return out;
}

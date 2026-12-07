"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/server/supabase/server";
import { createServiceClient } from "@/server/supabase/service";
import { generateFanOutQueries } from "@/server/engines/fanout";
import { EngineConfigError, EngineApiError } from "@/lib/engines/types";
import { sortByEngineOrder, type EngineId } from "@/config/engines";
import { clampPromptText } from "@/server/engines/run-check";
import { llmCallAllowed, orgLlmAllowed, requireProjectAccess } from "@/server/auth/action-guards";

const RATE_LIMIT_HOURS = 24;
/** Fan-out generations per user per hour, and per workspace per day (each one is a paid LLM call). */
const FANOUT_PER_USER_PER_HOUR = 20;
const FANOUT_PER_ORG_PER_DAY = 100;
const TRY_LATER = "We couldn't generate these searches right now. Please try again in a few minutes.";

export async function generateFanOut(
  orgId: string,
  projectId: string,
  promptId: string,
): Promise<{ ok: true; queries: string[] } | { ok: false; error: string }> {
  const supabase = await createClient();
  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) return { ok: false, error: access.error };

  const { data: project } = await supabase
    .from("projects")
    .select("id, org_id, country, language, timezone")
    .eq("id", projectId)
    .eq("org_id", orgId)
    .single();

  if (!project) {
    return { ok: false, error: "You don't have access to this brand." };
  }

  const { data: prompt } = await supabase
    .from("prompts")
    .select("id, text")
    .eq("id", promptId)
    .eq("project_id", projectId)
    .single();

  if (!prompt) {
    return { ok: false, error: "That prompt doesn't exist." };
  }

  const { data: org } = await supabase.from("orgs").select("plan").eq("id", orgId).single();
  if ((org?.plan ?? "trial") === "trial") {
    return { ok: false, error: "Query fan-out is available on paid plans. Upgrade to unlock this." };
  }

  const { data: projectEngines } = await supabase
    .from("project_engines")
    .select("engine_id")
    .eq("project_id", projectId);

  const enabled = sortByEngineOrder((projectEngines ?? []).map((pe) => ({ id: pe.engine_id })));
  const engineId = enabled[0]?.id as EngineId | undefined;
  if (!engineId) {
    return { ok: false, error: "Enable at least one engine for this brand before generating fan-out queries." };
  }

  const { data: existing } = await supabase
    .from("prompt_fanout_queries")
    .select("created_at")
    .eq("prompt_id", promptId)
    .order("created_at", { ascending: false })
    .limit(1);

  if (existing && existing.length > 0) {
    const lastGenerated = new Date(existing[0].created_at).getTime();
    const hoursSince = (Date.now() - lastGenerated) / (1000 * 60 * 60);
    if (hoursSince < RATE_LIMIT_HOURS) {
      return {
        ok: false,
        error: `This prompt's fan-out was already generated in the last ${RATE_LIMIT_HOURS}h. Try again later.`,
      };
    }
  }

  const orgGate = await orgLlmAllowed(orgId, "fanout", FANOUT_PER_ORG_PER_DAY);
  if (!orgGate.ok) return { ok: false, error: orgGate.error };
  const gate = await llmCallAllowed(access.userId, "fanout", FANOUT_PER_USER_PER_HOUR);
  if (!gate.ok) return { ok: false, error: gate.error };

  // One generation per prompt per UTC day, made atomic by a lease row (0084): the check above reads then
  // writes, so parallel clicks could all pass it. Only the request that inserts the lease calls the model.
  const service = createServiceClient();
  const day = new Date().toISOString().slice(0, 10);
  const { error: leaseErr } = await service.from("fanout_leases").insert({ prompt_id: promptId, day });
  if (leaseErr) {
    if (leaseErr.code === "23505") {
      return { ok: false, error: `This prompt's fan-out was already generated in the last ${RATE_LIMIT_HOURS}h. Try again later.` };
    }
    console.error("fan-out: lease failed:", leaseErr.message);
    return { ok: false, error: TRY_LATER };
  }

  const locale = {
    country: project.country ?? "US",
    language: project.language ?? "en",
    timezone: project.timezone ?? "UTC",
  };

  let queries: string[];
  try {
    // Capped like a check: an oversized prompt written through the API must not become an oversized call.
    queries = await generateFanOutQueries(engineId, clampPromptText(prompt.text as string), locale);
  } catch (err) {
    // Nothing was generated: give the day's slot back so the customer can retry (the rate limits above still apply).
    await service.from("fanout_leases").delete().eq("prompt_id", promptId).eq("day", day);
    if (err instanceof EngineConfigError) {
      console.error(`fan-out: ${engineId} not configured`);
      return { ok: false, error: TRY_LATER };
    }
    // Provider error bodies stay in the server log; customers get plain language.
    console.error("fan-out generation failed:", err instanceof EngineApiError ? err.message : err);
    return { ok: false, error: TRY_LATER };
  }

  await service.from("prompt_fanout_queries").delete().eq("prompt_id", promptId);
  await service.from("prompt_fanout_queries").insert(queries.map((sub_query) => ({ prompt_id: promptId, sub_query })));

  revalidatePath(`/orgs/${orgId}/projects/${projectId}/query-fan-out`);
  return { ok: true, queries };
}

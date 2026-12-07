"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/server/supabase/server";
import { createServiceClient } from "@/server/supabase/service";
import { gatherOpportunityEvidence } from "@/lib/opportunities/evidence";
import { generateOpportunityAnalysis, generateImprovementPlan, type OpportunityAnalysis, type ImprovementPlan } from "@/server/opportunities/analyze";
import { EngineConfigError, EngineApiError } from "@/lib/engines/types";
import { llmCallAllowed, orgLlmAllowed, requireProjectAccess } from "@/server/auth/action-guards";

const RATE_LIMIT_HOURS = 24;

function clampRate(n: number): number {
  const v = Number(n);
  return Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : 0;
}

type Opportunity = {
  prompt_id: string;
  prompt_text: string;
  brand_mention_rate: number;
  top_competitor_name: string | null;
  top_competitor_rate: number | null;
};

export async function analyzeOpportunity(
  orgId: string,
  projectId: string,
  promptId: string,
  competitorName: string,
  // No client-supplied rates: they come from the same RPC that produced the list.
): Promise<{ ok: true; analysis: OpportunityAnalysis } | { ok: false; error: string }> {
  const supabase = await createClient();

  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) return { ok: false, error: access.error };

  const { data: prompt } = await supabase
    .from("prompts")
    .select("id")
    .eq("id", promptId)
    .eq("project_id", projectId)
    .single();
  if (!prompt) return { ok: false, error: "That prompt doesn't exist." };

  const { data: org } = await supabase.from("orgs").select("plan").eq("id", orgId).single();
  if ((org?.plan ?? "trial") === "trial") {
    return { ok: false, error: "Detailed opportunity analysis is available on paid plans. Upgrade to unlock this." };
  }

  // The competitor and both rates must match a real gap the project has for this
  // prompt. That stops an invented competitorName from dodging the 24h cache below
  // (one new LLM call per made-up name) and from injecting text into the prompt.
  const { data: gapRows } = await supabase.rpc("get_project_opportunities", { target_project_id: projectId });
  const gap = ((gapRows ?? []) as Opportunity[]).find((r) => r.prompt_id === promptId && r.top_competitor_name === competitorName);
  if (!gap) return { ok: false, error: "That competitor isn't a visibility gap for this prompt." };
  const brandMentionRate = clampRate(gap.brand_mention_rate);
  const competitorMentionRate = clampRate(gap.top_competitor_rate ?? 0);

  const { data: existing } = await supabase
    .from("opportunity_analyses")
    .select("summary, likely_reason, recommended_action, created_at")
    .eq("prompt_id", promptId)
    .eq("competitor_name", competitorName)
    .order("created_at", { ascending: false })
    .limit(1);

  if (existing && existing.length > 0) {
    const hoursSince = (Date.now() - new Date(existing[0].created_at).getTime()) / (1000 * 60 * 60);
    if (hoursSince < RATE_LIMIT_HOURS) {
      return {
        ok: true,
        analysis: {
          summary: existing[0].summary,
          likelyReason: existing[0].likely_reason,
          recommendedAction: existing[0].recommended_action,
        },
      };
    }
  }

  // A cached analysis above is free; a new one needs an org in good standing (no billing hold) within its daily cap.
  const orgGate = await orgLlmAllowed(orgId, "opportunity", 100);
  if (!orgGate.ok) return { ok: false, error: orgGate.error };
  const gate = await llmCallAllowed(access.userId, "opportunity", 30);
  if (!gate.ok) return { ok: false, error: gate.error };

  const evidence = await gatherOpportunityEvidence(
    supabase,
    projectId,
    promptId,
    competitorName,
    brandMentionRate,
    competitorMentionRate,
  );

  if (!evidence) {
    return { ok: false, error: "Not enough recent check data on this prompt yet to ground an analysis." };
  }

  let analysis: OpportunityAnalysis;
  let costUsd: number;
  try {
    const result = await generateOpportunityAnalysis(evidence);
    analysis = result.analysis;
    costUsd = result.costUsd;
  } catch (err) {
    if (err instanceof EngineConfigError) return { ok: false, error: "We couldn't generate this analysis right now. Please try again in a few minutes." };
    if (err instanceof EngineApiError) {
      console.error("opportunity generation failed:", err.message);
      return { ok: false, error: "We couldn't generate this right now. Please try again in a few minutes." };
    }
    return { ok: false, error: "Analysis failed." };
  }

  const service = createServiceClient();
  await service.from("opportunity_analyses").insert({
    prompt_id: promptId,
    competitor_name: competitorName,
    summary: analysis.summary,
    likely_reason: analysis.likelyReason,
    recommended_action: analysis.recommendedAction,
    evidence_count: evidence.competitorSnippets.length + evidence.citedDomains.length,
    cost_usd: costUsd,
  });

  revalidatePath(`/orgs/${orgId}/projects/${projectId}/opportunities`);
  return { ok: true, analysis };
}

const MAX_PLAN_GAPS = 3;

export async function generateProjectImprovementPlan(
  orgId: string,
  projectId: string,
): Promise<{ ok: true; plan: ImprovementPlan } | { ok: false; error: string }> {
  const supabase = await createClient();

  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) return { ok: false, error: access.error };

  const { data: org } = await supabase.from("orgs").select("plan").eq("id", orgId).single();
  if ((org?.plan ?? "trial") === "trial") {
    return { ok: false, error: "The improvement plan is available on paid plans. Upgrade to unlock this." };
  }

  const { data: existing } = await supabase
    .from("improvement_plans")
    .select("summary, actions, created_at")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(1);

  if (existing && existing.length > 0) {
    const hoursSince = (Date.now() - new Date(existing[0].created_at).getTime()) / (1000 * 60 * 60);
    if (hoursSince < RATE_LIMIT_HOURS) {
      return { ok: true, plan: { summary: existing[0].summary, actions: existing[0].actions as string[] } };
    }
  }

  const { data: opportunities } = await supabase.rpc("get_project_opportunities", { target_project_id: projectId });
  const rows = ((opportunities ?? []) as Opportunity[]).slice(0, MAX_PLAN_GAPS);

  if (rows.length === 0) {
    return { ok: false, error: "No visibility gaps found yet, so there's nothing to build a plan from." };
  }

  const evidenceList = (
    await Promise.all(
      rows
        .filter((r) => r.top_competitor_name)
        .map((r) =>
          gatherOpportunityEvidence(
            supabase,
            projectId,
            r.prompt_id,
            r.top_competitor_name as string,
            r.brand_mention_rate,
            r.top_competitor_rate ?? 0,
          ),
        ),
    )
  ).filter((e): e is NonNullable<typeof e> => e !== null);

  if (evidenceList.length === 0) {
    return { ok: false, error: "Not enough recent check data yet to ground a plan." };
  }

  const orgGate = await orgLlmAllowed(orgId, "plan", 20);
  if (!orgGate.ok) return { ok: false, error: orgGate.error };
  const gate = await llmCallAllowed(access.userId, "plan", 10);
  if (!gate.ok) return { ok: false, error: gate.error };

  let plan: ImprovementPlan;
  let costUsd: number;
  try {
    const result = await generateImprovementPlan(evidenceList);
    plan = result.plan;
    costUsd = result.costUsd;
  } catch (err) {
    if (err instanceof EngineConfigError) return { ok: false, error: "We couldn't generate the plan right now. Please try again in a few minutes." };
    if (err instanceof EngineApiError) {
      console.error("opportunity generation failed:", err.message);
      return { ok: false, error: "We couldn't generate this right now. Please try again in a few minutes." };
    }
    return { ok: false, error: "Plan generation failed." };
  }

  const service = createServiceClient();
  await service.from("improvement_plans").insert({
    project_id: projectId,
    summary: plan.summary,
    actions: plan.actions,
    cost_usd: costUsd,
  });

  revalidatePath(`/orgs/${orgId}/projects/${projectId}/opportunities`);
  return { ok: true, plan };
}

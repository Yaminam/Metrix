"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/server/supabase/server";
import { createServiceClient } from "@/server/supabase/service";
import { requireProjectAccess } from "@/server/auth/action-guards";
import { userError } from "@/lib/user-error";
import { buildActionBrief, cancelPendingProof, startActionProof } from "@/server/action-items/measure";
import { MAX_ACTION_PROMPTS, defaultActionTitle, isActionStatus, isFixType, type ActionStatus, type FixType } from "@/lib/action-items/rules";

type Result = { ok: true; id?: string } | { ok: false; error: string };

const pathFor = (orgId: string, projectId: string) => `/orgs/${orgId}/projects/${projectId}/actions`;
const clean = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

async function guard(orgId: string, projectId: string) {
  const supabase = await createClient();
  const access = await requireProjectAccess(supabase, orgId, projectId);
  return { supabase, access };
}

/** Keeps only prompt ids that belong to this brand, in the order given, capped. */
async function brandPromptIds(supabase: Awaited<ReturnType<typeof createClient>>, projectId: string, ids: unknown): Promise<string[]> {
  const wanted = [...new Set((Array.isArray(ids) ? ids : []).map(String))].slice(0, MAX_ACTION_PROMPTS);
  if (wanted.length === 0) return [];
  const { data } = await supabase.from("prompts").select("id").eq("project_id", projectId).in("id", wanted);
  const ok = new Set((data ?? []).map((p) => p.id as string));
  return wanted.filter((id) => ok.has(id));
}

export async function createAction(
  orgId: string,
  projectId: string,
  input: { title: string; fixType: string; promptIds: string[]; competitor?: string | null },
): Promise<Result> {
  const { supabase, access } = await guard(orgId, projectId);
  if (!access.ok) return access;
  const title = clean(input.title, 200);
  if (!title) return { ok: false, error: "Give the action a title." };
  const fixType: FixType = isFixType(input.fixType) ? input.fixType : "other";
  const promptIds = await brandPromptIds(supabase, projectId, input.promptIds);
  if (promptIds.length === 0) return { ok: false, error: "Pick at least one prompt this action should improve." };
  const competitor = clean(input.competitor, 120) || null;

  const brief = await buildActionBrief(supabase, { project_id: projectId, prompt_ids: promptIds, competitor }).catch(() => []);
  const { data, error } = await supabase
    .from("actions")
    .insert({ org_id: orgId, project_id: projectId, title, fix_type: fixType, prompt_ids: promptIds, competitor, brief, created_by: access.userId })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: userError(error?.message ?? "", "Could not create the action.") };
  revalidatePath(pathFor(orgId, projectId));
  return { ok: true, id: data.id as string };
}

/** Turns an opportunity row into an action. The evidence is read again on the server, not taken from the client. */
export async function createActionFromOpportunity(orgId: string, projectId: string, promptId: string, competitor: string | null): Promise<Result> {
  const { supabase, access } = await guard(orgId, projectId);
  if (!access.ok) return access;
  const promptIds = await brandPromptIds(supabase, projectId, [promptId]);
  if (promptIds.length === 0) return { ok: false, error: "That prompt no longer exists." };

  const { data: existing } = await supabase
    .from("actions")
    .select("id")
    .eq("project_id", projectId)
    .in("status", ["todo", "doing"])
    .contains("prompt_ids", promptIds)
    .limit(1);
  if (existing && existing.length > 0) return { ok: true, id: existing[0].id as string };

  const [{ data: prompt }, { data: opps }] = await Promise.all([
    supabase.from("prompts").select("text").eq("id", promptId).maybeSingle(),
    supabase.rpc("get_project_opportunities", { target_project_id: projectId }),
  ]);
  const opp = ((opps ?? []) as { prompt_id: string; sample_size: number; brand_mention_rate: number; top_competitor_name: string | null; top_competitor_rate: number | null; gap: number | null }[]).find(
    (o) => o.prompt_id === promptId,
  );
  const comp = clean(competitor ?? opp?.top_competitor_name, 120) || null;
  const evidence = opp
    ? { window_days: 30, sample_size: Number(opp.sample_size), brand_rate: Number(opp.brand_mention_rate), competitor_rate: opp.top_competitor_rate === null ? null : Number(opp.top_competitor_rate), gap: opp.gap === null ? null : Number(opp.gap) }
    : {};
  const brief = await buildActionBrief(supabase, { project_id: projectId, prompt_ids: promptIds, competitor: comp }).catch(() => []);
  const fixType: FixType = brief[0]?.fixType ?? "other";

  const { data, error } = await supabase
    .from("actions")
    .insert({
      org_id: orgId,
      project_id: projectId,
      title: defaultActionTitle((prompt?.text as string) ?? "this prompt", comp).slice(0, 200),
      fix_type: fixType,
      prompt_ids: promptIds,
      competitor: comp,
      evidence,
      brief,
      created_by: access.userId,
    })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: userError(error?.message ?? "", "Could not create the action.") };
  revalidatePath(pathFor(orgId, projectId));
  return { ok: true, id: data.id as string };
}

export async function updateAction(
  orgId: string,
  projectId: string,
  actionId: string,
  patch: { title?: string; fixType?: string; ownerId?: string | null; dueDate?: string | null; notes?: string | null },
): Promise<Result> {
  const { supabase, access } = await guard(orgId, projectId);
  if (!access.ok) return access;
  const update: Record<string, unknown> = {};
  if (patch.title !== undefined) {
    const t = clean(patch.title, 200);
    if (!t) return { ok: false, error: "The title can't be empty." };
    update.title = t;
  }
  if (patch.fixType !== undefined) {
    if (!isFixType(patch.fixType)) return { ok: false, error: "Unknown fix type." };
    update.fix_type = patch.fixType;
  }
  if (patch.ownerId !== undefined) {
    if (patch.ownerId) {
      const { data: m } = await supabase.from("org_members").select("user_id").eq("org_id", orgId).eq("user_id", patch.ownerId).maybeSingle();
      if (!m) return { ok: false, error: "The owner must be a member of this workspace." };
    }
    update.owner_id = patch.ownerId || null;
  }
  if (patch.dueDate !== undefined) {
    if (patch.dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(patch.dueDate)) return { ok: false, error: "Enter a valid date." };
    update.due_date = patch.dueDate || null;
  }
  if (patch.notes !== undefined) update.notes = clean(patch.notes, 2000) || null;
  if (Object.keys(update).length === 0) return { ok: true };

  const { error } = await supabase.from("actions").update(update).eq("id", actionId).eq("project_id", projectId);
  if (error) return { ok: false, error: userError(error.message, "Could not save the action.") };
  revalidatePath(pathFor(orgId, projectId));
  return { ok: true };
}

/**
 * Moves an action through todo → doing → shipped (or dismissed). Shipping records the baseline and
 * queues the re-measures; moving away from shipped drops the re-measures that have not started.
 */
export async function setActionStatus(orgId: string, projectId: string, actionId: string, status: string): Promise<Result> {
  if (!isActionStatus(status)) return { ok: false, error: "Unknown status." };
  const { supabase, access } = await guard(orgId, projectId);
  if (!access.ok) return access;
  const { data: action } = await supabase
    .from("actions")
    .select("id, org_id, project_id, status, prompt_ids, competitor")
    .eq("id", actionId)
    .eq("project_id", projectId)
    .maybeSingle();
  if (!action) return { ok: false, error: "That action no longer exists." };
  const next = status as ActionStatus;
  if (action.status === next) return { ok: true };

  const { error } = await supabase
    .from("actions")
    .update({ status: next, shipped_at: next === "shipped" ? new Date().toISOString() : null })
    .eq("id", actionId);
  if (error) return { ok: false, error: userError(error.message, "Could not update the action.") };

  const service = createServiceClient();
  try {
    if (next === "shipped") {
      await startActionProof(service, {
        id: action.id as string,
        org_id: action.org_id as string,
        project_id: action.project_id as string,
        status: next,
        prompt_ids: (action.prompt_ids as string[]) ?? [],
        competitor: (action.competitor as string | null) ?? null,
      });
    }
    else if (action.status === "shipped") await cancelPendingProof(service, actionId);
  } catch (err) {
    console.error(`setActionStatus ${actionId}: proof bookkeeping failed:`, err instanceof Error ? err.message : err);
    return { ok: false, error: "The status was saved, but the before/after tracking could not be set up. Please try again." };
  }
  revalidatePath(pathFor(orgId, projectId));
  return { ok: true };
}

export async function refreshActionBrief(orgId: string, projectId: string, actionId: string): Promise<Result> {
  const { supabase, access } = await guard(orgId, projectId);
  if (!access.ok) return access;
  const { data: action } = await supabase.from("actions").select("project_id, prompt_ids, competitor").eq("id", actionId).eq("project_id", projectId).maybeSingle();
  if (!action) return { ok: false, error: "That action no longer exists." };
  const brief = await buildActionBrief(supabase, action as never);
  const { error } = await supabase.from("actions").update({ brief }).eq("id", actionId);
  if (error) return { ok: false, error: userError(error.message, "Could not refresh the brief.") };
  revalidatePath(pathFor(orgId, projectId));
  return { ok: true };
}

export async function deleteAction(orgId: string, projectId: string, actionId: string): Promise<Result> {
  const { supabase, access } = await guard(orgId, projectId);
  if (!access.ok) return access;
  const { data, error } = await supabase.from("actions").delete().eq("id", actionId).eq("project_id", projectId).select("id");
  if (error) return { ok: false, error: userError(error.message, "Could not delete the action.") };
  if (!data || data.length === 0) return { ok: false, error: "Only workspace owners and admins can delete actions." };
  revalidatePath(pathFor(orgId, projectId));
  return { ok: true };
}

import { createClient } from "@/server/supabase/server";
import { createRun, type CreateRunResult } from "./create";
import type { RunKind } from "@/lib/runs/plan";
import { kickWorker } from "./kick";
import { processRun } from "./process";

/** Budget for the in-process fallback slice, in milliseconds. */
const FALLBACK_BUDGET_MS = 240_000;

/** Makes sure a freshly created run starts right away: HTTP worker first, in-process slice if that cannot be reached. */
export async function startProcessing(runId: string): Promise<void> {
  if (await kickWorker(runId)) return;
  // Long-lived pm2 process: a detached promise keeps working after the action returns.
  void processRun(runId, { budgetMs: FALLBACK_BUDGET_MS }).catch((err) => console.error("in-process run slice failed:", err));
}

/** Server-side entry used by the run actions: resolves the signed-in user, creates the run and starts it. */
export async function beginRun(input: { orgId: string; projectId: string; kind: RunKind; selectedPromptIds?: string[] }): Promise<CreateRunResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, code: "not_allowed", error: "Please sign in again to start a run." };

  const { data: project } = await supabase.from("projects").select("id").eq("id", input.projectId).eq("org_id", input.orgId).maybeSingle();
  if (!project) return { ok: false, code: "not_allowed", error: "You don't have access to this brand." };

  const result = await createRun({ projectId: input.projectId, userId: user.id, kind: input.kind, selectedPromptIds: input.selectedPromptIds }, { rls: supabase });
  if (result.ok) await startProcessing(result.runId);
  return result;
}

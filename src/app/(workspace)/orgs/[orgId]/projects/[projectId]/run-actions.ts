"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/server/supabase/server";
import { previewRun, type PreviewRunResult } from "@/server/runs/create";
import { beginRun, startProcessing } from "@/server/runs/start";
import { cancelRun, getRunProgress, type RunProgress } from "@/server/runs/progress";
import { isRunKind, type RunErrorCode } from "@/lib/runs/rules";

type StartResult =
  | { ok: true; runId: string; estCredits: number; jobs: number }
  | { ok: false; code: RunErrorCode; error: string };

const BAD_KIND = { ok: false as const, code: "failed" as const, error: "That run type is not available." };

/** Starts a customer-initiated run and kicks the worker so it begins immediately. */
export async function startRun(orgId: string, projectId: string, kind: string, selectedPromptIds?: string[]): Promise<StartResult> {
  if (!isRunKind(kind)) return BAD_KIND;
  const result = await beginRun({ orgId, projectId, kind, selectedPromptIds });
  if (!result.ok) return result;
  revalidatePath(`/orgs/${orgId}/projects/${projectId}`);
  return { ok: true, runId: result.runId, estCredits: result.estCredits, jobs: result.jobs };
}

/**
 * Called when onboarding finishes: starts a Standard run for a brand that has never been run, so the
 * customer lands on their own first answers. A brand's first run asks every engine enabled for it (the plan
 * decides how many; a free trial is ChatGPT only). Every normal run rule still applies (credits, trial, spend caps).
 */
export async function startFirstRun(orgId: string, projectId: string): Promise<StartResult | { ok: false; code: "already_run"; error: string }> {
  const supabase = await createClient();
  const { data: anyRun } = await supabase.from("runs").select("id").eq("project_id", projectId).eq("org_id", orgId).limit(1).maybeSingle();
  if (anyRun) return { ok: false, code: "already_run", error: "This brand has already been run." };
  return startRun(orgId, projectId, "standard");
}

/** Cost and rule check for the run dialog. No side effects. */
export async function previewRunAction(orgId: string, projectId: string, kind: string, selectedPromptIds?: string[]): Promise<PreviewRunResult> {
  if (!isRunKind(kind)) return BAD_KIND;
  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("id").eq("id", projectId).eq("org_id", orgId).maybeSingle();
  if (!project) return { ok: false, code: "not_allowed", error: "You don't have access to this brand." };
  return previewRun({ projectId, kind, selectedPromptIds }, { rls: supabase });
}

/** Live progress for the run banner. Only members of the run's org can read it. */
export async function runProgress(orgId: string, projectId: string, runId: string): Promise<RunProgress | null> {
  const supabase = await createClient();
  const { data: visible } = await supabase.from("runs").select("id").eq("id", runId).eq("org_id", orgId).eq("project_id", projectId).maybeSingle();
  if (!visible) return null;
  const progress = await getRunProgress(runId);
  // A worker that died (server restart) leaves work waiting: the customer's own polling revives it.
  if (progress?.stalled) await startProcessing(runId);
  return progress;
}

export async function cancelRunAction(orgId: string, projectId: string, runId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const supabase = await createClient();
  const { data: run } = await supabase.from("runs").select("id, org_id, project_id").eq("id", runId).eq("org_id", orgId).eq("project_id", projectId).maybeSingle();
  if (!run) return { ok: false, error: "You don't have access to this run." };
  const result = await cancelRun(runId);
  if (result.ok) revalidatePath(`/orgs/${run.org_id}/projects/${run.project_id}`);
  return result;
}

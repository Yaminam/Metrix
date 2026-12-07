"use server";

import { createClient } from "@/server/supabase/server";
import { getCreditsSummary } from "@/server/runs";
import type { CreditsMeterData, RunKind, RunPanelState } from "@/features/runs/components/run-types";

// Read-only helpers for the run dialog, progress panel and credits meter.
// Everything goes through the caller's own session (RLS), so a member only
// ever sees their own workspace.

const KINDS: RunKind[] = ["quick", "standard", "full", "small"];

export async function getRunPanelState(orgId: string, projectId: string): Promise<RunPanelState | null> {
  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("id").eq("id", projectId).eq("org_id", orgId).maybeSingle();
  if (!project) return null;

  const [orgRes, promptsRes, activeRes, lastRes] = await Promise.all([
    supabase.from("orgs").select("plan, trial_ends_at").eq("id", orgId).maybeSingle(),
    supabase.from("prompts").select("id, text, is_priority, is_active").eq("project_id", projectId).order("created_at", { ascending: true }),
    supabase
      .from("runs")
      .select("id, kind, status")
      .eq("project_id", projectId)
      .in("status", ["queued", "running"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("runs")
      .select("finished_at, created_at")
      .eq("project_id", projectId)
      .in("status", ["done", "failed"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const plan = orgRes.data?.plan ?? "trial";
  const isTrial = plan === "trial";
  const trialEnds = orgRes.data?.trial_ends_at ? new Date(orgRes.data.trial_ends_at).getTime() : null;
  const trialExpired = isTrial && trialEnds !== null && trialEnds < Date.now();
  const trialDaysLeft = isTrial && trialEnds !== null ? Math.max(0, Math.ceil((trialEnds - Date.now()) / 86_400_000)) : null;

  const { data: limits } = await supabase.from("plan_limits").select("priority_prompts").eq("plan", plan).maybeSingle();

  let lastRunAt: string | null = lastRes.data?.finished_at ?? lastRes.data?.created_at ?? null;
  if (!lastRunAt) {
    // Older answers from before runs existed still count as "the last run".
    const ids = (promptsRes.data ?? []).map((p) => p.id);
    if (ids.length > 0) {
      const { data: last } = await supabase.from("checks").select("run_at").in("prompt_id", ids).order("run_at", { ascending: false }).limit(1).maybeSingle();
      lastRunAt = last?.run_at ?? null;
    }
  }

  const prompts = (promptsRes.data ?? []).map((p) => ({ id: p.id, text: p.text, isPriority: Boolean(p.is_priority), isActive: p.is_active !== false }));
  const active = activeRes.data;

  return {
    activeRun: active ? { id: active.id, kind: (KINDS as string[]).includes(active.kind) ? (active.kind as RunKind) : "standard", status: active.status } : null,
    lastRunAt,
    plan,
    isTrial,
    trialExpired,
    trialDaysLeft,
    priorityCount: prompts.filter((p) => p.isPriority).length,
    priorityLimit: limits?.priority_prompts ?? 0,
    prompts,
  };
}

export async function getCreditsMeter(orgId: string): Promise<CreditsMeterData | null> {
  const supabase = await createClient();
  const { data: org } = await supabase.from("orgs").select("id, plan, trial_ends_at").eq("id", orgId).maybeSingle();
  if (!org) return null;
  try {
    const s = await getCreditsSummary(orgId);
    const isTrial = org.plan === "trial";
    const trialEnds = isTrial && org.trial_ends_at ? new Date(org.trial_ends_at).getTime() : null;
    return {
      balance: s.balance,
      allowance: s.monthlyGrant,
      used: Math.max(0, s.monthlyGrant - (s.allowanceRemaining ?? s.balance)),
      isTrial,
      trialDaysLeft: trialEnds !== null ? Math.max(0, Math.ceil((trialEnds - Date.now()) / 86_400_000)) : null,
      resetsAt: isTrial ? null : s.nextReset,
      addonRemaining: s.addonRemaining,
      addonExpiresAt: s.nextAddonExpiry,
      termActive: s.termActive,
    };
  } catch (e) {
    console.error("credits meter failed:", e);
    return null;
  }
}

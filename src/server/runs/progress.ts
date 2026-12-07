import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/server/supabase/service";
import { dailyCreditLimit, creditsCountedToday, startOfUtcDay } from "@/lib/runs/rules";
import { finalizeRun, readTotals } from "./process";
import { billingAccountOrgIds } from "@/lib/runs/pool";

/** How long an active run may show no progress (and nothing in flight) before it counts as stalled. */
export const STALL_SECONDS = 45;

export type RunEngineProgress = { engineId: string; total: number; done: number; failed: number };

/** Job counts per engine for one run. Paged, because a big run has more jobs than one API page returns. */
async function readEngineProgress(db: SupabaseClient, runId: string): Promise<RunEngineProgress[]> {
  const byEngine = new Map<string, RunEngineProgress>();
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db.from("check_jobs").select("engine_id, status").eq("run_id", runId).order("id", { ascending: true }).range(from, from + PAGE - 1);
    if (error || !data) break;
    for (const j of data) {
      const id = j.engine_id as string;
      const row = byEngine.get(id) ?? { engineId: id, total: 0, done: 0, failed: 0 };
      row.total++;
      if (j.status === "done") row.done++;
      else if (j.status === "failed") row.failed++;
      byEngine.set(id, row);
    }
    if (data.length < PAGE) break;
  }
  return [...byEngine.values()];
}

export type RunProgress = {
  runId: string;
  projectId: string;
  orgId: string;
  kind: string;
  status: "queued" | "running" | "done" | "failed" | "cancelled";
  totalJobs: number;
  doneJobs: number;
  failedJobs: number;
  pendingJobs: number;
  runningJobs: number;
  percent: number;
  creditsReserved: number;
  creditsUsed: number;
  costUsd: number;
  error: string | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  /** Per-engine job counts, so the customer can see which assistants this run is asking. */
  engines: RunEngineProgress[];
  /** Active, work waiting, nothing in flight and no recent progress: the caller should kick the worker. */
  stalled: boolean;
};

export async function getRunProgress(runId: string, deps: { db?: SupabaseClient; now?: () => number } = {}): Promise<RunProgress | null> {
  const db = deps.db ?? createServiceClient();
  const now = (deps.now ?? Date.now)();
  const { data: run } = await db
    .from("runs")
    .select("id, project_id, org_id, kind, status, total_jobs, credits_reserved, credits_used, cost_usd, error, created_at, started_at, finished_at")
    .eq("id", runId)
    .maybeSingle();
  if (!run) return null;
  const t = await readTotals(db, runId);
  const active = run.status === "queued" || run.status === "running";

  let stalled = false;
  if (active && t.pending > 0 && t.running === 0) {
    const { data: last } = await db.from("check_jobs").select("finished_at").eq("run_id", runId).not("finished_at", "is", null).order("finished_at", { ascending: false }).limit(1);
    const lastAt = (last?.[0]?.finished_at as string | undefined) ?? (run.started_at as string | null) ?? (run.created_at as string);
    stalled = (now - new Date(lastAt).getTime()) / 1000 > STALL_SECONDS;
  }

  const total = Number(run.total_jobs) || t.pending + t.running + t.done + t.failed;
  const finished = t.done + t.failed;
  return {
    runId: run.id as string,
    projectId: run.project_id as string,
    orgId: run.org_id as string,
    kind: run.kind as string,
    status: run.status as RunProgress["status"],
    totalJobs: total,
    doneJobs: t.done,
    failedJobs: t.failed,
    pendingJobs: t.pending,
    runningJobs: t.running,
    percent: total > 0 ? Math.min(100, Math.round((finished / total) * 100)) : 0,
    creditsReserved: Number(run.credits_reserved) || 0,
    creditsUsed: active ? t.credits : Number(run.credits_used) || 0,
    costUsd: active ? t.cost_usd : Number(run.cost_usd) || 0,
    error: (run.error as string | null) ?? null,
    createdAt: run.created_at as string,
    startedAt: (run.started_at as string | null) ?? null,
    finishedAt: (run.finished_at as string | null) ?? null,
    engines: await readEngineProgress(db, runId),
    stalled,
  };
}

/**
 * Cancels an active run: waiting jobs are dropped, answers already received stay and are
 * charged, the unused hold is released. Callers authorise the user first.
 */
export async function cancelRun(runId: string, deps: { db?: SupabaseClient } = {}): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = deps.db ?? createServiceClient();
  const { data: cancelled } = await db
    .from("runs")
    .update({ status: "cancelled", finished_at: new Date().toISOString(), error: "Cancelled." })
    .eq("id", runId)
    .in("status", ["queued", "running"])
    .select("id");
  if (!cancelled || cancelled.length === 0) return { ok: false, error: "This run has already finished." };
  await db.from("check_jobs").update({ status: "failed", error: "Cancelled.", finished_at: new Date().toISOString() }).eq("run_id", runId).eq("status", "pending");
  // Settles right away when nothing is in flight; otherwise the worker holding the last job settles.
  await finalizeRun(db, runId, { error: "Cancelled." });
  return { ok: true };
}

export type CreditsSummary = {
  plan: string;
  balance: number;
  monthlyGrant: number;
  usedToday: number;
  dailyLimit: number;
  dailyRemaining: number;
  /** Billing-cycle detail (null until the database has the cycle functions). */
  cycleStart: string | null;
  /** When the monthly allowance next renews (the next cycle, or the renewal date in a term's last cycle). */
  nextReset: string | null;
  allowanceRemaining: number | null;
  addonRemaining: number;
  nextAddonExpiry: string | null;
  termActive: boolean | null;
};

/**
 * The credit pool a workspace (or a billing account, by its id) spends from. Every workspace on a billing
 * account shares one pool (0076), and the database credit functions accept either id.
 */
export async function getCreditsSummary(orgId: string, deps: { db?: SupabaseClient } = {}): Promise<CreditsSummary> {
  const db = deps.db ?? createServiceClient();
  const [{ data: org }, { data: balance }] = await Promise.all([
    db.from("orgs").select("plan, billing_account_id").eq("id", orgId).maybeSingle(),
    db.rpc("credits_ensure_grant", { p_org: orgId }),
  ]);
  let plan = org?.plan as string | undefined;
  let accountId = (org?.billing_account_id as string | null | undefined) ?? null;
  if (!org) {
    // Called with a billing account id (an account with no workspace open, or none at all).
    const { data: account } = await db.from("billing_accounts").select("id, plan").eq("id", orgId).maybeSingle();
    plan = account?.plan as string | undefined;
    accountId = (account?.id as string | undefined) ?? null;
  }
  plan = plan ?? "trial";
  const poolOrgs = await billingAccountOrgIds(db, org ? orgId : null, accountId);
  const { data: todayRuns } = poolOrgs.length
    ? await db.from("runs").select("status, credits_reserved, credits_used").in("org_id", poolOrgs).gte("created_at", startOfUtcDay())
    : { data: [] };
  const { data: limits } = await db.from("plan_limits").select("credits_per_month").eq("plan", plan).maybeSingle();
  const monthlyGrant = Number(limits?.credits_per_month) || 0;
  const usedToday = creditsCountedToday((todayRuns ?? []) as never);
  const dailyLimit = dailyCreditLimit(monthlyGrant);
  // The breakdown is best effort: an older database without the cycle functions still gets a balance.
  let breakdown: { allowance_remaining?: string | number; addon_remaining?: string | number; next_addon_expiry?: string | null; cycle_start?: string | null; next_reset?: string | null; term_active?: boolean } | null = null;
  try {
    const { data: bd, error: bdErr } = await db.rpc("credits_breakdown", { p_org: orgId });
    if (!bdErr && Array.isArray(bd) && bd[0]) breakdown = bd[0];
  } catch {
    breakdown = null;
  }
  return {
    plan,
    balance: Number(balance) || 0,
    monthlyGrant,
    usedToday,
    dailyLimit,
    dailyRemaining: Math.max(0, Math.round((dailyLimit - usedToday) * 100) / 100),
    cycleStart: breakdown?.cycle_start ?? null,
    nextReset: breakdown?.next_reset ?? null,
    allowanceRemaining: breakdown && breakdown.allowance_remaining !== undefined ? Number(breakdown.allowance_remaining) : null,
    addonRemaining: breakdown && breakdown.addon_remaining !== undefined ? Number(breakdown.addon_remaining) || 0 : 0,
    nextAddonExpiry: breakdown?.next_addon_expiry ?? null,
    termActive: breakdown ? Boolean(breakdown.term_active) : null,
  };
}

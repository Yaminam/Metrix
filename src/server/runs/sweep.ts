import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/server/supabase/service";
import { finalizeRun, readTotals } from "./process";
import { getRunProgress } from "./progress";

export const STALE_JOB_MINUTES = 10;

export type SweepResult = { requeued: number; finalized: number; resume: string[] };

/**
 * Lazy housekeeping, called by the worker route (never on a timer):
 * 1. jobs stuck running for 10+ minutes go back to pending (failed after 3 attempts),
 * 2. active runs with nothing left to do are settled,
 * 3. active runs with waiting jobs but no worker on them are returned in `resume`.
 */
export async function sweepStaleRuns(deps: { db?: SupabaseClient } = {}): Promise<SweepResult> {
  const db = deps.db ?? createServiceClient();
  const { data: requeued, error } = await db.rpc("requeue_stale_check_jobs", { p_minutes: STALE_JOB_MINUTES });
  if (error) console.error("requeue_stale_check_jobs failed:", error.message);

  const { data: active } = await db.from("runs").select("id").in("status", ["queued", "running"]).order("created_at", { ascending: true }).limit(25);
  let finalized = 0;
  const resume: string[] = [];
  for (const r of active ?? []) {
    const id = r.id as string;
    const t = await readTotals(db, id);
    if (t.pending === 0 && t.running === 0) {
      if (await finalizeRun(db, id)) finalized++;
      continue;
    }
    if (t.pending > 0 && t.running === 0) {
      const p = await getRunProgress(id, { db });
      if (p?.stalled) resume.push(id);
    }
  }
  return { requeued: Number(requeued) || 0, finalized, resume };
}

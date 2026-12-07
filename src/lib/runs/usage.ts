import type { SupabaseClient } from "@supabase/supabase-js";

function currentMonthPeriod() {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0));
  return { periodStart: start.toISOString().slice(0, 10), periodEnd: end.toISOString().slice(0, 10) };
}

/** Keeps usage_counters.checks_used meaningful: one unit per answer we asked an engine for. */
export async function bumpUsage(db: SupabaseClient, orgId: string, byChecks: number) {
  if (byChecks <= 0) return;
  const { periodStart, periodEnd } = currentMonthPeriod();
  const { data: existing } = await db.from("usage_counters").select("checks_used").eq("org_id", orgId).eq("period_start", periodStart).maybeSingle();
  if (existing) {
    await db.from("usage_counters").update({ checks_used: Number(existing.checks_used) + byChecks }).eq("org_id", orgId).eq("period_start", periodStart);
  } else {
    await db.from("usage_counters").insert({ org_id: orgId, period_start: periodStart, period_end: periodEnd, checks_used: byChecks });
  }
}

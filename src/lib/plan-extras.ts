import type { SupabaseClient } from "@supabase/supabase-js";

/** Limits added to plan_limits by migration 0088 (pricing v2). */
export type PlanExtras = {
  /** Workspaces per account: the personal one plus its Competitor Strength. Null = unlimited. */
  max_orgs: number | null;
  /** Seats per workspace. Null = unlimited. */
  max_members: number | null;
  /** Brands per workspace. Null = no per-workspace cap. */
  max_projects_per_org: number | null;
};

/** The approved values, used until 0088 is applied (the columns don't exist yet) and for unknown plans. */
export const PLAN_EXTRAS_DEFAULTS: Record<string, PlanExtras> = {
  trial: { max_orgs: 1, max_members: 1, max_projects_per_org: 1 },
  starter: { max_orgs: 1, max_members: 1, max_projects_per_org: 1 },
  pro: { max_orgs: 3, max_members: 3, max_projects_per_org: 1 },
  advanced: { max_orgs: 5, max_members: 5, max_projects_per_org: 1 },
  agency: { max_orgs: null, max_members: null, max_projects_per_org: null },
};

export function planExtrasDefault(plan: string): PlanExtras {
  return PLAN_EXTRAS_DEFAULTS[plan] ?? PLAN_EXTRAS_DEFAULTS.trial;
}

/**
 * The 0088 limits for every plan, read on their own so the older columns' queries never fail with them.
 * Falls back to the approved values when the columns are missing (a database without 0088).
 */
export async function readPlanExtras(db: SupabaseClient): Promise<Map<string, PlanExtras>> {
  const out = new Map(Object.entries(PLAN_EXTRAS_DEFAULTS));
  const { data, error } = await db.from("plan_limits").select("plan, max_orgs, max_members, max_projects_per_org");
  if (error || !Array.isArray(data)) return out;
  for (const r of data as (PlanExtras & { plan: string })[]) {
    out.set(r.plan, { max_orgs: r.max_orgs ?? null, max_members: r.max_members ?? null, max_projects_per_org: r.max_projects_per_org ?? null });
  }
  return out;
}

export async function readPlanExtrasFor(db: SupabaseClient, plan: string): Promise<PlanExtras> {
  return (await readPlanExtras(db)).get(plan) ?? planExtrasDefault(plan);
}

import { visibleEngineLimit } from "@/config/engines";
import type { PlanRow } from "@/features/marketing/components/pricing";
import { createClient } from "@/server/supabase/server";
import { readPlanExtras } from "@/lib/billing/plan-extras";

// Prices and limits come from the same table the app enforces, so a page can
// never drift from what a customer actually gets.
export const FALLBACK_PLANS: PlanRow[] = [
  { plan: "starter", max_projects: 1, max_prompts: 50, max_engines_per_project: 5, monthly_price_usd: 49, credits_per_month: 490, priority_prompts: 10, max_orgs: 1, max_members: 1 },
  { plan: "pro", max_projects: 3, max_prompts: 150, max_engines_per_project: 5, monthly_price_usd: 129, credits_per_month: 1290, priority_prompts: 25, max_orgs: 3, max_members: 3 },
  { plan: "advanced", max_projects: 5, max_prompts: 350, max_engines_per_project: 5, monthly_price_usd: 299, credits_per_month: 2990, priority_prompts: 60, max_orgs: 5, max_members: 5 },
];

export async function getPlanRows(): Promise<PlanRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("plan_limits")
    .select("plan, max_projects, max_prompts, max_engines_per_project, monthly_price_usd, credits_per_month, priority_prompts")
    // Only plans sold online: the trial has its own card and Agency is priced per deal.
    .not("plan", "in", "(trial,agency)")
    .order("monthly_price_usd", { ascending: true });
  if (!data?.length) return FALLBACK_PLANS;
  const extras = await readPlanExtras(supabase);
  return (data as PlanRow[]).map((p) => ({
    ...p,
    max_orgs: extras.get(p.plan)?.max_orgs,
    max_members: extras.get(p.plan)?.max_members,
    max_engines_per_project: visibleEngineLimit(p.max_engines_per_project),
  }));
}

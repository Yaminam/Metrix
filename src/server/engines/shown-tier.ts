import "server-only";
import { effectiveTier, tierForPlan, type ModelTier } from "@/lib/engines/model-tiers";
import { onlineCheckoutEnabled } from "@/server/billing/online";

/**
 * The model tier shown in the app (Engines page, overview, onboarding, engine test).
 *
 * While nobody can pay online (ONLINE_CHECKOUT is off) the app shows each plan's advertised models,
 * even though every plan runs the fast models for now (see effectiveTier). The moment online checkout
 * is switched on, it shows what really runs, so a paying customer never sees a model they don't get.
 */
export function shownTier(plan: string): ModelTier {
  return onlineCheckoutEnabled() ? effectiveTier(plan) : tierForPlan(plan);
}

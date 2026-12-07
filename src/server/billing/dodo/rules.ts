import { computeSubscriptionState, type OrgSubscriptionRow } from "@/server/billing/subscription";
import { planRank, type BillingCycle } from "./products";

export type LiveSub = { plan: string | null; cycle: string | null; status: string; scheduled_plan: string | null } | null;

/**
 * Starting a new Dodo subscription. `intent` is what it means to the customer:
 *  - new: no plan running;
 *  - renew: same plan as the term already running (auto-renew), first charge when that term ends;
 *  - upgrade: a higher plan, charged now, replacing the term already running (`replacesTerm`);
 *  - downgrade: a lower plan, first charge when the running term ends.
 */
export type SubscribeAction = { kind: "subscribe"; intent: "new" | "renew" | "upgrade" | "downgrade"; trialDays?: number; startsOn?: string; replacesTerm?: boolean };

/** What a plan card offers the account owner. */
export type PlanAction =
  | SubscribeAction
  | { kind: "upgrade" }
  | { kind: "downgrade" }
  | { kind: "current" }
  | { kind: "scheduled" }
  | { kind: "contact"; reason: string };

const DAY = 86_400_000;

/**
 * Who may do what with a plan:
 *  - no running term (trial, lapsed): subscribe to anything;
 *  - a Dodo subscription: switch plan in place (upgrade now, downgrade at the next billing date), same billing period;
 *  - a term paid another way (staff, or legacy Razorpay): auto-renew the same plan from the day it ends,
 *    upgrade now (the new subscription replaces the term), or move down when the term ends.
 */
export function planAction(account: OrgSubscriptionRow, live: LiveSub, plan: string, cycle: BillingCycle, today = new Date()): PlanAction {
  if (live && live.plan) {
    if (live.cycle !== cycle) return { kind: "contact", reason: "To switch between monthly and annual billing, contact us." };
    if (live.scheduled_plan === plan) return { kind: "scheduled" };
    if (live.plan === plan) return { kind: "current" };
    if (live.status !== "active") return { kind: "contact", reason: "Your subscription needs attention first. Update your payment method, then try again." };
    if (planRank(plan) <= planRank(live.plan)) return { kind: "downgrade" };
    // A subscription waiting to start after a term paid another way has no Dodo term to switch yet:
    // upgrading starts a new subscription that replaces that term (the waiting one is then cancelled).
    return account.subscription_source === "dodo" ? { kind: "upgrade" } : { kind: "subscribe", intent: "upgrade", replacesTerm: true };
  }

  const state = computeSubscriptionState(account, today.toISOString().slice(0, 10));
  if (state.status === "expired" || (state.status === "none" && account.plan === "trial")) return { kind: "subscribe", intent: "new" };

  // A plan running without a Dodo subscription: dated (staff-recorded, legacy Razorpay) or a staff comp without dates.
  const current = state.paidPlan ?? account.plan;
  const days = state.paidThrough ? Math.ceil((Date.parse(`${state.paidThrough}T00:00:00Z`) - today.getTime()) / DAY) : 0;
  const deferred = days > 0 && state.paidThrough ? { trialDays: days, startsOn: state.paidThrough } : {};

  if (planRank(plan) > planRank(current)) return { kind: "subscribe", intent: "upgrade", replacesTerm: true };
  // Same plan (either billing period): auto-renew from the end of the running term.
  if (plan === current) return { kind: "subscribe", intent: "renew", ...deferred };
  return { kind: "subscribe", intent: "downgrade", ...deferred };
}

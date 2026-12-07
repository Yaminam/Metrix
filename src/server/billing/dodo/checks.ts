import { ADDONS, PLAN_DEFS, type PaidPlanId } from "@/lib/billing/commercials";
import { addonForProduct, planForProduct, planProductId, type BillingCycle } from "./products";

// What a payment must look like before it buys anything. Pure: the inputs are what Dodo's API returned.
// A payment that fails a check is never applied; it is recorded for staff review instead.

/** Prices are set in USD; a payment in any other currency can't be compared, so it goes to review. */
export const DODO_CURRENCIES = ["USD"] as const;

export type PaymentFigures = {
  total_amount: number;
  tax?: number | null;
  currency: string;
  product_cart?: { product_id: string; quantity: number }[] | null;
};
type PlanRef = { plan: PaidPlanId; cycle: BillingCycle };

/** The list price of a plan for one billing period, in cents. */
export function expectedPlanMinor(plan: PaidPlanId, cycle: BillingCycle): number {
  const def = PLAN_DEFS[plan];
  return Math.round((cycle === "annual" ? def.usdAnnual : def.usdMonthly) * 100);
}

/** The list price of an add-on, in cents (null if it isn't one of ours). */
export function expectedAddonMinor(addonId: string): number | null {
  const addon = ADDONS.find((a) => a.id === addonId);
  return addon ? Math.round(addon.usd * 100) : null;
}

export function preTaxMinor(p: PaymentFigures): number {
  return p.total_amount - (p.tax ?? 0);
}

function currencyOk(p: PaymentFigures): boolean {
  return (DODO_CURRENCIES as readonly string[]).includes((p.currency ?? "").toUpperCase());
}

export type PlanVerdict =
  /** `difference`: below the full price, so only valid as the prorated charge of an upgrade on a running term. */
  | { ok: true; plan: PaidPlanId; cycle: BillingCycle; difference: boolean }
  | { ok: false; reason: "unknown_product" }
  | { ok: false; reason: "review"; why: string };

/**
 * A subscription payment. The plan is the one the payment itself was for (its product cart); only when
 * Dodo sends no cart does it fall back to the subscription's current product. A payment of the full
 * price buys a term; anything less is the prorated difference of an upgrade, valid only for the plan the
 * subscription is on now.
 */
export function checkPlanPayment(p: PaymentFigures, subPlan: PlanRef | null): PlanVerdict {
  const cart = p.product_cart ?? [];
  let paid: PlanRef | null = null;
  for (const item of cart) {
    const plan = planForProduct(item.product_id);
    if (!plan) return { ok: false, reason: "review", why: `product ${item.product_id} is not one of our plans` };
    if (paid && (paid.plan !== plan.plan || paid.cycle !== plan.cycle)) return { ok: false, reason: "review", why: "more than one plan in the payment" };
    paid = plan;
  }
  const fromCart = paid !== null;
  paid ??= subPlan;
  if (!paid) return { ok: false, reason: "unknown_product" };
  if (!currencyOk(p)) return { ok: false, reason: "review", why: `paid in ${p.currency}` };

  const preTax = preTaxMinor(p);
  const price = expectedPlanMinor(paid.plan, paid.cycle);
  if (preTax >= price) return { ok: true, ...paid, difference: false };
  if (fromCart && subPlan && (subPlan.plan !== paid.plan || subPlan.cycle !== paid.cycle)) {
    return { ok: false, reason: "review", why: `${preTax} below the ${paid.plan} ${paid.cycle} price ${price}, for a plan the subscription is not on` };
  }
  if (!subPlan) return { ok: false, reason: "review", why: `${preTax} below the ${paid.plan} ${paid.cycle} price ${price}` };
  return { ok: true, ...paid, difference: true };
}

export type UpgradeRevert = { action: "revert"; productId: string } | { action: "none"; why: string } | { action: "review"; why: string };

/**
 * An upgrade whose charge was refunded (or lost to a chargeback) has been undone on our side: what to do
 * with the Dodo subscription, which Dodo moved to the higher product. `sub` is Dodo's current view of it,
 * `upgraded` the plan the charge paid for and `restored` the plan it was upgraded from.
 * Only a subscription still on the upgraded product is moved back; anything else needs a person.
 */
export function upgradeRevert(sub: { productId: string; charging: boolean }, upgraded: PlanRef | null, restored: PlanRef | null): UpgradeRevert {
  if (!sub.charging) return { action: "none", why: "the subscription no longer charges" };
  if (!restored) return { action: "review", why: "the plan it was upgraded from is unknown" };
  const target = planProductId(restored.plan, restored.cycle);
  if (!target) return { action: "review", why: `no Dodo product is configured for ${restored.plan} ${restored.cycle}` };
  if (sub.productId === target) return { action: "none", why: "already on the plan it was upgraded from" };
  const current = planForProduct(sub.productId);
  if (!upgraded || !current || current.plan !== upgraded.plan || current.cycle !== upgraded.cycle) {
    return { action: "review", why: `the subscription is on product ${sub.productId}, not the upgraded plan` };
  }
  return { action: "revert", productId: target };
}

export type AddonVerdict = { ok: true; id: string; credits: number } | { ok: false; reason: "unknown_product" } | { ok: false; reason: "review"; why: string };

/** A one-time add-on payment: exactly one add-on, one unit, at no less than its list price. */
export function checkAddonPayment(p: PaymentFigures): AddonVerdict {
  const cart = p.product_cart ?? [];
  const addons = cart.map((item) => addonForProduct(item.product_id));
  if (!addons.some(Boolean)) return { ok: false, reason: "unknown_product" };
  if (cart.length !== 1 || cart[0].quantity !== 1) return { ok: false, reason: "review", why: "add-on payment with more than one item" };
  const addon = addons[0]!;
  if (!currencyOk(p)) return { ok: false, reason: "review", why: `paid in ${p.currency}` };
  const price = expectedAddonMinor(addon.id) ?? Infinity;
  const preTax = preTaxMinor(p);
  if (preTax < price) return { ok: false, reason: "review", why: `${preTax} below the ${addon.id} price ${price}` };
  return { ok: true, id: addon.id, credits: addon.credits };
}

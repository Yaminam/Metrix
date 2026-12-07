import { ADDONS, PAID_PLAN_ORDER, type PaidPlanId } from "@/lib/billing/commercials";

// Products and prices live in the Dodo dashboard. Each (plan, billing period) is one subscription
// product and each credit add-on one one-time product; their ids are configured here by env var:
//   DODO_PRODUCT_STARTER_MONTHLY, DODO_PRODUCT_STARTER_ANNUAL, ... DODO_PRODUCT_ADVANCED_ANNUAL
//   DODO_PRODUCT_ADDON_<ADDON ID, upper-cased, non-alphanumerics as _>

export type BillingCycle = "monthly" | "annual";

export function isPaidPlan(v: unknown): v is PaidPlanId {
  return typeof v === "string" && (PAID_PLAN_ORDER as readonly string[]).includes(v);
}

export function isCycle(v: unknown): v is BillingCycle {
  return v === "monthly" || v === "annual";
}

export function termMonths(cycle: BillingCycle): number {
  return cycle === "annual" ? 12 : 1;
}

/** 1 for Starter up to 3 for Advanced: higher is an upgrade. */
export function planRank(plan: string): number {
  return (PAID_PLAN_ORDER as readonly string[]).indexOf(plan) + 1;
}

const envKey = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, "_");

export function planProductId(plan: PaidPlanId, cycle: BillingCycle): string | null {
  return process.env[`DODO_PRODUCT_${envKey(plan)}_${envKey(cycle)}`] || null;
}

/** The (plan, cycle) a Dodo product id stands for, or null if it is not one of ours. */
export function planForProduct(productId: string | null | undefined): { plan: PaidPlanId; cycle: BillingCycle } | null {
  if (!productId) return null;
  for (const plan of PAID_PLAN_ORDER) {
    for (const cycle of ["monthly", "annual"] as const) {
      if (planProductId(plan, cycle) === productId) return { plan, cycle };
    }
  }
  return null;
}

export function addonProductId(addonId: string): string | null {
  return process.env[`DODO_PRODUCT_ADDON_${envKey(addonId)}`] || null;
}

/** Add-ons that can be bought online: a credit top-up with a configured Dodo product. */
export function purchasableAddon(id: unknown) {
  const addon = ADDONS.find((a) => a.id === id);
  if (!addon || !addon.credits) return null;
  const productId = addonProductId(addon.id);
  if (!productId) return null;
  return { id: addon.id, label: addon.label, credits: addon.credits, usd: addon.usd, productId };
}

/** The add-on a Dodo product id stands for. */
export function addonForProduct(productId: string | null | undefined) {
  if (!productId) return null;
  for (const addon of ADDONS) {
    if (addon.credits && addonProductId(addon.id) === productId) return { id: addon.id, credits: addon.credits };
  }
  return null;
}

/** "$49.00" from cents. Dodo reports amounts in the smallest currency unit. */
export function formatMinor(amount: number, currency = "USD"): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount / 100);
}

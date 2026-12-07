import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkAddonPayment, checkPlanPayment, expectedAddonMinor, expectedPlanMinor, upgradeRevert } from "@/server/billing/dodo/checks";

beforeEach(() => {
  vi.stubEnv("DODO_PRODUCT_STARTER_MONTHLY", "prod_sm");
  vi.stubEnv("DODO_PRODUCT_PRO_MONTHLY", "prod_pm");
  vi.stubEnv("DODO_PRODUCT_ADVANCED_ANNUAL", "prod_aa");
  vi.stubEnv("DODO_PRODUCT_ADDON_CREDITS_500", "prod_c500");
});
afterEach(() => vi.unstubAllEnvs());

const pay = (total: number, over: Partial<Parameters<typeof checkPlanPayment>[0]> = {}) => ({ total_amount: total, tax: 0, currency: "USD", product_cart: null, ...over });
const cart = (product_id: string, quantity = 1) => [{ product_id, quantity }];
const STARTER_M = { plan: "starter", cycle: "monthly" } as const;
const PRO_M = { plan: "pro", cycle: "monthly" } as const;

describe("list prices", () => {
  it("come from PLAN_DEFS / ADDONS in cents", () => {
    expect(expectedPlanMinor("starter", "monthly")).toBe(4900);
    expect(expectedPlanMinor("advanced", "annual")).toBe(299000);
    expect(expectedAddonMinor("credits_500")).toBe(3900);
    expect(expectedAddonMinor("nope")).toBeNull();
  });
});

describe("checkPlanPayment", () => {
  it("a full-price payment buys a term on the plan it paid for", () => {
    expect(checkPlanPayment(pay(4900), STARTER_M)).toEqual({ ok: true, plan: "starter", cycle: "monthly", difference: false });
    // Tax on top is fine: only the pre-tax amount is compared.
    expect(checkPlanPayment(pay(5782, { tax: 882 }), STARTER_M)).toMatchObject({ ok: true, difference: false });
  });

  it("takes the plan from the payment's own cart, not the subscription's current product", () => {
    // A Starter renewal processed after the subscription moved to Pro is a Starter payment.
    expect(checkPlanPayment(pay(4900, { product_cart: cart("prod_sm") }), PRO_M)).toMatchObject({ ok: true, plan: "starter", difference: false });
    // And a Starter-priced payment can't buy Advanced because the subscription says Advanced.
    expect(checkPlanPayment(pay(4900, { product_cart: cart("prod_sm") }), { plan: "advanced", cycle: "annual" })).toMatchObject({ ok: true, plan: "starter" });
  });

  it("a $0 or discounted payment never counts as a full term", () => {
    expect(checkPlanPayment(pay(0), STARTER_M)).toMatchObject({ ok: true, difference: true });
    expect(checkPlanPayment(pay(100), STARTER_M)).toMatchObject({ ok: true, difference: true });
    expect(checkPlanPayment(pay(0, { product_cart: cart("prod_aa") }), null)).toMatchObject({ ok: false, reason: "review" });
  });

  it("a below-price payment for a plan the subscription is not on goes to review", () => {
    expect(checkPlanPayment(pay(8000, { product_cart: cart("prod_aa") }), PRO_M)).toMatchObject({ ok: false, reason: "review" });
    expect(checkPlanPayment(pay(8000, { product_cart: cart("prod_pm") }), PRO_M)).toMatchObject({ ok: true, plan: "pro", difference: true });
  });

  it("refuses other currencies, foreign products and mixed carts", () => {
    expect(checkPlanPayment(pay(400000, { currency: "INR" }), STARTER_M)).toMatchObject({ ok: false, reason: "review" });
    expect(checkPlanPayment(pay(4900, { product_cart: cart("prod_other") }), STARTER_M)).toMatchObject({ ok: false, reason: "review" });
    expect(checkPlanPayment(pay(400000, { product_cart: [...cart("prod_sm"), ...cart("prod_aa")] }), STARTER_M)).toMatchObject({ ok: false, reason: "review" });
  });

  it("with no product anywhere, it's an unknown product", () => {
    expect(checkPlanPayment(pay(4900), null)).toEqual({ ok: false, reason: "unknown_product" });
  });
});

describe("checkAddonPayment", () => {
  it("applies one add-on at its list price", () => {
    expect(checkAddonPayment(pay(3900, { product_cart: cart("prod_c500") }))).toEqual({ ok: true, id: "credits_500", credits: 500 });
  });

  it("holds a discounted, multi-unit or foreign-currency add-on for review", () => {
    expect(checkAddonPayment(pay(0, { product_cart: cart("prod_c500") }))).toMatchObject({ ok: false, reason: "review" });
    expect(checkAddonPayment(pay(7800, { product_cart: cart("prod_c500", 2) }))).toMatchObject({ ok: false, reason: "review" });
    expect(checkAddonPayment(pay(390000, { currency: "INR", product_cart: cart("prod_c500") }))).toMatchObject({ ok: false, reason: "review" });
  });

  it("ignores payments for products that aren't add-ons", () => {
    expect(checkAddonPayment(pay(3900, { product_cart: cart("prod_other") }))).toEqual({ ok: false, reason: "unknown_product" });
    expect(checkAddonPayment(pay(3900))).toEqual({ ok: false, reason: "unknown_product" });
  });
});

describe("upgradeRevert", () => {
  const live = (productId: string, charging = true) => ({ productId, charging });

  it("moves a subscription still on the upgraded plan back to the plan it came from", () => {
    expect(upgradeRevert(live("prod_pm"), PRO_M, STARTER_M)).toEqual({ action: "revert", productId: "prod_sm" });
  });

  it("does nothing when it is already back, or no longer charges", () => {
    expect(upgradeRevert(live("prod_sm"), PRO_M, STARTER_M)).toMatchObject({ action: "none" });
    expect(upgradeRevert(live("prod_pm", false), PRO_M, STARTER_M)).toMatchObject({ action: "none" });
  });

  it("leaves anything it can't match to a person", () => {
    // Changed again since (now on Advanced), or on a product that isn't ours.
    expect(upgradeRevert(live("prod_aa"), PRO_M, STARTER_M)).toMatchObject({ action: "review" });
    expect(upgradeRevert(live("prod_other"), PRO_M, STARTER_M)).toMatchObject({ action: "review" });
    // The plan it came from is unknown, or has no product configured.
    expect(upgradeRevert(live("prod_pm"), PRO_M, null)).toMatchObject({ action: "review" });
    expect(upgradeRevert(live("prod_pm"), PRO_M, { plan: "starter", cycle: "annual" })).toMatchObject({ action: "review" });
  });
});

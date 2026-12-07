import { afterEach, describe, expect, it, vi } from "vitest";
import { planAction } from "@/server/billing/dodo/rules";
import { addonForProduct, planForProduct, planProductId, planRank } from "@/server/billing/dodo/products";
import type { OrgSubscriptionRow } from "@/server/billing/subscription";

const today = new Date("2026-10-03T12:00:00Z");
const account = (over: Partial<OrgSubscriptionRow> = {}): OrgSubscriptionRow => ({
  id: "a1",
  plan: "trial",
  paid_plan: null,
  billing_cycle: null,
  subscription_source: null,
  subscription_started_on: null,
  paid_through: null,
  grace_days: 7,
  payment_reminders_from: null,
  ...over,
});
const live = (over: Partial<{ plan: string; cycle: string; status: string; scheduled_plan: string | null }> = {}) => ({ plan: "pro", cycle: "monthly", status: "active", scheduled_plan: null, ...over });

describe("planAction", () => {
  it("lets a trial account subscribe to any plan", () => {
    expect(planAction(account(), null, "starter", "monthly", today)).toEqual({ kind: "subscribe", intent: "new" });
    expect(planAction(account(), null, "advanced", "annual", today)).toEqual({ kind: "subscribe", intent: "new" });
  });

  it("with a Dodo subscription: upgrade up, downgrade down, current for the same plan", () => {
    const a = account({ plan: "pro", paid_plan: "pro", billing_cycle: "monthly", subscription_source: "dodo", paid_through: "2026-11-01" });
    expect(planAction(a, live(), "advanced", "monthly", today)).toEqual({ kind: "upgrade" });
    expect(planAction(a, live(), "starter", "monthly", today)).toEqual({ kind: "downgrade" });
    expect(planAction(a, live(), "pro", "monthly", today)).toEqual({ kind: "current" });
  });

  it("keeps the subscription's billing period: switching it goes through us", () => {
    const a = account({ plan: "pro", paid_plan: "pro", billing_cycle: "monthly", subscription_source: "dodo", paid_through: "2026-11-01" });
    expect(planAction(a, live(), "advanced", "annual", today).kind).toBe("contact");
  });

  it("shows a scheduled downgrade as scheduled", () => {
    const a = account({ plan: "pro", paid_plan: "pro", billing_cycle: "monthly", subscription_source: "dodo", paid_through: "2026-11-01" });
    expect(planAction(a, live({ scheduled_plan: "starter" }), "starter", "monthly", today)).toEqual({ kind: "scheduled" });
  });

  it("refuses plan changes while a payment is failing", () => {
    const a = account({ plan: "pro", paid_plan: "pro", billing_cycle: "monthly", subscription_source: "dodo", paid_through: "2026-11-01" });
    expect(planAction(a, live({ status: "on_hold" }), "advanced", "monthly", today).kind).toBe("contact");
  });

  it("a term paid another way: auto-renew and downgrade start when it ends, an upgrade replaces it now", () => {
    const a = account({ plan: "pro", paid_plan: "pro", billing_cycle: "annual", subscription_source: "manual", paid_through: "2027-10-01" });
    const deferred = { trialDays: 363, startsOn: "2027-10-01" };
    expect(planAction(a, null, "pro", "annual", today)).toEqual({ kind: "subscribe", intent: "renew", ...deferred });
    expect(planAction(a, null, "pro", "monthly", today)).toEqual({ kind: "subscribe", intent: "renew", ...deferred });
    expect(planAction(a, null, "starter", "annual", today)).toEqual({ kind: "subscribe", intent: "downgrade", ...deferred });
    expect(planAction(a, null, "advanced", "annual", today)).toEqual({ kind: "subscribe", intent: "upgrade", replacesTerm: true });
  });

  it("a staff comp without dates: upgrade replaces it, a lower plan starts now", () => {
    const a = account({ plan: "pro" });
    expect(planAction(a, null, "advanced", "monthly", today)).toEqual({ kind: "subscribe", intent: "upgrade", replacesTerm: true });
    expect(planAction(a, null, "starter", "monthly", today)).toEqual({ kind: "subscribe", intent: "downgrade" });
    expect(planAction(a, null, "pro", "monthly", today)).toEqual({ kind: "subscribe", intent: "renew" });
  });

  it("auto-renew waiting on a staff term: upgrade starts a replacing subscription, not a Dodo plan change", () => {
    const a = account({ plan: "pro", paid_plan: "pro", billing_cycle: "annual", subscription_source: "manual", paid_through: "2027-10-01" });
    const waiting = live({ plan: "pro", cycle: "annual" });
    expect(planAction(a, waiting, "advanced", "annual", today)).toEqual({ kind: "subscribe", intent: "upgrade", replacesTerm: true });
    expect(planAction(a, waiting, "starter", "annual", today)).toEqual({ kind: "downgrade" });
    expect(planAction(a, waiting, "pro", "annual", today)).toEqual({ kind: "current" });
  });

  it("a lapsed term may subscribe to anything", () => {
    const a = account({ plan: "trial", paid_plan: "pro", billing_cycle: "monthly", subscription_source: "dodo", paid_through: "2026-08-01" });
    expect(planAction(a, null, "starter", "annual", today)).toEqual({ kind: "subscribe", intent: "new" });
  });
});

describe("Dodo product mapping", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("maps (plan, cycle) to product ids from env, and back", () => {
    vi.stubEnv("DODO_PRODUCT_PRO_ANNUAL", "pdt_pro_y");
    vi.stubEnv("DODO_PRODUCT_STARTER_MONTHLY", "pdt_start_m");
    expect(planProductId("pro", "annual")).toBe("pdt_pro_y");
    expect(planForProduct("pdt_start_m")).toEqual({ plan: "starter", cycle: "monthly" });
    expect(planForProduct("pdt_unknown")).toBeNull();
    expect(planForProduct(null)).toBeNull();
  });

  it("maps credit add-on products", () => {
    vi.stubEnv("DODO_PRODUCT_ADDON_CREDITS_500", "pdt_c500");
    expect(addonForProduct("pdt_c500")).toEqual({ id: "credits_500", credits: 500 });
    expect(addonForProduct("pdt_other")).toBeNull();
  });

  it("ranks plans so upgrades compare higher", () => {
    expect(planRank("advanced")).toBeGreaterThan(planRank("pro"));
    expect(planRank("pro")).toBeGreaterThan(planRank("starter"));
  });
});

import { describe, expect, it } from "vitest";
import { addDays, addMonths, computeSubscriptionState, validateSubscriptionInput, type OrgSubscriptionRow } from "@/server/billing/subscription";

const base: OrgSubscriptionRow = {
  id: "o1",
  plan: "pro",
  paid_plan: "pro",
  billing_cycle: "monthly",
  subscription_source: "manual",
  subscription_started_on: "2026-01-15",
  paid_through: "2026-02-15",
  grace_days: 7,
  payment_reminders_from: null,
};
const at = (d: string, o: Partial<OrgSubscriptionRow> = {}) => computeSubscriptionState({ ...base, ...o }, d);

describe("date helpers", () => {
  it("clamps month ends", () => expect(addMonths("2026-01-31", 1)).toBe("2026-02-28"));
  it("rolls the year", () => expect(addMonths("2026-11-15", 3)).toBe("2027-02-15"));
  it("adds days across a month", () => expect(addDays("2026-02-25", 7)).toBe("2026-03-04"));
});

describe("subscription lifecycle", () => {
  it("is active well before the due date", () => expect(at("2026-01-20").status).toBe("active"));
  it("is due_soon inside 7 days and on the due date", () => {
    expect(at("2026-02-08").status).toBe("due_soon");
    expect(at("2026-02-15").status).toBe("due_soon");
  });
  it("keeps the paid plan through the whole grace period", () => {
    expect(at("2026-02-16").status).toBe("grace");
    expect(at("2026-02-22")).toMatchObject({ status: "grace", effectivePlan: "pro" });
  });
  it("falls back to the free plan the day after grace ends", () => {
    expect(at("2026-02-23")).toMatchObject({ status: "expired", effectivePlan: "trial" });
  });
  it("honours a custom grace period", () => {
    expect(at("2026-02-18", { grace_days: 2 }).status).toBe("expired");
    expect(at("2026-02-17", { grace_days: 2 }).status).toBe("grace");
  });
  it("never touches an org with no managed subscription (e.g. a staff comp)", () => {
    expect(at("2027-01-01", { subscription_source: null, paid_plan: null, plan: "advanced" })).toMatchObject({ status: "none", effectivePlan: "advanced" });
  });
});

describe("annual part-payment", () => {
  const annual = { billing_cycle: "annual" as const, subscription_started_on: "2026-01-01", paid_through: "2026-04-01" };
  it("reports months paid and not fully paid", () => {
    expect(at("2026-02-01", annual)).toMatchObject({ monthsPaid: 3, fullyPaid: false });
  });
  it("is fully paid at 12 months", () => {
    expect(at("2026-02-01", { ...annual, paid_through: "2027-01-01" }).fullyPaid).toBe(true);
  });
});

describe("input validation", () => {
  const ok = { paidPlan: "pro" as const, cycle: "monthly" as const, startedOn: "2026-01-01", monthsPaid: 1, paymentRemindersFrom: null, graceDays: 7, notes: null };
  it("accepts a normal subscription", () => expect(validateSubscriptionInput(ok)).toBeNull());
  it("rejects an annual term paid beyond 12 months up front", () => expect(validateSubscriptionInput({ ...ok, cycle: "annual", monthsPaid: 13 })).toMatch(/at most 12/));
  it("rejects nonsense months and grace", () => {
    expect(validateSubscriptionInput({ ...ok, monthsPaid: 0 })).toBeTruthy();
    expect(validateSubscriptionInput({ ...ok, graceDays: 61 })).toBeTruthy();
  });
});

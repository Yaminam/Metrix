import { beforeEach, describe, expect, it, vi } from "vitest";

// A small chainable stand-in for the Supabase client: every builder call returns the same chain,
// awaiting it (or maybeSingle/single) resolves to the configured rows for that table.
const calls: { table: string; op: string; arg?: unknown }[] = [];
const rpcMock = vi.fn();
const tableData: Record<string, unknown> = {};

function chain(table: string) {
  const c: Record<string, unknown> = {};
  const done = () => ({ data: tableData[table] ?? null, error: null });
  for (const op of ["select", "eq", "in", "not", "is", "order", "limit", "upsert"]) c[op] = () => c;
  c.update = (arg: unknown) => {
    calls.push({ table, op: "update", arg });
    return c;
  };
  c.insert = (arg: unknown) => {
    calls.push({ table, op: "insert", arg });
    return Promise.resolve({ data: null, error: null });
  };
  c.maybeSingle = async () => done();
  c.single = async () => done();
  c.then = (resolve: (v: unknown) => unknown) => Promise.resolve(done()).then(resolve);
  return c;
}

vi.mock("server-only", () => ({}));
vi.mock("@/server/staff/admin-audit", () => ({ logAdminAction: async () => {} }));
vi.mock("@/server/supabase/service", () => ({ createServiceClient: () => ({ rpc: rpcMock, from: (t: string) => chain(t) }) }));

import { applySubscription, recordPayment } from "@/server/billing/subscription";

const paidOrg = { id: "o1", plan: "starter", paid_plan: "starter", billing_cycle: "monthly", subscription_source: "manual", subscription_started_on: "2026-09-01", paid_through: "2026-10-01", grace_days: 7, payment_reminders_from: null };

beforeEach(() => {
  calls.length = 0;
  rpcMock.mockReset();
  for (const k of Object.keys(tableData)) delete tableData[k];
  tableData.orgs = paidOrg;
});

describe("staff subscription paths go through the shared term function", () => {
  it("applySubscription replaces the terms, placed at the start date, then stores the staff-only columns", async () => {
    rpcMock.mockResolvedValue({ data: { result: "applied" }, error: null });
    const res = await applySubscription("o1", { paidPlan: "pro", cycle: "annual", startedOn: "2026-01-31", monthsPaid: 3, paymentRemindersFrom: null, graceDays: 7, notes: "n" });
    expect(res.ok).toBe(true);
    expect(rpcMock).toHaveBeenCalledWith("subscription_apply_term", { p_org: "o1", p_plan: "pro", p_cycle: "annual", p_months: 3, p_source: "manual", p_ref: null, p_from: "2026-01-31", p_replace: true });
    const orgUpdate = calls.find((c) => c.table === "orgs" && c.op === "update");
    expect(orgUpdate?.arg).toMatchObject({ grace_days: 7, billing_notes: "n" });
    // The plan, cycle and paid_through are written by the SQL function, not by this code.
    expect(orgUpdate?.arg).not.toHaveProperty("paid_through");
    expect(orgUpdate?.arg).not.toHaveProperty("paid_plan");
  });

  it("applySubscription fails cleanly when the term function refuses (for example an overlap)", async () => {
    rpcMock.mockResolvedValue({ data: { result: "term_overlap" }, error: null });
    const res = await applySubscription("o1", { paidPlan: "pro", cycle: "monthly", startedOn: "2026-09-01", monthsPaid: 1, paymentRemindersFrom: null, graceDays: 7, notes: null });
    expect(res).toEqual({ ok: false, error: "Couldn't save the subscription." });
    expect(calls.some((c) => c.table === "orgs" && c.op === "update")).toBe(false);
  });

  it("recordPayment extends from the current paid_through and records the term in the same step", async () => {
    rpcMock.mockResolvedValue({ data: { result: "applied" }, error: null });
    const res = await recordPayment("o1", 1, 49, null, "staff@example.com");
    expect(res.ok).toBe(true);
    expect(rpcMock).toHaveBeenCalledWith("subscription_apply_term", { p_org: "o1", p_plan: "starter", p_cycle: "monthly", p_months: 1, p_source: "manual", p_ref: null, p_from: "2026-10-01", p_replace: false });
    expect(calls.find((c) => c.table === "subscription_payments" && c.op === "insert")?.arg).toMatchObject({ period_from: "2026-10-01", period_to: "2026-11-01" });
  });

  it("recordPayment reports a payment that was logged but not applied", async () => {
    rpcMock.mockResolvedValue({ data: { result: "term_overlap" }, error: null });
    const res = await recordPayment("o1", 1, 49, null, "staff@example.com");
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toMatch(/coverage wasn't extended/);
  });

  it("recordPayment needs an existing subscription", async () => {
    tableData.orgs = { ...paidOrg, paid_through: null, paid_plan: null };
    const res = await recordPayment("o1", 1, null, null, "s");
    expect(res.ok).toBe(false);
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("recordPayment rejects a bad number of months before touching anything", async () => {
    expect((await recordPayment("o1", 0, null, null, "s")).ok).toBe(false);
    expect((await recordPayment("o1", 25, null, null, "s")).ok).toBe(false);
    expect(rpcMock).not.toHaveBeenCalled();
  });
});

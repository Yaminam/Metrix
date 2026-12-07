import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/server/supabase/service", () => ({ createServiceClient: () => ({}) }));

import { getCreditsSummary } from "@/server/runs/progress";
import { makeWorld, standardRpcs } from "./runs-fake-db";

const today = () => new Date().toISOString();

function world() {
  const { rpcs } = standardRpcs({ balance: 1220 });
  rpcs.credits_breakdown = () => [{ allowance_remaining: 1220, addon_remaining: 0, next_addon_expiry: null, cycle_start: "2026-10-01", next_reset: "2026-11-01", term_active: true }];
  return makeWorld(
    {
      billing_accounts: [{ id: "acc-1", plan: "pro" }],
      orgs: [
        { id: "org-a", plan: "pro", billing_account_id: "acc-1" },
        { id: "org-b", plan: "pro", billing_account_id: "acc-1" },
        { id: "org-x", plan: "pro", billing_account_id: "acc-2" },
      ],
      plan_limits: [{ plan: "pro", credits_per_month: 1290 }],
      runs: [
        { id: "r1", org_id: "org-a", status: "done", created_at: today(), credits_reserved: 0, credits_used: 40 },
        { id: "r2", org_id: "org-b", status: "done", created_at: today(), credits_reserved: 0, credits_used: 30 },
        { id: "r3", org_id: "org-x", status: "done", created_at: today(), credits_reserved: 0, credits_used: 500 },
      ],
    },
    rpcs,
  );
}

describe("getCreditsSummary on a shared pool (0076)", () => {
  it("counts today's use across every workspace on the account, from any of them", async () => {
    const { db } = world();
    const fromA = await getCreditsSummary("org-a", { db });
    const fromB = await getCreditsSummary("org-b", { db });
    expect(fromA).toMatchObject({ plan: "pro", balance: 1220, monthlyGrant: 1290, usedToday: 70 });
    expect(fromB.usedToday).toBe(70);
  });

  it("works with the billing account id itself (a paid account with no workspace open)", async () => {
    const { db, world: w } = world();
    const summary = await getCreditsSummary("acc-1", { db });
    expect(summary).toMatchObject({ plan: "pro", balance: 1220, usedToday: 70, allowanceRemaining: 1220 });
    expect(w.calls.find((c) => c.rpc === "credits_ensure_grant")?.args).toEqual({ p_org: "acc-1" });
  });

  it("an account with no workspaces has nothing used today", async () => {
    const { db, world: w } = world();
    w.tables.orgs = [];
    expect((await getCreditsSummary("acc-1", { db })).usedToday).toBe(0);
  });
});

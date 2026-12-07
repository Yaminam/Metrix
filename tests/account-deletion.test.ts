import { describe, expect, it, vi } from "vitest";
import { makeWorld } from "./runs-fake-db";
import { stopAccountAutoRenew } from "@/server/billing/account-deletion";

const world = (subs: { status: string; account_id?: string }[]) =>
  makeWorld({
    dodo_subscriptions: subs.map((s, i) => ({ id: `r${i}`, account_id: "a1", org_id: null, dodo_subscription_id: `sub_${i}`, ...s })),
  });

describe("stopAccountAutoRenew", () => {
  it("cancels every Dodo subscription that can still charge and marks it cancelled", async () => {
    const w = world([{ status: "active" }, { status: "cancelled" }, { status: "active", account_id: "someone-else" }]);
    const cancel = vi.fn(async () => ({}) as never);
    expect(await stopAccountAutoRenew(w.db as never, "a1", { cancel, fetch: vi.fn() })).toBe(true);
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(cancel).toHaveBeenCalledWith("sub_0");
    expect(w.world.tables.dodo_subscriptions[0].status).toBe("cancelled");
    expect(w.world.tables.dodo_subscriptions[2].status).toBe("active");
  });
  it("accepts a subscription Dodo already ended, but refuses when one may still charge", async () => {
    const fail = vi.fn(async () => { throw new Error("already cancelled"); });
    const ended = world([{ status: "active" }]);
    expect(await stopAccountAutoRenew(ended.db as never, "a1", { cancel: fail, fetch: vi.fn(async () => ({ status: "cancelled" }) as never) })).toBe(true);
    const stillLive = world([{ status: "active" }]);
    expect(await stopAccountAutoRenew(stillLive.db as never, "a1", { cancel: fail, fetch: vi.fn(async () => ({ status: "active" }) as never) })).toBe(false);
  });
});

describe("stopAccountAutoRenew before the auto-renew migration", () => {
  const dbWithError = (code: string) =>
    ({ from: () => ({ select: () => ({ eq: () => ({ in: async () => ({ data: null, error: { code, message: "x" } }) }) }) }) }) as never;
  it("lets the delete go ahead when the subscriptions table doesn't exist yet", async () => {
    expect(await stopAccountAutoRenew(dbWithError("PGRST205"), "a1")).toBe(true);
    expect(await stopAccountAutoRenew(dbWithError("42P01"), "a1")).toBe(true);
  });
  it("still refuses on any other lookup error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await stopAccountAutoRenew(dbWithError("57014"), "a1")).toBe(false);
  });
});

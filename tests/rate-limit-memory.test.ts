import { beforeEach, describe, expect, it, vi } from "vitest";
import { memoryRateLimit, resetMemoryRateLimit } from "@/server/security/rate-limit-memory";

beforeEach(() => resetMemoryRateLimit());

describe("memory rate limit", () => {
  it("allows up to max hits in a window, then blocks", () => {
    const t = 1_000_000;
    expect([1, 2, 3].map(() => memoryRateLimit("k", 3, 60, t))).toEqual([true, true, true]);
    expect(memoryRateLimit("k", 3, 60, t + 1000)).toBe(false);
  });

  it("resets after the window and keeps keys independent", () => {
    const t = 5_000_000;
    for (let i = 0; i < 4; i++) memoryRateLimit("a", 2, 10, t);
    expect(memoryRateLimit("a", 2, 10, t + 11_000)).toBe(true);
    expect(memoryRateLimit("b", 2, 10, t)).toBe(true);
  });
});

describe("withinRateLimit fallback", () => {
  it("falls back to the memory limiter instead of failing open when the RPC errors", async () => {
    vi.resetModules();
    vi.doMock("next/headers", () => ({ headers: async () => new Headers() }));
    vi.doMock("@/server/supabase/service", () => ({
      createServiceClient: () => ({ rpc: async () => ({ data: null, error: { message: "down" } }) }),
    }));
    const { withinRateLimit } = await import("@/server/security/rate-limit");
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await withinRateLimit("login:x", 3, 60));
    expect(results).toEqual([true, true, true, false]);
  });

  it("uses the database answer when the RPC works", async () => {
    vi.resetModules();
    vi.doMock("next/headers", () => ({ headers: async () => new Headers() }));
    vi.doMock("@/server/supabase/service", () => ({ createServiceClient: () => ({ rpc: async () => ({ data: false, error: null }) }) }));
    const { withinRateLimit } = await import("@/server/security/rate-limit");
    expect(await withinRateLimit("k", 3, 60)).toBe(false);
  });
});

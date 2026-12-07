import { beforeEach, describe, expect, it, vi } from "vitest";

const sent: unknown[] = [];
vi.mock("@/server/email/send", () => ({
  sendBranded: vi.fn(async (o: unknown) => {
    sent.push(o);
    return { ok: true };
  }),
  staffNotifyAddress: () => "staff@example.com",
}));

import {
  allowedEngines,
  alertsToSend,
  blockedEngineIds,
  blockedProviders,
  budgetStatus,
  BUDGET_PROVIDERS,
  healthPill,
  parseBudgets,
  providerForEngine,
  readBlockedProviders,
  resetBudgetCache,
  serializeBudgets,
  type BudgetSummary,
} from "@/server/spend/provider-budget";

const SINCE = "2026-09-01T00:00:00.000Z";
const budget = (over: Partial<{ prepaidUsd: number; hardStop: boolean; lowAlertPct: number }> = {}) => ({ prepaidUsd: 100, since: SINCE, lowAlertPct: 20, hardStop: true, ...over });

function summaryOf(spent: Partial<Record<(typeof BUDGET_PROVIDERS)[number], number>>, budgets: Partial<Record<(typeof BUDGET_PROVIDERS)[number], ReturnType<typeof budget>>>): BudgetSummary {
  return Object.fromEntries(BUDGET_PROVIDERS.map((p) => [p, { budget: budgets[p], status: budgetStatus(budgets[p], spent[p] ?? 0) }])) as BudgetSummary;
}

describe("budgetStatus", () => {
  it("is untracked without a budget and never blocks", () => {
    expect(budgetStatus(undefined, 999).state).toBe("untracked");
  });
  it("classifies ok, low and exhausted", () => {
    expect(budgetStatus(budget(), 50).state).toBe("ok");
    expect(budgetStatus(budget(), 80).state).toBe("low"); // exactly 20% left
    expect(budgetStatus(budget(), 79.99).state).toBe("ok");
    expect(budgetStatus(budget(), 100).state).toBe("exhausted");
    expect(budgetStatus(budget(), 130).state).toBe("exhausted");
  });
  it("reports remaining and percent left, never negative percent", () => {
    const s = budgetStatus(budget(), 130);
    expect(s.remainingUsd).toBe(-30);
    expect(s.pctRemaining).toBe(0);
    expect(budgetStatus(budget(), 25).pctRemaining).toBeCloseTo(75);
  });
  it("treats junk spend as zero", () => {
    expect(budgetStatus(budget(), Number.NaN).spentUsd).toBe(0);
    expect(budgetStatus(budget(), -5).spentUsd).toBe(0);
  });
});

describe("parseBudgets / serializeBudgets", () => {
  it("round-trips and applies defaults", () => {
    const map = parseBudgets({ openai: { prepaid_usd: 50, since: SINCE, hard_stop: true } });
    expect(map.openai).toEqual({ prepaidUsd: 50, since: SINCE, lowAlertPct: 20, hardStop: true });
    expect(parseBudgets(serializeBudgets(map))).toEqual(map);
  });
  it("drops malformed entries", () => {
    const map = parseBudgets({ openai: { prepaid_usd: -1, since: SINCE }, xai: { prepaid_usd: 10, since: "nope" }, gemini: "x", bogus: { prepaid_usd: 5, since: SINCE }, perplexity: { prepaid_usd: 5, since: SINCE, low_alert_pct: 500 } });
    expect(Object.keys(map)).toEqual(["perplexity"]);
    expect(map.perplexity?.lowAlertPct).toBe(20);
    expect(parseBudgets(null)).toEqual({});
    expect(parseBudgets("x")).toEqual({});
  });
  it("hard stop is off unless explicitly true", () => {
    expect(parseBudgets({ openai: { prepaid_usd: 5, since: SINCE } }).openai?.hardStop).toBe(false);
  });
});

describe("enforcement rules", () => {
  it("blocks only exhausted providers that have hard stop on", () => {
    const s = summaryOf({ openai: 120, anthropic: 120, gemini: 90 }, { openai: budget(), anthropic: budget({ hardStop: false }), gemini: budget() });
    expect([...blockedProviders(s)]).toEqual(["openai"]);
  });
  it("maps engines to providers and filters a run's engines", () => {
    expect(providerForEngine("chatgpt")).toBe("openai");
    expect(providerForEngine("grok")).toBe("xai");
    expect(providerForEngine("unknown")).toBeNull();
    const blocked = new Set(["xai" as const, "openai" as const]);
    expect(allowedEngines(["chatgpt", "gemini", "grok", "claude"], blocked)).toEqual(["gemini", "claude"]);
    expect(allowedEngines(["mystery"], blocked)).toEqual(["mystery"]);
    expect(blockedEngineIds(blocked).sort()).toEqual(["chatgpt", "grok"]);
  });
  it("blocks nothing when no budget is set", () => {
    expect(blockedProviders(summaryOf({ openai: 1e6 }, {})).size).toBe(0);
  });
});

describe("alerts and health", () => {
  it("alerts only on a change into low or exhausted", () => {
    const low = summaryOf({ openai: 85 }, { openai: budget() });
    expect(alertsToSend({}, low)).toEqual(["openai"]);
    expect(alertsToSend({ openai: "low" }, low)).toEqual([]);
    const gone = summaryOf({ openai: 100 }, { openai: budget() });
    expect(alertsToSend({ openai: "low" }, gone)).toEqual(["openai"]);
    expect(alertsToSend({ openai: "exhausted" }, low)).toEqual([]);
    expect(alertsToSend({ openai: "ok" }, summaryOf({ openai: 10 }, { openai: budget() }))).toEqual([]);
  });
  it("picks the worst pill", () => {
    expect(healthPill(false, "exhausted", false)).toBe("not_configured");
    expect(healthPill(true, "exhausted", true)).toBe("exhausted");
    expect(healthPill(true, "low", false)).toBe("low");
    expect(healthPill(true, "ok", false)).toBe("test_failed");
    expect(healthPill(true, "untracked", null)).toBe("ok");
    expect(healthPill(true, "ok", true)).toBe("ok");
  });
});

/** Minimal Supabase stand-in: app_settings rows plus a provider_spend RPC. */
function fakeDb(opts: { budgets?: unknown; health?: unknown; spend?: { engine_id: string; cost_usd: number }[]; rpcError?: boolean }) {
  const upserts: { key: string; value: unknown }[] = [];
  const rows: Record<string, unknown> = { provider_budgets: opts.budgets, provider_health: opts.health };
  const db = {
    from: () => ({
      select: () => ({ eq: (_c: string, key: string) => ({ maybeSingle: async () => ({ data: rows[key] === undefined ? null : { value: rows[key] } }) }) }),
      upsert: async (row: { key: string; value: unknown }) => {
        upserts.push(row);
        rows[row.key] = row.value;
        return { error: null };
      },
    }),
    rpc: async () => (opts.rpcError ? { data: null, error: { message: "boom" } } : { data: opts.spend ?? [], error: null }),
  };
  return { db: db as never, upserts };
}

describe("readBlockedProviders", () => {
  beforeEach(() => {
    resetBudgetCache();
    sent.length = 0;
  });

  it("blocks an exhausted hard-stop provider and emails once", async () => {
    const { db, upserts } = fakeDb({ budgets: { openai: { prepaid_usd: 10, since: SINCE, hard_stop: true } }, spend: [{ engine_id: "chatgpt", cost_usd: 12 }, { engine_id: "claude", cost_usd: 500 }] });
    const blocked = await readBlockedProviders(db, 1000);
    expect([...blocked]).toEqual(["openai"]);
    expect(sent).toHaveLength(1);
    expect(upserts.find((u) => u.key === "provider_health")).toBeTruthy();
  });

  it("does not resend while the state is unchanged", async () => {
    const { db } = fakeDb({ budgets: { openai: { prepaid_usd: 10, since: SINCE, hard_stop: true } }, health: { alerted: { openai: "exhausted" } }, spend: [{ engine_id: "chatgpt", cost_usd: 12 }] });
    await readBlockedProviders(db, 1000);
    expect(sent).toHaveLength(0);
  });

  it("caches for 30 seconds", async () => {
    const { db } = fakeDb({ budgets: { openai: { prepaid_usd: 10, since: SINCE, hard_stop: true } }, spend: [{ engine_id: "chatgpt", cost_usd: 12 }] });
    const spy = vi.spyOn(db as never as { rpc: () => Promise<unknown> }, "rpc");
    await readBlockedProviders(db, 1000);
    const calls = spy.mock.calls.length;
    await readBlockedProviders(db, 20_000);
    expect(spy.mock.calls.length).toBe(calls);
    await readBlockedProviders(db, 40_000);
    expect(spy.mock.calls.length).toBeGreaterThan(calls);
  });

  it("fails open when the database errors", async () => {
    const bad = { from: () => { throw new Error("db down"); }, rpc: async () => ({ data: null, error: { message: "x" } }) } as never;
    expect((await readBlockedProviders(bad, 1000)).size).toBe(0);
  });

  it("does not block when spend lookup fails (counts as zero)", async () => {
    const { db } = fakeDb({ budgets: { openai: { prepaid_usd: 10, since: SINCE, hard_stop: true } }, rpcError: true });
    expect((await readBlockedProviders(db, 1000)).size).toBe(0);
  });
});

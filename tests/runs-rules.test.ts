import { describe, expect, it } from "vitest";
import { evaluateSpend } from "@/lib/spend/guard";
import {
  cooldownRemainingSeconds,
  creditsCountedToday,
  dailyCreditLimit,
  exceedsDailyLimit,
  isTrialExpired,
  runLimited,
} from "@/lib/runs/rules";
import { costToCredits } from "@/lib/billing/credits";

describe("spend rules", () => {
  const base = { monthlyCapUsd: 150, paused: false, spentUsd: 0 };
  it("blocks everything when paused", () => {
    expect(evaluateSpend({ ...base, paused: true }, "quick")).toEqual({ ok: false, reason: "paused" });
  });
  it("blocks at or over the cap", () => {
    expect(evaluateSpend({ ...base, spentUsd: 150 }, "quick")).toEqual({ ok: false, reason: "cap" });
    expect(evaluateSpend({ ...base, spentUsd: 400 })).toEqual({ ok: false, reason: "cap" });
  });
  it("at 90% only quick, standard and small are allowed", () => {
    const s = { ...base, spentUsd: 135 };
    expect(evaluateSpend(s, "quick").ok).toBe(true);
    expect(evaluateSpend(s, "standard").ok).toBe(true);
    expect(evaluateSpend(s, "small").ok).toBe(true);
    expect(evaluateSpend(s, "full")).toEqual({ ok: false, reason: "soft_cap" });
    expect(evaluateSpend({ ...base, spentUsd: 134.99 }, "full").ok).toBe(true);
  });
});

describe("trial, cooldown and daily limit", () => {
  const now = Date.parse("2026-09-26T12:00:00Z");
  it("trial expiry only applies to trial orgs", () => {
    expect(isTrialExpired("trial", "2026-09-26T11:59:59Z", now)).toBe(true);
    expect(isTrialExpired("trial", "2026-09-27T00:00:00Z", now)).toBe(false);
    expect(isTrialExpired("pro", "2020-01-01T00:00:00Z", now)).toBe(false);
    expect(isTrialExpired("trial", null, now)).toBe(false);
  });
  it("cooldown is 60 seconds", () => {
    expect(cooldownRemainingSeconds(new Date(now - 10_000).toISOString(), now)).toBe(50);
    expect(cooldownRemainingSeconds(new Date(now - 60_000).toISOString(), now)).toBe(0);
    expect(cooldownRemainingSeconds(null, now)).toBe(0);
  });
  it("daily limit is 40% of the monthly grant", () => {
    expect(dailyCreditLimit(490)).toBe(196);
    expect(dailyCreditLimit(20)).toBe(8);
    expect(exceedsDailyLimit(190, 6, 490)).toBe(false);
    expect(exceedsDailyLimit(190, 6.01, 490)).toBe(true);
    expect(exceedsDailyLimit(2, 6, 20)).toBe(false);
    expect(exceedsDailyLimit(2, 6.01, 20)).toBe(true);
  });
  it("always allows the day's first run, and has no daily limit without a monthly allowance", () => {
    // One Standard run over all 150 Pro prompts costs more than 40% of the month.
    expect(exceedsDailyLimit(0, 1215, 1290)).toBe(false);
    expect(exceedsDailyLimit(1, 1215, 1290)).toBe(true);
    expect(exceedsDailyLimit(500, 500, 0)).toBe(false);
  });
  it("counts holds for active runs and charges for finished ones", () => {
    expect(
      creditsCountedToday([
        { status: "running", credits_reserved: 10, credits_used: 0 },
        { status: "done", credits_reserved: 50, credits_used: 12.5 },
        { status: "cancelled", credits_reserved: 5, credits_used: 0 },
      ]),
    ).toBe(22.5);
  });
});

describe("runLimited", () => {
  it("never exceeds the total or per-engine limit", async () => {
    const items = Array.from({ length: 24 }, (_, i) => ({ id: i, engine: ["chatgpt", "perplexity", "claude"][i % 3] }));
    let active = 0;
    let maxActive = 0;
    const perEngine: Record<string, number> = {};
    const maxPer: Record<string, number> = {};
    await runLimited(items, { total: 5, perKey: 2, key: (i) => i.engine }, async (i) => {
      active++;
      perEngine[i.engine] = (perEngine[i.engine] ?? 0) + 1;
      maxActive = Math.max(maxActive, active);
      maxPer[i.engine] = Math.max(maxPer[i.engine] ?? 0, perEngine[i.engine]);
      await new Promise((r) => setTimeout(r, 3));
      active--;
      perEngine[i.engine]--;
    });
    expect(maxActive).toBeLessThanOrEqual(5);
    expect(maxActive).toBeGreaterThan(2);
    for (const e of Object.keys(maxPer)) expect(maxPer[e]).toBeLessThanOrEqual(2);
  });
  it("starts items in order and returns the ones left after the deadline", async () => {
    const started: number[] = [];
    let t = 0;
    const { skipped } = await runLimited(
      [1, 2, 3, 4, 5, 6],
      { total: 2, perKey: 2, key: () => "e", deadline: 3, now: () => t },
      async (n) => {
        started.push(n);
        t += 1;
        await Promise.resolve();
      },
    );
    expect(started).toEqual([1, 2, 3]);
    expect(skipped).toEqual([4, 5, 6]);
  });
});

describe("credit math", () => {
  it("converts measured cost to credits at one cent each", () => {
    expect(costToCredits(0.016 + 0.004)).toBe(2);
    expect(costToCredits(0)).toBe(0);
    expect(costToCredits(-1)).toBe(0);
  });
});

import { describe, expect, it } from "vitest";
import {
  PLAN_DEFS,
  PAID_PLAN_ORDER,
  RUNS_PER_MONTH,
  TRIAL_DEF,
  annualSavingUsd,
  estimateRunCredits,
  roundedEstimate,
  costPerCredit,
  spendAlert,
  spendPercent,
} from "@/lib/billing/commercials";

describe("commercials", () => {
  it("has no INR prices", () => {
    for (const id of PAID_PLAN_ORDER) expect(Object.keys(PLAN_DEFS[id]).some((k) => k.toLowerCase().includes("inr"))).toBe(false);
  });
  it("sells Starter, Pro and Advanced online; Agency is not a paid (checkout) plan", () => {
    expect(PAID_PLAN_ORDER).toEqual(["starter", "pro", "advanced"]);
    expect(Object.keys(PLAN_DEFS)).not.toContain("agency");
  });
  it("matches the approved limits", () => {
    expect([PLAN_DEFS.starter.usdMonthly, PLAN_DEFS.pro.usdMonthly, PLAN_DEFS.advanced.usdMonthly]).toEqual([49, 129, 299]);
    expect([PLAN_DEFS.starter.usdAnnual, PLAN_DEFS.pro.usdAnnual, PLAN_DEFS.advanced.usdAnnual]).toEqual([490, 1290, 2990]);
    expect([PLAN_DEFS.starter.brands, PLAN_DEFS.pro.brands, PLAN_DEFS.advanced.brands]).toEqual([1, 1, 1]);
    expect([PLAN_DEFS.starter.competitorStrength, PLAN_DEFS.pro.competitorStrength, PLAN_DEFS.advanced.competitorStrength]).toEqual([0, 2, 4]);
    expect([PLAN_DEFS.starter.seats, PLAN_DEFS.pro.seats, PLAN_DEFS.advanced.seats]).toEqual([1, 3, 5]);
    expect([PLAN_DEFS.starter.tier, PLAN_DEFS.pro.tier, PLAN_DEFS.advanced.tier]).toEqual(["cheap", "upgraded", "latest"]);
    expect(TRIAL_DEF.competitorStrength).toBe(0);
    expect(TRIAL_DEF.seats).toBe(1);
  });
  it("annual is two months free", () => {
    expect(annualSavingUsd(PLAN_DEFS.starter)).toBe(98);
    expect(annualSavingUsd(PLAN_DEFS.pro)).toBe(258);
  });
  it("a Full run on Starter is about 280 credits (measured costs) and Starter covers a Full plus a Standard run", () => {
    const full = estimateRunCredits("full", PLAN_DEFS.starter);
    expect(roundedEstimate(full)).toBeGreaterThan(250);
    expect(roundedEstimate(full)).toBeLessThan(320);
    expect(full + estimateRunCredits("standard", PLAN_DEFS.starter)).toBeLessThanOrEqual(PLAN_DEFS.starter.credits);
  });
  it("every paid plan covers at least one Standard run over all its prompts, on its own models", () => {
    for (const d of [PLAN_DEFS.starter, PLAN_DEFS.pro, PLAN_DEFS.advanced]) {
      expect(estimateRunCredits("standard", d)).toBeLessThanOrEqual(d.credits);
    }
  });
  it("stronger models cost more per run", () => {
    const sameSize = { prompts: 50, priorityPrompts: 10 };
    const cheap = estimateRunCredits("quick", { ...sameSize, tier: "cheap" });
    expect(estimateRunCredits("quick", { ...sameSize, tier: "upgraded" })).toBeGreaterThan(cheap);
    expect(estimateRunCredits("quick", { ...sameSize, tier: "latest" })).toBeGreaterThan(cheap);
  });
  it("states AI answers per month, growing with the plan", () => {
    expect(RUNS_PER_MONTH.starter).toBe("About 160 AI answers");
    expect(RUNS_PER_MONTH.pro).toBe("About 240 AI answers");
    expect(RUNS_PER_MONTH.advanced).toBe("About 510 AI answers");
  });
  it("computes cost per credit and handles no data", () => {
    expect(costPerCredit(1.2, 100)).toBeCloseTo(0.012);
    expect(costPerCredit(1, 0)).toBeNull();
  });
  it("maps spend to alert states", () => {
    expect(spendPercent(75, 150)).toBe(50);
    expect(spendAlert(10, 150)).toBe("ok");
    expect(spendAlert(75, 150)).toBe("warn50");
    expect(spendAlert(120, 150)).toBe("warn80");
    expect(spendAlert(150, 150)).toBe("capped");
    expect(spendAlert(1, 0)).toBe("ok");
  });
});

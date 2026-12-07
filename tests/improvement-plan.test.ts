import { describe, expect, it } from "vitest";
import { buildImprovementPlan } from "@/lib/metrics/improvement-plan";
import type { RealMetrics } from "@/lib/metrics/real-metrics";

const base: RealMetrics = {
  hasData: true,
  checksTotal: 10,
  resultsTotal: 10,
  mentionedTotal: 4,
  visibilityScore: 40,
  avgPosition: 4,
  positivePct: 60,
  neutralPct: 30,
  negativePct: 10,
  engineBreakdown: [{ id: "chatgpt", label: "ChatGPT", visibility: 40, mentions: 4, sampleSize: 10, avgPosition: 4, sentiment: null }],
  shareOfVoice: [
    { name: "Rival", pct: 60, sentiment: null },
    { name: "Acme", pct: 40, sentiment: null },
  ],
  trend: [],
  citationLeaderboard: [{ domain: "g2.com", citations: 5, pct: 50 }],
  ownDomainPct: 2,
  promptMetrics: [
    { id: "p1", text: "best crm", visibility: 0, avgPosition: null, sentiment: null, hits: 0, outOf: 5 },
    { id: "p2", text: "crm for startups", visibility: 80, avgPosition: 2, sentiment: null, hits: 4, outOf: 5 },
  ],
};
const input = { brandName: "Acme", domain: "acme.com", metrics: base, competitorCount: 2 };

describe("buildImprovementPlan", () => {
  it("returns nothing before there is analysed data", () => {
    expect(buildImprovementPlan({ ...input, metrics: { ...base, hasData: false } })).toBeNull();
  });

  it("says who is ahead and lists steps and things to avoid when behind", () => {
    const p = buildImprovementPlan(input)!;
    expect(p.tone).toBe("behind");
    expect(p.headline).toContain("#2");
    expect(p.detail).toContain("Rival");
    expect(p.steps[0].title).toContain("best crm");
    expect(p.steps[0].href).toBe("/prompts/p1");
    expect(p.steps[0].metric).toEqual({ label: "Mentioned on this question", from: "0%", to: "100%" });
    expect(p.steps[0].lift).toBe("up to +50 pts overall");
    expect(p.steps.every((s) => s.actions.length > 0 && s.effect)).toBe(true);
    expect(p.steps.length).toBeLessThanOrEqual(4);
    expect(p.avoid.length).toBeGreaterThan(0);
  });

  it("gives different advice for different kinds of question, using who AI named instead", () => {
    const metrics = {
      ...base,
      promptMetrics: [
        { id: "a", text: "What's the cost of startup platforms in India?", visibility: 0, avgPosition: null, sentiment: null, hits: 0, outOf: 2 },
        { id: "b", text: "Best startup founder networks in India", visibility: 0, avgPosition: null, sentiment: null, hits: 0, outOf: 2 },
      ],
    } as RealMetrics;
    const p = buildImprovementPlan({ ...input, metrics, evidence: { a: { competitors: [{ name: "Rival", mentions: 2 }], citedDomains: [{ domain: "g2.com", count: 3 }] }, b: { competitors: [], citedDomains: [] } } })!;
    const [pricing, best] = p.steps;
    expect(pricing.actions.join(" ")).toContain("prices");
    expect(pricing.actions[0]).toContain("Rival (2x)");
    expect(pricing.actions.join(" ")).toContain("g2.com");
    expect(best.actions.join(" ")).toContain("best options");
    expect(pricing.actions.join(" ")).not.toEqual(best.actions.join(" "));
    expect(pricing.effect).not.toEqual(best.effect);
  });

  it("treats a brand that is never named as absent", () => {
    const p = buildImprovementPlan({ ...input, metrics: { ...base, visibilityScore: 0, mentionedTotal: 0, shareOfVoice: [{ name: "Rival", pct: 100, sentiment: null }] } })!;
    expect(p.tone).toBe("absent");
  });

  it("recognises the leader", () => {
    const p = buildImprovementPlan({ ...input, metrics: { ...base, shareOfVoice: [{ name: "Acme", pct: 70, sentiment: null }, { name: "Rival", pct: 30, sentiment: null }] } })!;
    expect(p.tone).toBe("top");
  });
});

import { describe, expect, it } from "vitest";
import { freshnessFactor, priorityScore, INTENT_WEIGHT, PRIORITY_EXPLAINER, type PriorityInput } from "@/lib/metrics/priority-score";

const NOW = new Date("2026-09-26T12:00:00Z");
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86_400_000).toISOString();

const base: PriorityInput = {
  intent: "commercial",
  answers: 10,
  ownMentionRate: 0,
  competitorShare: 1,
  distinctSources: 8,
  lastRunAt: daysAgo(1),
  now: NOW,
};

describe("priorityScore", () => {
  it("is null with no answers", () => {
    expect(priorityScore({ ...base, answers: 0 })).toEqual({ score: null, parts: [] });
  });

  it("the parts add up to the score and the maximums to 100", () => {
    const r = priorityScore(base);
    expect(r.parts.reduce((s, p) => s + p.max, 0)).toBe(100);
    expect(r.score).toBe(Math.round(r.parts.reduce((s, p) => s + p.points, 0)));
  });

  it("scores 100 for the worst case: buying intent, competitors everywhere, brand absent, many sources, fresh", () => {
    expect(priorityScore({ ...base, intent: "transactional" }).score).toBe(100);
  });

  it("ranks a prompt where competitors are named and you are not above one you already win", () => {
    const gap = priorityScore({ ...base, ownMentionRate: 0 }).score!;
    const winning = priorityScore({ ...base, ownMentionRate: 1 }).score!;
    expect(gap).toBeGreaterThan(winning);
  });

  it("the gap part is zero when the brand is always mentioned", () => {
    const r = priorityScore({ ...base, ownMentionRate: 1 });
    expect(r.parts.find((p) => p.key === "gap")!.points).toBe(0);
  });

  it("no competitors named means no gap", () => {
    const r = priorityScore({ ...base, competitorShare: 0 });
    expect(r.parts.find((p) => p.key === "gap")!.points).toBe(0);
    expect(r.parts.find((p) => p.key === "competitors")!.points).toBe(0);
  });

  it("weights intent: transactional above informational, unlabelled in between", () => {
    const t = priorityScore({ ...base, intent: "transactional" }).score!;
    const n = priorityScore({ ...base, intent: null }).score!;
    const i = priorityScore({ ...base, intent: "informational" }).score!;
    expect(t).toBeGreaterThan(n);
    expect(n).toBeGreaterThan(i);
    expect(INTENT_WEIGHT.transactional).toBe(1);
  });

  it("more distinct sources score higher, capped at eight", () => {
    const few = priorityScore({ ...base, distinctSources: 2 }).score!;
    const eight = priorityScore({ ...base, distinctSources: 8 }).score!;
    const twenty = priorityScore({ ...base, distinctSources: 20 }).score!;
    expect(eight).toBeGreaterThan(few);
    expect(twenty).toBe(eight);
  });

  it("leaves unmeasured parts out and rescales instead of scoring them as zero", () => {
    const r = priorityScore({ ...base, competitorShare: null, distinctSources: null });
    expect(r.parts.map((p) => p.key).sort()).toEqual(["freshness", "intent"]);
    expect(r.parts.reduce((s, p) => s + p.max, 0)).toBe(35);
    expect(r.score).toBeGreaterThan(80);
  });

  it("clamps out-of-range inputs", () => {
    const r = priorityScore({ ...base, competitorShare: 4, ownMentionRate: -2, distinctSources: 1000 });
    expect(r.score).toBeLessThanOrEqual(100);
    expect(r.score).toBeGreaterThanOrEqual(0);
  });

  it("never describes itself as search volume", () => {
    expect(PRIORITY_EXPLAINER).toMatch(/not search volume/i);
  });
});

describe("freshnessFactor", () => {
  it("is 1 within a week, 0 after two months, linear between, 0 with no run", () => {
    expect(freshnessFactor(daysAgo(0), NOW)).toBe(1);
    expect(freshnessFactor(daysAgo(7), NOW)).toBe(1);
    expect(freshnessFactor(daysAgo(60), NOW)).toBe(0);
    expect(freshnessFactor(daysAgo(200), NOW)).toBe(0);
    expect(freshnessFactor(daysAgo(33.5), NOW)).toBeCloseTo(0.5, 1);
    expect(freshnessFactor(null, NOW)).toBe(0);
    expect(freshnessFactor("garbage", NOW)).toBe(0);
  });
});

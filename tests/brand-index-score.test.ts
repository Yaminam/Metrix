import { describe, expect, it } from "vitest";
import { middleOfPack, scoreChange, scoreMonth } from "@/lib/brand-index/score";
import { indexSpendBlock, matchMentions, NICHE_MONTH_CAP_USD } from "@/server/brand-index/runner";

const AIS = ["chatgpt", "gemini"] as const;

describe("scoreMonth", () => {
  it("scores the share of answers naming each brand, once per answer", () => {
    const scores = scoreMonth(
      [
        { ai: "chatgpt", brandIds: ["a", "b", "a"] },
        { ai: "chatgpt", brandIds: ["a"] },
        { ai: "gemini", brandIds: ["b"] },
        { ai: "gemini", brandIds: [] },
      ],
      AIS,
    );
    expect(scores).toEqual([
      { brandId: "a", rank: 1, score: 50, byAi: { chatgpt: 100, gemini: 0 } },
      { brandId: "b", rank: 1, score: 50, byAi: { chatgpt: 50, gemini: 50 } },
    ]);
  });

  it("gives tied brands the same rank and skips the next", () => {
    const ranks = scoreMonth(
      [
        { ai: "chatgpt", brandIds: ["a", "b", "c"] },
        { ai: "gemini", brandIds: ["a", "b"] },
      ],
      AIS,
    ).map((s) => [s.brandId, s.rank]);
    expect(ranks).toEqual([["a", 1], ["b", 1], ["c", 3]]);
  });

  it("returns nothing for a month with no answers", () => {
    expect(scoreMonth([], AIS)).toEqual([]);
  });
});

describe("scoreChange", () => {
  it("is score points vs last month", () => {
    expect(scoreChange(18, 15, true)).toBe(3);
  });
  it("is null without a previous month or when the questions changed", () => {
    expect(scoreChange(18, null, true)).toBeNull();
    expect(scoreChange(18, 15, false)).toBeNull();
  });
});

describe("middleOfPack", () => {
  it("is the median of the top 10, ignoring the long tail", () => {
    expect(middleOfPack([62, 48, 41, 37, 33, 29, 24, 21, 18, 15, 12, 9])).toBe(31);
    expect(middleOfPack([62, 48, 41, 37, 33, 29, 24, 21, 18, 15, 1, 1, 1, 1, 1])).toBe(31);
  });
  it("handles short lists", () => {
    expect(middleOfPack([55, 46, 39])).toBe(46);
    expect(middleOfPack([])).toBe(0);
  });
});

describe("matchMentions", () => {
  const brands = [
    { id: "zoho", name: "Zoho CRM", aliases: ["Zoho"], domain: "zoho.com" },
    { id: "bigin", name: "Bigin", aliases: ["Bigin by Zoho", "Zoho Bigin"], domain: "bigin.com" },
    { id: "lsq", name: "LeadSquared", aliases: [], domain: "leadsquared.com" },
  ];
  const m = (name: string, domain: string | null = null) => ({ name, domain, position: null, sentiment: null, mentions: 1, snippet: null, isOwn: false });

  it("matches names and aliases, keeps unknown brands unmatched, orders by first appearance", () => {
    const text = "Try Zoho Bigin for tiny teams, LeadSquared for high volume, or Kylas. Zoho is popular too.";
    expect(matchMentions(text, [m("LeadSquared"), m("Zoho Bigin"), m("Kylas"), m("Zoho")], brands)).toEqual([
      { brandId: "bigin", rawName: "Zoho Bigin", position: 1 },
      { brandId: "lsq", rawName: "LeadSquared", position: 2 },
      { brandId: null, rawName: "Kylas", position: 3 },
      { brandId: "zoho", rawName: "Zoho", position: 4 },
    ]);
  });

  it("drops names marked not a brand, whatever their casing, but never a listed brand", () => {
    const text = "Use LeadSquared with Razorpay Pvt Ltd for payments and Tally for accounts.";
    const ignored = new Set(["razorpay", "tally", "leadsquared"]);
    expect(matchMentions(text, [m("LeadSquared"), m("Razorpay Pvt Ltd"), m("TALLY")], brands, ignored)).toEqual([{ brandId: "lsq", rawName: "LeadSquared", position: 1 }]);
  });

  it("adds a listed brand the analysis missed and counts each brand once", () => {
    const text = "LeadSquared and leadsquared.com, plus Zoho CRM.";
    expect(matchMentions(text, [m("LeadSquared"), m("Leadsquared Inc", "leadsquared.com")], brands)).toEqual([
      { brandId: "lsq", rawName: "LeadSquared", position: 1 },
      { brandId: "zoho", rawName: "Zoho CRM", position: 2 },
    ]);
  });
});

describe("indexSpendBlock", () => {
  it("lets a batch start under every limit", () => {
    expect(indexSpendBlock({ ok: true }, 2.59)).toBeNull();
  });
  it("stops when spend is paused, capped or near the cap", () => {
    expect(indexSpendBlock({ ok: false, reason: "paused" }, 0)).toMatch(/paused/);
    expect(indexSpendBlock({ ok: false, reason: "cap" }, 0)).toMatch(/cap is reached/);
    expect(indexSpendBlock({ ok: false, reason: "soft_cap" }, 0)).toMatch(/90%/);
  });
  it("stops a niche at its monthly cap", () => {
    expect(indexSpendBlock({ ok: true }, NICHE_MONTH_CAP_USD - 0.01)).toBeNull();
    expect(indexSpendBlock({ ok: true }, NICHE_MONTH_CAP_USD)).toMatch(/\$6 for the month/);
  });
});

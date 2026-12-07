import { describe, expect, it } from "vitest";
import { buildRanking, sentimentScore, sentimentWord, type RankingRaw } from "@/lib/metrics/ranking";
import { filterHref, parseDays, parseEngine, pct, periodLabel, faviconUrl } from "@/lib/metrics/insight-filters";

const base: RankingRaw = {
  brand_id: "b1", name: "Acme", domain: "acme.com", kind: "own",
  total_answers: "40", answers_mentioned: "20", mentions: "30", total_mentions: "120",
  avg_position: "1.456", positive: "6", neutral: "2", negative: "2",
  prev_total_answers: "40", prev_answers_mentioned: "10", prev_mentions: "10", prev_total_mentions: "100",
};

describe("sentimentScore", () => {
  it("weights positive 100, neutral 50, negative 0", () => {
    expect(sentimentScore(6, 2, 2)).toBe(70);
    expect(sentimentScore(0, 0, 4)).toBe(0);
    expect(sentimentScore(3, 0, 0)).toBe(100);
  });
  it("is null without data", () => {
    expect(sentimentScore(0, 0, 0)).toBeNull();
    expect(sentimentWord(null)).toBe("No data");
  });
  it("labels bands", () => {
    expect(sentimentWord(80)).toBe("Positive");
    expect(sentimentWord(50)).toBe("Neutral");
    expect(sentimentWord(10)).toBe("Negative");
  });
});

describe("buildRanking", () => {
  it("computes visibility, share of voice, position and trend and ranks by visibility", () => {
    const other: RankingRaw = { ...base, brand_id: "b2", name: "Rival", kind: "competitor", answers_mentioned: "30", mentions: "60", avg_position: null, positive: "0", neutral: "0", negative: "0", prev_answers_mentioned: "36" };
    const rows = buildRanking([base, other]);
    expect(rows.map((r) => r.name)).toEqual(["Rival", "Acme"]);
    expect(rows[0]).toMatchObject({ rank: 1, visibilityPct: 75, shareOfVoicePct: 50, avgPosition: null, sentimentScore: null, trendPts: -15 });
    expect(rows[1]).toMatchObject({ rank: 2, visibilityPct: 50, shareOfVoicePct: 25, avgPosition: 1.5, sentimentScore: 70, trendPts: 25 });
  });
  it("has no trend without a previous period", () => {
    const rows = buildRanking([{ ...base, prev_total_answers: 0, prev_answers_mentioned: 0 }]);
    expect(rows[0].trendPts).toBeNull();
  });
  it("breaks ties by share of voice then name", () => {
    const a = { ...base, brand_id: "a", name: "Beta", mentions: 10 };
    const b = { ...base, brand_id: "b", name: "Alpha", mentions: 10 };
    expect(buildRanking([a, b]).map((r) => r.name)).toEqual(["Alpha", "Beta"]);
  });
});

describe("insight filters", () => {
  it("parses period", () => {
    expect(parseDays("7")).toBe(7);
    expect(parseDays("all")).toBeNull();
    expect(parseDays("bogus")).toBe(30);
    expect(parseDays(undefined)).toBe(30);
    expect(periodLabel(null)).toBe("All time");
  });
  it("parses engine", () => {
    expect(parseEngine("chatgpt")).toBe("chatgpt");
    expect(parseEngine("nope")).toBeNull();
    expect(parseEngine(undefined)).toBeNull();
  });
  it("builds hrefs and drops empty or all values", () => {
    expect(filterHref({ days: "7", engine: "gemini" }, { engine: "all" })).toBe("?days=7");
    expect(filterHref({}, { page: undefined })).toBe("?");
    expect(filterHref({ days: "7" }, { tab: "gap" })).toBe("?days=7&tab=gap");
  });
  it("computes percentages safely", () => {
    expect(pct(1, 0)).toBe(0);
    expect(pct(1, 3, 1)).toBe(33.3);
  });
  it("builds a favicon url", () => {
    expect(faviconUrl("acme.com")).toBe("https://www.google.com/s2/favicons?domain=acme.com&sz=64");
  });
});

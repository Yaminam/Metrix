import { describe, expect, it } from "vitest";
import { crawlVsCite, ownPath } from "@/lib/botlogs/crawl-vs-cite";
import { errorRate, fillDays, parseBotSummary, trendPercent } from "@/lib/botlogs/summary";

describe("ownPath", () => {
  it("maps own-domain URLs to bare paths and ignores others", () => {
    expect(ownPath("https://www.example.com/pricing/?utm=1", ["example.com"])).toBe("/pricing");
    expect(ownPath("https://blog.example.com/a", ["example.com"])).toBe("/a");
    expect(ownPath("https://example.com", ["example.com"])).toBe("/");
    expect(ownPath("https://notexample.com/a", ["example.com"])).toBeNull();
    expect(ownPath("https://example.com.evil.io/a", ["example.com"])).toBeNull();
    expect(ownPath("not a url", ["example.com"])).toBeNull();
  });
});

describe("crawlVsCite", () => {
  const crawled = [
    { path: "/pricing", hits: 30 },
    { path: "/blog/a", hits: 10 },
    { path: "/about", hits: 4 },
    { path: "(other)", hits: 99 },
  ];
  const cited = [
    { url: "https://example.com/pricing", domain: "example.com" },
    { url: "https://example.com/pricing", domain: "example.com" },
    { url: "https://example.com/guide", domain: "example.com" },
    { url: "https://other.com/x", domain: "other.com" },
  ];

  it("splits into cited-not-crawled, crawled-not-cited and both", () => {
    const r = crawlVsCite(crawled, cited, ["example.com"]);
    expect(r?.both).toEqual([{ path: "/pricing", hits: 30, citations: 2 }]);
    expect(r?.citedNotCrawled).toEqual([{ path: "/guide", citations: 1 }]);
    expect(r?.crawledNotCited.map((x) => x.path)).toEqual(["/blog/a", "/about"]);
  });

  it("skips gracefully when data is missing", () => {
    expect(crawlVsCite([], cited, ["example.com"])).toBeNull();
    expect(crawlVsCite(crawled, cited, [])).toBeNull();
    expect(crawlVsCite(crawled, [], ["example.com"])?.both).toEqual([]);
  });

  it("respects the limit", () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ path: `/p${i}`, hits: 40 - i }));
    expect(crawlVsCite(many, [], ["example.com"], 5)?.crawledNotCited).toHaveLength(5);
  });
});

describe("summary helpers", () => {
  it("parses a summary and treats the empty marker as no data", () => {
    expect(parseBotSummary(null)).toBeNull();
    expect(parseBotSummary({ empty: true })).toBeNull();
    const s = parseBotSummary({
      empty: false,
      period_from: "2026-09-01",
      period_to: "2026-09-10",
      days: 30,
      totals: { hits: "20", bots: 2, paths: 2, error_hits: 8 },
      by_bot: [{ bot: "GPTBot", category: "training", hits: 18, error_hits: 8, last_day: "2026-09-10", prev_hits: 9 }, { bot: "X", category: "weird", hits: 1 }],
      by_day: [{ day: "2026-09-10", hits: 20 }],
      by_category: [],
      top_paths: [{ path: "/", hits: 10, s2: 10 }],
      erroring_paths: [],
      crawled_paths: ["/", 5],
      uploads: 1,
    });
    expect(s?.totals).toEqual({ hits: 20, bots: 2, paths: 2, errorHits: 8 });
    expect(s?.byBot[1].category).toBe("other-ai");
    expect(s?.crawledPaths).toEqual([{ path: "/", hits: 0 }]);
  });

  it("computes rates and trends safely", () => {
    expect(errorRate(8, 20)).toBe(40);
    expect(errorRate(0, 0)).toBe(0);
    expect(trendPercent(18, 9)).toBe(100);
    expect(trendPercent(5, 0)).toBeNull();
    expect(trendPercent(0, 10)).toBe(-100);
  });

  it("fills empty days for the chart", () => {
    const out = fillDays([{ day: "2026-09-01", hits: 3 }, { day: "2026-09-03", hits: 1 }], "2026-09-01", "2026-09-03");
    expect(out).toEqual([{ day: "2026-09-01", hits: 3 }, { day: "2026-09-02", hits: 0 }, { day: "2026-09-03", hits: 1 }]);
    expect(fillDays([{ day: "2026-09-01", hits: 3 }], null, null)).toHaveLength(1);
  });
});

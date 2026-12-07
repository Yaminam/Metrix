import { describe, expect, it } from "vitest";
import { buildImprovements } from "@/lib/improvements/catalog";
import type { RealMetrics } from "@/lib/metrics/real-metrics";
import type { ReadinessReport } from "@/server/readiness/check";

const metrics = {
  hasData: true, checksTotal: 10, resultsTotal: 10, mentionedTotal: 4, visibilityScore: 40, avgPosition: 4,
  positivePct: 60, neutralPct: 30, negativePct: 10,
  engineBreakdown: [], shareOfVoice: [{ name: "Acme", pct: 40, sentiment: null }], trend: [], citationLeaderboard: [], ownDomainPct: 2,
  promptMetrics: [{ id: "p1", text: "best crm", visibility: 0, avgPosition: null, sentiment: null, hits: 0, outOf: 5 }],
} as unknown as RealMetrics;

const report = {
  domain: "acme.com", score: 70, grade: "Decent", crawlers: [],
  checks: [
    { id: "robots", group: "Access", label: "robots.txt allows AI crawlers", status: "fail", points: 0, max: 10, detail: "GPTBot is blocked.", fix: "Remove the Disallow rule for GPTBot." },
    { id: "sitemap", group: "Discovery", label: "Sitemap found", status: "pass", points: 5, max: 5, detail: "Found." },
  ],
} as unknown as ReadinessReport;

const input = { brandName: "Acme", domain: "acme.com", metrics, competitorCount: 1 };

describe("buildImprovements", () => {
  it("merges scan results, the brand's own checks and best practices, to-do items first", () => {
    const list = buildImprovements({ ...input, readiness: report });
    const sources = new Set(list.map((i) => i.source));
    expect(sources).toEqual(new Set(["Readiness scan", "Your checks", "Best practice"]));
    const firstReview = list.findIndex((i) => i.status === "review");
    const lastTodo = list.map((i) => i.status).lastIndexOf("todo");
    expect(lastTodo).toBeLessThan(firstReview);
    expect(list.at(-1)?.status).toBe("done");
    expect(list[0].priority).toBe("high");
  });

  it("turns scan failures into fixes and passes into 'already good'", () => {
    const list = buildImprovements({ ...input, readiness: report });
    expect(list.find((i) => i.id === "readiness-robots")).toMatchObject({ status: "todo", priority: "high", steps: ["Remove the Disallow rule for GPTBot."] });
    expect(list.find((i) => i.id === "readiness-sitemap")).toMatchObject({ status: "done" });
  });

  it("asks for a scan when none exists, and has unique ids", () => {
    const list = buildImprovements({ ...input, readiness: null });
    expect(list.find((i) => i.id === "readiness-run")).toMatchObject({ status: "todo", href: "/readiness" });
    expect(new Set(list.map((i) => i.id)).size).toBe(list.length);
  });
});

import { describe, expect, it } from "vitest";
import { buildStrengths, strengthCounts, strengthScore, strengthsAllowed, type StrengthsInput } from "@/lib/metrics/strengths";
import type { RealMetrics } from "@/lib/metrics/real-metrics";
import type { RankingRow } from "@/lib/metrics/ranking";
import type { ReadinessReport } from "@/server/readiness/check";

const metrics = (over: Partial<RealMetrics> = {}): RealMetrics => ({
  hasData: true,
  checksTotal: 40,
  resultsTotal: 40,
  mentionedTotal: 24,
  visibilityScore: 60,
  avgPosition: 1.6,
  positivePct: 70,
  neutralPct: 25,
  negativePct: 5,
  engineBreakdown: [
    { id: "chatgpt", label: "ChatGPT", visibility: 70, mentions: 14, sampleSize: 20, avgPosition: 1.4, sentiment: "positive" },
    { id: "gemini", label: "Gemini", visibility: 30, mentions: 6, sampleSize: 20, avgPosition: 2.5, sentiment: "neutral" },
  ],
  shareOfVoice: [],
  trend: [],
  citationLeaderboard: [],
  ownDomainPct: 30,
  promptMetrics: [
    { id: "p1", text: "Best running shoes", visibility: 80, avgPosition: 1, sentiment: "positive", hits: 4, outOf: 5 },
    { id: "p2", text: "Cheap trainers", visibility: 20, avgPosition: 3, sentiment: "neutral", hits: 1, outOf: 5 },
  ],
  ...over,
});

const row = (over: Partial<RankingRow>): RankingRow => ({
  rank: 1, brandId: "b", name: "Acme", domain: "acme.com", kind: "own", visibilityPct: 60, shareOfVoicePct: 35, avgPosition: 1.6, sentimentScore: 80, trendPts: 5, mentions: 24, ...over,
});

const readiness = (over: Partial<ReadinessReport> = {}): ReadinessReport => ({
  domain: "acme.com",
  score: 82,
  grade: "Strong",
  checks: [
    { id: "sitemap", group: "Discovery", label: "Sitemap found", status: "pass", points: 5, max: 5, detail: "sitemap.xml lists 120 URLs" },
    { id: "schema", group: "Structured data", label: "Organization schema", status: "fail", points: 0, max: 5, detail: "Missing" },
  ],
  crawlers: [
    { agent: "GPTBot", label: "GPTBot (OpenAI)", status: "allowed" },
    { agent: "ClaudeBot", label: "ClaudeBot (Anthropic)", status: "blocked" },
  ],
  ...over,
});

const input = (over: Partial<StrengthsInput> = {}): StrengthsInput => ({
  brandName: "Acme",
  metrics: metrics(),
  ranking: [row({}), row({ rank: 2, brandId: "c", name: "Rival", kind: "competitor", visibilityPct: 40 })],
  readiness: readiness(),
  visibility: { current: 60, previous: 52 },
  mentionSources: [{ domain: "acme.com", citations: 9 }, { domain: "reddit.com", citations: 4 }, { domain: "wikipedia.org", citations: 2 }],
  setup: { hasDomain: true, hasCategory: true, hasDescription: true, aliases: 1, prompts: 12, engines: 5, competitors: 3 },
  windowDays: 30,
  ...over,
});

const byId = (i: StrengthsInput) => Object.fromEntries(buildStrengths(i).map((s) => [s.id, s]));

describe("strengths scorecard", () => {
  it("marks what a well-placed brand already does well as strong", () => {
    const s = byId(input());
    for (const id of ["visibility", "engines", "ranking", "sentiment", "position", "prompts", "mention-sources", "own-site", "readiness", "momentum", "profile", "coverage", "competitors"]) {
      expect(s[id]?.status, id).toBe("strong");
    }
    expect(s.crawlers.status).toBe("building");
  });

  it("always lists every area, with what it means and how it is measured", () => {
    for (const s of buildStrengths(input())) {
      expect(s.meaning.length).toBeGreaterThan(20);
      expect(s.measure.length).toBeGreaterThan(10);
      expect(s.verdict.length).toBeGreaterThan(5);
    }
  });

  it("explains an unmentioned new brand plainly instead of inventing strengths", () => {
    const fresh = input({
      metrics: metrics({ resultsTotal: 5, checksTotal: 5, mentionedTotal: 0, visibilityScore: 0, avgPosition: null, positivePct: 0, negativePct: 0, ownDomainPct: 0,
        engineBreakdown: [{ id: "perplexity", label: "Perplexity", visibility: 0, mentions: 0, sampleSize: 5, avgPosition: null, sentiment: null }],
        promptMetrics: [{ id: "p", text: "Best services in India", visibility: 0, avgPosition: null, sentiment: null, hits: 0, outOf: 1 }] }),
      ranking: [row({ rank: 1, name: "Accenture", kind: "discovered", visibilityPct: 40 })],
      readiness: null,
      visibility: { current: 0, previous: null },
      mentionSources: [],
      setup: { hasDomain: true, hasCategory: true, hasDescription: false, aliases: 0, prompts: 5, engines: 5, competitors: 0 },
    });
    const s = byId(fresh);
    expect(strengthCounts(buildStrengths(fresh)).strong).toBe(0);
    expect(s.visibility.status).toBe("not-yet");
    expect(s.visibility.verdict).toMatch(/None of the 5 answers named Acme/);
    expect(s.ranking.verdict).toMatch(/1 other brand/);
    expect(s.sentiment.status).toBe("not-checked");
    expect(s.readiness.status).toBe("not-checked");
    expect(s["mention-sources"].status).toBe("not-yet");
    expect(s.momentum).toBeUndefined();
    expect(s.visibility.tip).toBeTruthy();
  });

  it("only counts sources from answers that named the brand", () => {
    expect(byId(input({ mentionSources: [] }))["mention-sources"].status).toBe("not-yet");
  });

  it("never lists failed readiness checks as passes", () => {
    const items = byId(input()).readiness.items?.map((i) => i.label) ?? [];
    expect(items).toEqual(["Sitemap found"]);
  });

  it("scores strong areas fully and getting-there half, ignoring areas with no data", () => {
    expect(strengthScore([])).toBeNull();
    const list = buildStrengths(input());
    expect(strengthScore(list)).toBeGreaterThan(80);
    expect(strengthScore(list.map((s) => ({ ...s, status: "building" as const })))).toBe(50);
  });

  it("is on plans with Competitor Strength of 1 or more", () => {
    expect(["trial", "starter"].map(strengthsAllowed)).toEqual([false, false]);
    expect(["pro", "advanced", "agency"].map(strengthsAllowed)).toEqual([true, true, true]);
    expect(strengthsAllowed(null)).toBe(false);
  });
});

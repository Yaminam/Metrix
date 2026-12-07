// Fictional sample data for the development-only report previews. "Northwind Running" and its
// competitors are made-up brands; no real trademarks appear in screenshots.
import type { DashboardReportData } from "@/server/reports/dashboard-report";
import type { PromptDetailMetrics } from "@/lib/metrics/prompt-detail";
import type { SnapshotData } from "@/lib/reports/snapshot";

const days = Array.from({ length: 30 }, (_, i) => new Date(Date.UTC(2026, 10, 8 + i)).toISOString().slice(0, 10));
const wave = (base: number, amp: number, phase: number, lift: number) =>
  days.map((_, i) => Math.max(0, Math.min(100, Math.round(base + amp * Math.sin(i / 4 + phase) + (lift * i) / days.length))));

const promptMetrics: PromptDetailMetrics = {
  runsCount: 18,
  sampleSize: 18,
  visibilityScore: 71,
  detectionRate: 67,
  top3Rate: 56,
  avgPosition: 2.1,
  totalMentions: 12,
  trend: days.map((date, i) => ({ date, value: Math.round(48 + 20 * (i / days.length) + 6 * Math.sin(i / 3)) })),
  perEngine: [
    { id: "chatgpt", label: "ChatGPT", colorVar: "var(--color-engine-chatgpt)", visibility: 83, sampleSize: 6 },
    { id: "gemini", label: "Gemini", colorVar: "var(--color-engine-gemini)", visibility: 67, sampleSize: 6 },
    { id: "perplexity", label: "Perplexity", colorVar: "var(--color-engine-perplexity)", visibility: 50, sampleSize: 6 },
  ],
  competitors: [
    { name: "Pacer Athletics", mentions: 15 },
    { name: "Summit Stride", mentions: 9 },
    { name: "Harbor Sport", mentions: 4 },
  ],
  citedDomains: [
    { domain: "stridereview.com", count: 7 },
    { domain: "runjournal.net", count: 5 },
    { domain: "northwindrunning.com", count: 3 },
  ],
  runs: [
    {
      id: "r1",
      engineId: "chatgpt",
      runAt: "2026-12-06T09:00:00Z",
      mentioned: true,
      position: 2,
      sentiment: "positive",
      rawText:
        "For marathon training, most runners want a cushioned, durable daily trainer.\n\n1. **Pacer Athletics Glide 9**: a soft, cushioned ride for long miles.\n2. **Northwind Running Tempo Pro**: a strong pick for long training days, with a stable platform and a lively foam.\n3. **Summit Stride Ridge**: a budget option that holds up well.",
      citations: [{ url: "https://stridereview.com/best-marathon-shoes" }, { url: "https://runjournal.net/long-run-shoes" }],
    },
    {
      id: "r2",
      engineId: "perplexity",
      runAt: "2026-12-05T09:00:00Z",
      mentioned: false,
      position: null,
      sentiment: null,
      rawText:
        "Popular marathon training shoes this season include the Pacer Athletics Glide 9 and the Summit Stride Ridge. Reviewers at Stride Review rate the Glide for comfort over 30 km.",
      citations: [{ url: "https://stridereview.com/best-marathon-shoes" }],
    },
  ],
};

export const SAMPLE_REPORT: DashboardReportData = {
  hasData: true,
  windowDays: 30,
  visibilityScore: 64,
  detectionRate: 64,
  top3Rate: 48,
  avgPosition: 2.4,
  totalMentions: 128,
  checksTotal: 200,
  resultsTotal: 200,
  activePromptsCount: 20,
  ownDomainPct: 12,
  sentiment: { positivePct: 71, neutralPct: 24, negativePct: 5 },
  engineBreakdown: [
    { id: "chatgpt", label: "ChatGPT", visibility: 78, mentions: 31, sampleSize: 40, avgPosition: 1.9, sentiment: "positive" },
    { id: "gemini", label: "Gemini", visibility: 70, mentions: 28, sampleSize: 40, avgPosition: 2.2, sentiment: "positive" },
    { id: "claude", label: "Claude", visibility: 62, mentions: 25, sampleSize: 40, avgPosition: 2.6, sentiment: "neutral" },
    { id: "perplexity", label: "Perplexity", visibility: 55, mentions: 22, sampleSize: 40, avgPosition: 2.8, sentiment: "positive" },
    { id: "grok", label: "Grok", visibility: 55, mentions: 22, sampleSize: 40, avgPosition: 3.1, sentiment: "neutral" },
  ],
  shareOfVoice: [
    { name: "Pacer Athletics", pct: 34 },
    { name: "Northwind Running", pct: 29 },
    { name: "Summit Stride", pct: 21 },
    { name: "Harbor Sport", pct: 16 },
  ],
  trend: {
    dates: days,
    byEngine: [
      { id: "chatgpt", label: "ChatGPT", color: "var(--color-engine-chatgpt)", values: wave(66, 6, 0, 14) },
      { id: "gemini", label: "Gemini", color: "var(--color-engine-gemini)", values: wave(60, 5, 1.4, 12) },
      { id: "claude", label: "Claude", color: "var(--color-engine-claude)", values: wave(54, 6, 2.2, 10) },
      { id: "perplexity", label: "Perplexity", color: "var(--color-engine-perplexity)", values: wave(46, 7, 3.1, 12) },
      { id: "grok", label: "Grok", color: "var(--color-engine-grok)", values: wave(48, 5, 4.4, 8) },
    ],
  },
  citationLeaderboard: [
    { domain: "stridereview.com", citations: 46, pct: 23 },
    { domain: "runjournal.net", citations: 31, pct: 16 },
    { domain: "northwindrunning.com", citations: 24, pct: 12 },
    { domain: "trailtalk.org", citations: 18, pct: 9 },
    { domain: "reddit.com", citations: 15, pct: 8 },
  ],
  promptMetrics: [
    { id: "p1", text: "What are the best running shoes for marathon training?", visibility: 80, hits: 8, outOf: 10 },
    { id: "p2", text: "Which running shoes have good cushioning for long runs?", visibility: 40, hits: 4, outOf: 10 },
    { id: "p3", text: "Northwind Running vs Pacer Athletics: which is better?", visibility: 100, hits: 10, outOf: 10 },
    { id: "p4", text: "Best trail running shoes under $150", visibility: 30, hits: 3, outOf: 10 },
  ],
  opportunities: [
    {
      promptText: "Which running shoes have good cushioning for long runs?",
      brandMentionRate: 40,
      topCompetitorName: "Pacer Athletics",
      topCompetitorRate: 90,
      gap: 50,
      analysis: {
        summary: "Pacer is named in most cushioning answers.",
        likelyReason: "Answers lean on Stride Review's cushioning roundup, which covers Pacer Athletics in depth and lists Northwind only once.",
        recommendedAction: "Publish a cushioning comparison page with lab data, and pitch the Tempo Pro to Stride Review's next long-run roundup.",
      },
    },
    {
      promptText: "Best trail running shoes under $150",
      brandMentionRate: 30,
      topCompetitorName: "Summit Stride",
      topCompetitorRate: 70,
      gap: 40,
      analysis: null,
    },
  ],
  improvementPlan: {
    summary: "Northwind is strong on direct comparisons but missing from comfort-led questions, where answers cite two review sites.",
    actions: [
      "Add a cushioning and long-run comfort section to the Tempo Pro product page, with measured stack height and foam data.",
      "Get the Tempo Pro into Stride Review's and Run Journal's long-run shoe roundups.",
      "Publish a trail range price guide so 'under $150' answers have a Northwind source to cite.",
    ],
  },
  promptDetails: [{ id: "p1", text: "What are the best running shoes for marathon training?", metrics: promptMetrics }],
  promptDetailsTotalActive: 20,
};

export const SAMPLE_PROMPT = promptMetrics;

export const SAMPLE_SNAPSHOT: SnapshotData = {
  version: 1,
  brand: "Northwind Running",
  period: { start: "2026-11-01", end: "2026-11-30", label: "November 2026" },
  answers: { current: 200, previous: 180 },
  visibility: { current: 64, previous: 52, delta: 12 },
  avgPosition: { current: 2.4, previous: 2.9 },
  shareOfVoice: [
    { name: "Pacer Athletics", pct: 34, isBrand: false },
    { name: "Northwind Running", pct: 29, isBrand: true },
    { name: "Summit Stride", pct: 21, isBrand: false },
    { name: "Harbor Sport", pct: 16, isBrand: false },
  ],
  sources: {
    top: [
      { domain: "stridereview.com", count: 46 },
      { domain: "runjournal.net", count: 31 },
      { domain: "northwindrunning.com", count: 24 },
    ],
    gained: ["trailtalk.org"],
    lost: ["shoefinder.io"],
  },
  prompts: {
    won: [{ text: "What are the best running shoes for marathon training?", before: 50, after: 80 }],
    lost: [{ text: "Best trail running shoes under $150", before: 60, after: 30 }],
  },
  actions: {
    shipped: [
      { title: "Added a long-run comfort section to the Tempo Pro page", shippedAt: "2026-11-04", delta: { before: 40, after: 70, delta: 30, afterDays: 14 } },
      { title: "Pitched Tempo Pro to Run Journal", shippedAt: "2026-11-20", delta: null },
    ],
    improved: 1,
  },
};

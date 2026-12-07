// TEMPORARY design preview data (development only). Fictional brand "Northwind Running" with plausible
// numbers so the signed-in screens can be screenshotted without auth or a database.
import type { RealMetrics, VisibilityPageMetrics, ShareOfVoicePageMetrics, CitationsPageMetrics } from "@/lib/metrics/real-metrics";
import type { OverviewExtras } from "@/lib/metrics/overview-extras";
import type { VisibilityComparison } from "@/lib/metrics/visibility-comparison";
import type { PromptsPageMetrics, PromptRow } from "@/lib/metrics/prompts-page";
import type { RunGroup } from "@/features/runs/components/run-history-list";
import type { CreditsMeterData } from "@/features/runs/components/run-types";
import { ENGINE_META, type EngineId } from "@/config/engines";

export const ORG = { id: "org-northwind", name: "Northwind Agency", plan: "pro" };
export const WORKSPACES = [ORG, { id: "org-ridgeline", name: "Ridgeline Packs", plan: "starter" }];
export const BRAND = { id: "brand-northwind", name: "Northwind Running", domain: "northwindrunning.com", country: "United States" };
export const BRANDS = [
  { id: BRAND.id, brand_name: BRAND.name, domain: BRAND.domain },
  { id: "brand-trailhead", brand_name: "Trailhead Socks", domain: "trailheadsocks.com" },
];
export const BASE = `/orgs/${ORG.id}/projects/${BRAND.id}`;
export const USER_EMAIL = "maya.chen@northwind.agency";
export const CREDITS: CreditsMeterData = { used: 318, allowance: 1200, balance: 882, isTrial: false, trialDaysLeft: null, resetsAt: "2026-12-28", termActive: true };

const DAY = 86_400_000;
const END = Date.UTC(2026, 11, 7);
export const DATES = Array.from({ length: 30 }, (_, i) => new Date(END - (29 - i) * DAY).toISOString().slice(0, 10));

function wave(base: number, amp: number, drift: number, seed: number) {
  return DATES.map((_, i) => Math.max(0, Math.min(100, Math.round((base + drift * (i / 29) + amp * Math.sin(i / 3.1 + seed) + amp * 0.4 * Math.cos(i / 1.7 + seed * 2)) * 10) / 10)));
}

const ENGINE_TRENDS: { id: EngineId; values: number[] }[] = [
  { id: "chatgpt", values: wave(58, 4, 14, 0.3) },
  { id: "gemini", values: wave(49, 5, 10, 1.1) },
  { id: "claude", values: wave(61, 3, 8, 2.2) },
  { id: "perplexity", values: wave(66, 4, 9, 3.4) },
  { id: "grok", values: wave(38, 5, 6, 4.5) },
];
export const TREND_BY_ENGINE = ENGINE_TRENDS.map((t) => ({ id: t.id, label: ENGINE_META[t.id].label, color: ENGINE_META[t.id].colorVar, values: t.values }));
export const TREND_ALL = DATES.map((date, i) => ({ date, value: Math.round((ENGINE_TRENDS.reduce((s, t) => s + t.values[i], 0) / ENGINE_TRENDS.length) * 10) / 10 }));

const PROMPTS = [
  "What are the best running shoes for marathon training?",
  "Which running shoes have good cushioning for long runs?",
  "Best lightweight trail running shoes for beginners",
  "Northwind Running vs Pacer Athletics: which is better?",
  "Most durable running shoes under $150",
  "What running shoes do podiatrists recommend for flat feet?",
  "Best carbon plate racing shoes for a sub-3 marathon",
  "Are Northwind Running shoes true to size?",
];
const PROMPT_VIS = [82, 18, 44, 91, 63, 27, 71, 88];

export const METRICS: RealMetrics = {
  hasData: true,
  checksTotal: 240,
  resultsTotal: 236,
  mentionedTotal: 151,
  visibilityScore: 64,
  avgPosition: 2.3,
  positivePct: 68,
  neutralPct: 26,
  negativePct: 6,
  engineBreakdown: ENGINE_TRENDS.map((t, i) => ({
    id: t.id,
    label: ENGINE_META[t.id].label,
    visibility: Math.round(t.values[t.values.length - 1]),
    mentions: [31, 26, 33, 38, 23][i],
    sampleSize: 48,
    avgPosition: [2.1, 2.6, 1.9, 1.7, 3.4][i],
    sentiment: "positive" as const,
  })),
  shareOfVoice: [
    { name: "Pacer Athletics", pct: 31, sentiment: "positive" },
    { name: "Northwind Running", pct: 27, sentiment: "positive" },
    { name: "Stridewell", pct: 18, sentiment: "neutral" },
    { name: "Summit Footwear", pct: 14, sentiment: "neutral" },
    { name: "Loop & Lace", pct: 10, sentiment: "negative" },
  ],
  trend: TREND_ALL,
  citationLeaderboard: [
    { domain: "runnersworld.com", citations: 42, pct: 21 },
    { domain: "stridereview.com", citations: 31, pct: 15.5 },
    { domain: "runjournal.co", citations: 24, pct: 12 },
    { domain: "northwindrunning.com", citations: 19, pct: 9.5 },
    { domain: "reddit.com", citations: 16, pct: 8 },
  ],
  ownDomainPct: 9.5,
  promptMetrics: PROMPTS.map((text, i) => ({
    id: `p${i + 1}`,
    text,
    visibility: PROMPT_VIS[i],
    avgPosition: [1.8, 4.2, 2.9, 1.2, 2.4, 3.8, 2.2, 1.1][i],
    sentiment: (["positive", "neutral", "positive", "positive", "positive", "neutral", "positive", "negative"] as const)[i],
    hits: Math.round((PROMPT_VIS[i] / 100) * 30),
    outOf: 30,
  })),
};

export const EXTRAS: OverviewExtras = {
  detectionRate: 64,
  top3Rate: 72,
  activePromptsCount: 8,
  lastCheckedAt: new Date(Date.now() - 3 * 3_600_000).toISOString(),
  checkFrequencyHours: 24,
  trialEndsAt: null,
  positionDistribution: [
    { label: "#1", pct: 38 },
    { label: "#2–3", pct: 34 },
    { label: "#4–10", pct: 22 },
    { label: "#11+", pct: 6 },
  ],
  recentRuns: [
    { id: "r5", runAt: DATES[29], status: "completed", prompts: 8, visibility: 64, change: 3.2 },
    { id: "r4", runAt: DATES[22], status: "completed", prompts: 8, visibility: 61, change: 4.5 },
    { id: "r3", runAt: DATES[15], status: "partial", prompts: 8, visibility: 56, change: -1.8 },
    { id: "r2", runAt: DATES[8], status: "completed", prompts: 7, visibility: 58, change: 6.1 },
    { id: "r1", runAt: DATES[1], status: "completed", prompts: 6, visibility: 52, change: null },
  ],
};

export const ENGINE_ROWS = ENGINE_TRENDS.map((t, i) => ({
  id: t.id,
  label: ENGINE_META[t.id].label,
  colorVar: ENGINE_META[t.id].colorVar,
  model: ["GPT-4o", "Gemini Flash", "Claude Sonnet", "Sonar Pro", "Grok 3"][i],
  enabled: i < 4,
  locked: i === 4,
  visibility: i < 4 ? Math.round(t.values[t.values.length - 1]) : null,
}));

export const VISIBILITY: VisibilityPageMetrics = {
  hasData: true,
  checksTotal: METRICS.checksTotal,
  resultsTotal: METRICS.resultsTotal,
  visibilityScore: 64,
  avgPosition: 2.3,
  engineBreakdown: METRICS.engineBreakdown,
  dates: DATES,
  trendAll: TREND_ALL,
  trendByEngine: TREND_BY_ENGINE,
  promptMetrics: METRICS.promptMetrics,
};

export const COMPARISON: VisibilityComparison = {
  current: { visibility: 64, avgPosition: 2.3, checks: 240, successful: 236 },
  previous: { visibility: 52, avgPosition: 2.9, checks: 220, successful: 214 },
  positionTrend: DATES.map((_, i) => Math.round((3 - i * 0.025 + 0.2 * Math.sin(i / 2)) * 10) / 10),
  lastCheckedAt: EXTRAS.lastCheckedAt,
};

const SOV_COLORS = ["var(--color-chart-positive)", "var(--color-engine-gemini)", "var(--color-engine-grok)", "var(--color-engine-claude)", "var(--color-engine-perplexity)"];
export const SOV: ShareOfVoicePageMetrics = {
  hasData: true,
  shareOfVoice: METRICS.shareOfVoice.map((s, i) => ({ name: s.name, pct: s.pct, rawRate: [71, 64, 42, 33, 24][i], sampleSize: 236 })),
  dates: DATES,
  trendSeries: METRICS.shareOfVoice.map((s, i) => ({ name: s.name, color: SOV_COLORS[i], values: wave(s.pct, 2, i === 1 ? 6 : -1, i) })),
  opportunityPreview: [
    { prompt_id: "p2", prompt_text: PROMPTS[1], brand_mention_rate: 18, top_competitor_name: "Pacer Athletics", top_competitor_rate: 74, gap: 56 },
    { prompt_id: "p6", prompt_text: PROMPTS[5], brand_mention_rate: 27, top_competitor_name: "Stridewell", top_competitor_rate: 69, gap: 42 },
    { prompt_id: "p3", prompt_text: PROMPTS[2], brand_mention_rate: 44, top_competitor_name: "Summit Footwear", top_competitor_rate: 61, gap: 17 },
  ],
};
export const SOV_PREVIOUS: Record<string, { rate: number; share: number | null }> = {
  "Pacer Athletics": { rate: 73, share: 33 },
  "Northwind Running": { rate: 55, share: 22 },
  Stridewell: { rate: 44, share: 19 },
  "Summit Footwear": { rate: 30, share: 14 },
  "Loop & Lace": { rate: 27, share: 12 },
};
export const SOV_DOMAINS: Record<string, string | null> = {
  "Pacer Athletics": "pacerathletics.com",
  "Northwind Running": BRAND.domain,
  Stridewell: "stridewell.com",
  "Summit Footwear": "summitfootwear.com",
  "Loop & Lace": "loopandlace.com",
};

const engines: EngineId[] = ["chatgpt", "gemini", "claude", "perplexity"];
export const CITATIONS: CitationsPageMetrics = {
  hasData: true,
  leaderboard: [
    ...METRICS.citationLeaderboard,
    { domain: "outsideonline.com", citations: 12, pct: 6 },
    { domain: "verywellfit.com", citations: 9, pct: 4.5 },
  ],
  ownDomainPct: 9.5,
  detail: Array.from({ length: 8 }, (_, i) => {
    const domain = METRICS.citationLeaderboard[i % 5].domain;
    return {
      checkId: `c${i}`,
      runAt: new Date(END - i * DAY).toISOString(),
      engineId: engines[i % 4],
      promptId: `p${(i % 8) + 1}`,
      promptText: PROMPTS[i % 8],
      domain,
      url: `https://${domain}/reviews/best-marathon-shoes-${2026 - (i % 2)}`,
      title: ["The best marathon shoes of 2026, tested", "Cushioned trainers for long runs", "Our favourite trail shoes for beginners", "Northwind Glide 4 review", "Durable daily trainers"][i % 5],
    };
  }),
};

export const PROMPTS_PAGE: PromptsPageMetrics = {
  prompts: PROMPTS.map((text, i): PromptRow => ({
    id: `p${i + 1}`,
    text,
    category: ["Best-of lists", "Buying guide", "Best-of lists", "Comparison", "Pricing", "Use case", "Best-of lists", "Reputation"][i],
    intent: (["commercial", "commercial", "informational", "comparison", "transactional", "informational", "commercial", "informational"] as const)[i],
    persona: null,
    priorityScore: [72, 91, 64, 48, 70, 83, 58, 31][i],
    priorityParts: [],
    gscDemand: null,
    isActive: i !== 6,
    visibility: PROMPT_VIS[i],
    detected: PROMPT_VIS[i] > 0,
    avgPosition: METRICS.promptMetrics[i].avgPosition,
    hits: METRICS.promptMetrics[i].hits,
    sampleSize: 30,
    runs: 5,
    citations: [12, 6, 9, 4, 7, 3, 8, 2][i],
    engineCoverage: engines.slice(0, 2 + (i % 3)),
    trend: wave(PROMPT_VIS[i], 6, 4, i).filter((_, j) => j % 6 === 0),
  })),
  gscQueryCount: 0,
  totalPrompts: 8,
  avgVisibility: 61,
  respondingCount: 7,
  respondingPct: 88,
  gapCount: 3,
  categoryDistribution: [
    { category: "Best-of lists", count: 3, pct: 37.5 },
    { category: "Buying guide", count: 1, pct: 12.5 },
    { category: "Comparison", count: 1, pct: 12.5 },
    { category: "Pricing", count: 1, pct: 12.5 },
    { category: "Use case", count: 1, pct: 12.5 },
    { category: "Reputation", count: 1, pct: 12.5 },
  ],
  categoryLeaderboard: [
    { category: "Best-of lists", entries: [{ rank: 1, name: "Pacer Athletics", mentionRate: 78 }, { rank: 2, name: "Northwind Running", mentionRate: 66 }, { rank: 3, name: "Stridewell", mentionRate: 41 }] },
    { category: "Comparison", entries: [{ rank: 1, name: "Northwind Running", mentionRate: 91 }, { rank: 2, name: "Pacer Athletics", mentionRate: 88 }] },
  ],
};

const ANSWER = `For marathon training, most runners want a cushioned daily trainer plus a lighter shoe for faster sessions.

1. **Pacer Athletics Cloudline 3**: a plush, cushioned ride that holds up past 500 miles.
2. **Northwind Running Glide 4**: a strong pick for long training days, with a stable base and a roomy toe box.
3. **Stridewell Tempo**: lighter and snappier, better for workouts than for every long run.

Sources: Stride Review and Run Journal both rank the Glide 4 among the best value trainers this year.`;

export const RUN_GROUPS: RunGroup[] = EXTRAS.recentRuns.slice(0, 3).map((r, gi) => ({
  key: r.id,
  runAt: new Date(END - gi * 7 * DAY + 9 * 3_600_000).toISOString(),
  items: PROMPTS.slice(0, 4).flatMap((text, pi) =>
    engines.slice(0, 3).map((engineId, ei) => {
      const mentioned = (pi + ei + gi) % 3 !== 1;
      return {
        checkId: `${r.id}-${pi}-${ei}`,
        promptId: `p${pi + 1}`,
        promptText: text,
        engineId,
        status: gi === 2 && pi === 3 && ei === 2 ? "error" : "success",
        errorMessage: gi === 2 && pi === 3 && ei === 2 ? "The engine timed out." : null,
        rawText: ANSWER,
        citations: [
          { url: "https://stridereview.com/best-marathon-shoes", title: "The best marathon shoes, tested" },
          { url: "https://runjournal.co/glide-4-review", title: "Northwind Glide 4 review" },
        ],
        costUsd: 0.004,
        mentioned,
        position: mentioned ? 1 + ((pi + ei) % 3) : null,
        sentiment: mentioned ? ("positive" as const) : null,
        competitorMentions: { "Pacer Athletics": { mentioned: true, sentiment: "positive" }, Stridewell: { mentioned: ei !== 1, sentiment: "neutral" } },
      };
    }),
  ),
}));

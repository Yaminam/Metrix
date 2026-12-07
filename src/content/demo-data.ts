// A fictional brand for every marketing screenshot and mock. Deliberately not
// a real company: the app's dev seed uses real trademarks, which shouldn't
// appear on a public page.

import type { MarketedEngineId } from "@/config/engines";

export const DEMO_BRAND = {
  name: "Northwind Running",
  domain: "northwindrunning.com",
  category: "running shoes and apparel",
  market: "United States",
};

export const DEMO_COMPETITORS = ["Pacer Athletics", "Vello", "Trailhead", "Kestrel"];

export const DEMO_ENGINES: { id: MarketedEngineId; visibility: number; mentions: number; sample: number; delta: number }[] = [
  { id: "perplexity", visibility: 74, mentions: 74, sample: 100, delta: 8 },
  { id: "chatgpt", visibility: 72, mentions: 72, sample: 100, delta: 12 },
  { id: "gemini", visibility: 64, mentions: 64, sample: 100, delta: 6 },
  { id: "grok", visibility: 50, mentions: 50, sample: 100, delta: 4 },
  { id: "claude", visibility: 48, mentions: 48, sample: 100, delta: 2 },
];

export const DEMO_TREND: Record<MarketedEngineId, number[]> = {
  perplexity: [52, 58, 55, 61, 64, 62, 69, 71, 70, 74],
  chatgpt: [48, 51, 57, 55, 60, 63, 66, 65, 70, 72],
  gemini: [40, 44, 42, 49, 52, 55, 57, 60, 62, 64],
  grok: [30, 33, 36, 34, 39, 42, 44, 46, 48, 50],
  claude: [28, 31, 33, 37, 36, 40, 43, 44, 46, 48],
};

export const DEMO_TREND_ALL = [40, 43, 45, 47, 50, 52, 56, 57, 59, 62];

export const DEMO_PROMPTS: { text: string; visibility: number; position: number; sentiment: "positive" | "neutral" }[] = [
  { text: "What are the best running shoes for marathon training?", visibility: 76, position: 1.7, sentiment: "positive" },
  { text: "Which running brands last the longest?", visibility: 70, position: 1.5, sentiment: "positive" },
  { text: "Best affordable running shoes in 2026?", visibility: 64, position: 1.5, sentiment: "positive" },
  { text: "Alternatives to the big running shoe brands?", visibility: 58, position: 1.4, sentiment: "neutral" },
];

export const DEMO_SOV = [
  { name: "Pacer Athletics", pct: 25 },
  { name: DEMO_BRAND.name, pct: 23, you: true },
  { name: "Vello", pct: 15 },
  { name: "Trailhead", pct: 15 },
  { name: "Kestrel", pct: 12 },
];

export const DEMO_CITATIONS = [
  { domain: "consumerreports.org", pct: 10 },
  { domain: "runnersworld.com", pct: 9.4 },
  { domain: "northwindrunning.com", pct: 8.3, you: true },
  { domain: "reddit.com", pct: 7.8 },
  { domain: "gearjunkie.com", pct: 6.9 },
];

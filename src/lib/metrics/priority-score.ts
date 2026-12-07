import type { PromptIntent } from "@/lib/prompts/labels";

// A 0-100 "Priority score" per prompt, built only from this project's own runs.
// It answers "which prompts are worth working on first?". It is NOT search volume
// and is never presented as one: nothing here knows how often anyone asks a question.
//
// Five parts, each scaled to its own maximum (they sum to 100):
//   intent weight        20  buying-intent prompts matter more than learning ones
//   competitor presence  25  share of answers that named at least one competitor
//   own-brand gap        30  competitors present while the brand is not
//   source breadth       10  more distinct sources cited means more places to win
//   evidence freshness   15  recent runs mean the picture is current
// When a part cannot be measured (no competitor data yet, no sources) it is left
// out and the rest are rescaled to 100, so old runs are not marked down for it.

export type PriorityInput = {
  intent: PromptIntent | null;
  /** Answers collected in the window. Zero means there is nothing to score. */
  answers: number;
  /** Share of answers that named the brand, 0 to 1. */
  ownMentionRate: number | null;
  /** Share of answers that named at least one competitor, 0 to 1. Null when no brand data was recorded. */
  competitorShare: number | null;
  /** Distinct source domains cited across the prompt's answers. Null when none were recorded. */
  distinctSources: number | null;
  lastRunAt: string | null;
  now?: Date;
};

export type PriorityPart = { key: string; label: string; points: number; max: number };
export type PriorityResult = { score: number | null; parts: PriorityPart[] };

export const INTENT_WEIGHT: Record<PromptIntent, number> = {
  transactional: 1,
  commercial: 0.9,
  comparison: 0.85,
  local: 0.7,
  informational: 0.5,
};
const UNLABELLED_INTENT_WEIGHT = 0.6;

const MAX = { intent: 20, competitors: 25, gap: 30, sources: 10, freshness: 15 } as const;
const SOURCES_FOR_FULL_MARKS = 8;
const FRESH_DAYS = 7;
const STALE_DAYS = 60;

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

export function freshnessFactor(lastRunAt: string | null, now: Date): number {
  if (!lastRunAt) return 0;
  const t = Date.parse(lastRunAt);
  if (!Number.isFinite(t)) return 0;
  const days = (now.getTime() - t) / 86_400_000;
  if (days <= FRESH_DAYS) return 1;
  if (days >= STALE_DAYS) return 0;
  return 1 - (days - FRESH_DAYS) / (STALE_DAYS - FRESH_DAYS);
}

export function priorityScore(input: PriorityInput): PriorityResult {
  if (input.answers <= 0) return { score: null, parts: [] };
  const now = input.now ?? new Date();

  const parts: PriorityPart[] = [
    {
      key: "intent",
      label: "Buying intent",
      max: MAX.intent,
      points: MAX.intent * (input.intent ? INTENT_WEIGHT[input.intent] : UNLABELLED_INTENT_WEIGHT),
    },
    {
      key: "freshness",
      label: "Recent evidence",
      max: MAX.freshness,
      points: MAX.freshness * freshnessFactor(input.lastRunAt, now),
    },
  ];

  if (input.competitorShare !== null) {
    const share = clamp01(input.competitorShare);
    const own = clamp01(input.ownMentionRate ?? 0);
    parts.push({ key: "competitors", label: "Competitors in answers", max: MAX.competitors, points: MAX.competitors * share });
    parts.push({ key: "gap", label: "Gap: competitors named, you are not", max: MAX.gap, points: MAX.gap * share * (1 - own) });
  }
  if (input.distinctSources !== null) {
    parts.push({
      key: "sources",
      label: "Source breadth",
      max: MAX.sources,
      points: MAX.sources * clamp01(input.distinctSources / SOURCES_FOR_FULL_MARKS),
    });
  }

  const earned = parts.reduce((s, p) => s + p.points, 0);
  const possible = parts.reduce((s, p) => s + p.max, 0);
  return { score: Math.round((earned / possible) * 100), parts };
}

export const PRIORITY_EXPLAINER =
  "Priority score (0 to 100) ranks which prompts to work on first. It is derived only from your own runs: buying intent, how often competitors are named, the gap where they appear and you do not, how many sources are cited, and how recent the data is. It is not search volume.";

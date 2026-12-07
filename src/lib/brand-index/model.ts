// Brand Index shared model: the AIs asked, the volume per niche, and the shape the customer page renders
// (filled from the database by data.ts).

export const INDEX_AIS = ["ChatGPT", "Gemini", "Claude", "Perplexity", "Grok"] as const;
export type IndexAi = (typeof INDEX_AIS)[number];

export const QUESTIONS_PER_NICHE = 30;
/** Changes smaller than this many score points show as "Steady": answers vary a little from run to run. */
export const STEADY_BELOW_POINTS = 1;
export const RUNS_PER_MONTH = 2;
export const ANSWERS_PER_MONTH = QUESTIONS_PER_NICHE * INDEX_AIS.length * RUNS_PER_MONTH;
/** Average cost of one question across all 5 AIs, from MentionIndex's own checks over 90 days. */
export const COST_PER_QUESTION_ALL_AIS = 0.052;
export const COST_PER_NICHE_MONTH = Math.round(COST_PER_QUESTION_ALL_AIS * QUESTIONS_PER_NICHE * RUNS_PER_MONTH * 100) / 100;

export type NicheStatus = "needs_questions" | "ready" | "running" | "in_review" | "published";

export type IndexRow = { brand: string; score: number; change: number | null; byAi: Record<IndexAi, number> };

export type NicheView = {
  id: string;
  sector: string;
  industry: string;
  name: string;
  market: string;
  status: NicheStatus;
  questionVersion: number;
  month: string;
  /** Answers behind the month's scores, when known (ANSWERS_PER_MONTH once both runs are in). */
  answers?: number;
  previousMonth: string | null;
  rows: IndexRow[];
  /** One entry per published month. middle = median of the top 10 (see score.ts); you = this brand, null if not named. */
  history: { month: string; leader: number; middle: number; you: number | null }[];
  citedSites: { domain: string; share: number }[];
  questions: { id: string; text: string; approved: boolean }[];
  brandList: { name: string; aliases: string[]; note?: string }[];
  flagged: { name: string; seen: number; reason: string }[];
  runs: { label: string; date: string; status: "done" | "scheduled" | "not_started"; answers: number; cost: number }[];
  requestedBy: string[];
};

export const NICHE_STATUS: Record<NicheStatus, { label: string; tone: "gray" | "amber" | "blue" | "purple" | "green" }> = {
  needs_questions: { label: "Needs questions", tone: "amber" },
  ready: { label: "Ready to run", tone: "blue" },
  running: { label: "Running", tone: "purple" },
  in_review: { label: "Waiting for review", tone: "amber" },
  published: { label: "Published", tone: "green" },
};

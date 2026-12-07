import { planRun, type RunKind } from "@/lib/runs/plan";
import { MARKETED_ENGINES } from "@/config/engines";
import { creditsPerAnswer } from "@/lib/billing/credits";
import { tierForPlan, type ModelTier } from "@/lib/engines/model-tiers";

/**
 * Approved commercials (plans, add-ons, credits copy). Pure data and helpers so
 * the landing page, the billing page and the admin screens agree. Limits that
 * the database also stores (prompts, brands, credits, seats) are read from
 * plan_limits where a page has them; these values are the fallback and the
 * source for everything the table does not hold (blurbs, support tiers).
 * Prices are USD only.
 */

export type PlanId = "trial" | "starter" | "pro" | "advanced" | "agency";
/** Plans sold online. Agency is assigned by staff ("talk to us") and never checked out. */
export type PaidPlanId = Exclude<PlanId, "trial" | "agency">;

export type PlanDef = {
  id: PlanId;
  name: string;
  blurb: string;
  usdMonthly: number;
  usdAnnual: number;
  /** Brands tracked in each workspace. */
  brands: number;
  /** Workspaces on top of the personal one. Shown to customers as "Competitor Strength". */
  competitorStrength: number;
  prompts: number;
  priorityPrompts: number;
  engines: number;
  credits: number;
  /** Seats per workspace; null = unlimited. */
  seats: number | null;
  /** The answer models this plan runs. */
  tier: ModelTier;
  support: string;
};

export const PLAN_DEFS: Record<PaidPlanId, PlanDef> = {
  starter: {
    id: "starter",
    name: "Starter",
    blurb: "One brand, getting started.",
    usdMonthly: 49,
    usdAnnual: 490,
    brands: 1,
    competitorStrength: 0,
    prompts: 50,
    priorityPrompts: 10,
    engines: 5,
    credits: 490,
    seats: 1,
    tier: tierForPlan("starter"),
    support: "Email support",
  },
  pro: {
    id: "pro",
    name: "Pro",
    blurb: "Agencies running a couple of client brands.",
    usdMonthly: 129,
    usdAnnual: 1290,
    brands: 1,
    competitorStrength: 2,
    prompts: 150,
    priorityPrompts: 25,
    engines: 5,
    credits: 1290,
    seats: 3,
    tier: tierForPlan("pro"),
    support: "Email and chat support",
  },
  advanced: {
    id: "advanced",
    name: "Advanced",
    blurb: "Agencies scaling a full portfolio.",
    usdMonthly: 299,
    usdAnnual: 2990,
    brands: 1,
    competitorStrength: 4,
    prompts: 350,
    priorityPrompts: 60,
    engines: 5,
    credits: 2990,
    seats: 5,
    tier: tierForPlan("advanced"),
    support: "Priority email and chat support",
  },
};

export const PAID_PLAN_ORDER: PaidPlanId[] = ["starter", "pro", "advanced"];

export const TRIAL_DEF = {
  days: 7,
  brands: 1,
  competitorStrength: 0,
  prompts: 5,
  priorityPrompts: 0,
  engines: 1,
  engineName: "ChatGPT",
  credits: 20,
  seats: 1,
  /** ChatGPT answers cost about 1.9 credits each. */
  runs: "About 10 AI answers",
} as const;

/** Agency: priced per deal. Staff set the plan and grant credits; everything but brands is unlimited. */
export const AGENCY_DEF = {
  id: "agency" as const,
  name: "Agency",
  blurb: "Agencies running many client brands.",
  brands: 25,
  tier: tierForPlan("agency"),
  contactHref: "/contact?plan=agency",
};

/**
 * `credits` add-ons can be bought online (Dodo Payments) because a top-up is just a
 * ledger row. Prompt and priority-prompt add-ons change plan limits, which the
 * database holds per plan, so they stay "contact us" until limits can be set per org.
 */
export const ADDONS: readonly { id: string; label: string; usd: number; credits?: number }[] = [
  { id: "credits_500", label: "+500 credits", usd: 39, credits: 500 },
  { id: "credits_1500", label: "+1,500 credits", usd: 99, credits: 1500 },
  { id: "priority_10", label: "+10 priority prompts", usd: 12 },
  { id: "prompts_25", label: "+25 prompts", usd: 12 },
];

export const RUN_TYPE_COPY: Record<RunKind, { label: string; plain: string }> = {
  quick: { label: "Quick", plain: "Your priority prompts on all five engines. The fastest way to check what matters most." },
  standard: { label: "Standard", plain: "Every active prompt on ChatGPT and Perplexity. Your broad, regular check." },
  full: { label: "Full", plain: "Standard plus Quick: every prompt on ChatGPT and Perplexity, and your priority prompts on all five engines." },
  small: { label: "Small", plain: "Up to 10 prompts you pick, on ChatGPT and Perplexity. Good for testing a change." },
};

/**
 * Plain-words guide to what a month of credits buys: about how many AI answers (one prompt answered by one
 * engine), at the average cost of an answer across the five engines on the plan's models. Rounded to 10.
 */
export function runsPerMonth(def: Pick<PlanDef, "credits" | "tier">): string {
  const avg = MARKETED_ENGINES.reduce((sum, e) => sum + creditsPerAnswer(e, def.tier), 0) / MARKETED_ENGINES.length;
  return `About ${(Math.round(def.credits / avg / 10) * 10).toLocaleString("en-US")} AI answers`;
}

/** What one "AI answer" means, for a footnote next to the counts. */
export const ANSWER_MEANING = "1 AI answer = one prompt answered by one AI engine. Stronger models cost more per answer.";

export const RUNS_PER_MONTH: Record<PaidPlanId, string> = {
  starter: runsPerMonth(PLAN_DEFS.starter),
  pro: runsPerMonth(PLAN_DEFS.pro),
  advanced: runsPerMonth(PLAN_DEFS.advanced),
};

/** "1" / "Unlimited" for seat counts. */
export function formatSeats(seats: number | null): string {
  return seats === null ? "Unlimited" : String(seats);
}

export function formatUsd(n: number): string {
  return `$${n.toLocaleString("en-US")}`;
}

export function formatCredits(n: number): string {
  const rounded = Math.round(n * 10) / 10;
  return rounded.toLocaleString("en-US", { maximumFractionDigits: 1 });
}

/** Whole months of savings when paying annually (annual price vs 12 x monthly). */
export function annualSavingUsd(def: PlanDef): number {
  return def.usdMonthly * 12 - def.usdAnnual;
}

/** Estimated credits for one run of a kind when a plan is fully used (all prompts, all priority prompts, all engines). */
export function estimateRunCredits(kind: RunKind, def: Pick<PlanDef, "prompts" | "priorityPrompts"> & { tier?: ModelTier }): number {
  const prompts = Array.from({ length: def.prompts }, (_, i) => ({ id: `p${i}`, isPriority: i < def.priorityPrompts }));
  const selected = kind === "small" ? prompts.slice(0, 10).map((p) => p.id) : undefined;
  return planRun({ kind, prompts, engines: [...MARKETED_ENGINES], selectedPromptIds: selected, tier: def.tier }).estCredits;
}

/** Round to the nearest 10 for "about N credits" copy. */
export function roundedEstimate(n: number): number {
  return Math.round(n / 10) * 10;
}

/** Measured cost per credit versus the assumed $0.01. Null when there is no data. */
export function costPerCredit(totalCostUsd: number, totalCredits: number): number | null {
  if (!Number.isFinite(totalCredits) || totalCredits <= 0) return null;
  return totalCostUsd / totalCredits;
}

export type SpendAlert = "ok" | "warn50" | "warn80" | "capped";

export function spendPercent(spent: number, cap: number): number {
  if (!Number.isFinite(cap) || cap <= 0) return 0;
  return (spent / cap) * 100;
}

export function spendAlert(spent: number, cap: number): SpendAlert {
  const pct = spendPercent(spent, cap);
  if (pct >= 100) return "capped";
  if (pct >= 80) return "warn80";
  if (pct >= 50) return "warn50";
  return "ok";
}

import { ENGINE_TIPS } from "./recommendations";
import type { RealMetrics } from "./real-metrics";

// Rule-based guidance built from the numbers of the latest checks: where the brand stands, the exact
// things to do, what each one should change (with the metric to watch) and what to avoid.
// No model call, so it is instant and free after every run. Effects are targets to re-measure on the
// next run, never promises: AI answers vary.

export type PlanMetric = { label: string; from: string; to: string };

export type PlanStep = {
  title: string;
  /** Concrete things to do, in order. */
  actions: string[];
  /** What this should change, and why. */
  effect: string;
  /** The number to watch on the next run. */
  metric?: PlanMetric;
  /** Upper bound on the overall visibility points this could add, e.g. "+4 pts". */
  lift?: string;
  /** Path under the brand, e.g. "/prompts/abc". */
  href?: string;
  cta?: string;
};

export type ImprovementPlan = {
  tone: "top" | "behind" | "absent";
  headline: string;
  detail: string;
  steps: PlanStep[];
  avoid: { title: string; detail: string }[];
};

/** What the assistants said for one question: who they named instead, and which sites they cited. */
export type PromptEvidence = {
  competitors: { name: string; mentions: number }[];
  citedDomains: { domain: string; count: number }[];
};

type Intent = "pricing" | "best" | "alternatives" | "howto" | "benefits" | "reviews" | "general";

const INTENT_RULES: [Intent, RegExp][] = [
  ["pricing", /\b(price|prices|pricing|cost|costs|how much|fee|fees|subscription|subscriptions|plans?|cheap|cheapest|affordable|free)\b/i],
  ["alternatives", /\b(alternatives?|vs\.?|versus|compare|comparison|instead of|competitors?|similar to)\b/i],
  ["best", /\b(best|top|leading|recommend(ed)?|which|good)\b/i],
  ["howto", /\b(how (do|can|to|should)|steps?|guide|process|way to)\b/i],
  ["benefits", /\b(benefits?|advantages?|why|worth|pros|value)\b/i],
  ["reviews", /\b(reviews?|reputation|trust(ed|worthy)?|legit|safe|reliable)\b/i],
];

export function intentOf(question: string): Intent {
  return INTENT_RULES.find(([, re]) => re.test(question))?.[0] ?? "general";
}

const INTENT_PLAYBOOK: Record<Intent, { page: string; actions: (brand: string) => string[]; effect: string }> = {
  pricing: {
    page: "a pricing page",
    actions: (b) => [
      `Put ${b}'s real prices on a public page, in plain text or a table (not behind a form or inside an image).`,
      "Open with a one-line summary such as \"Plans start at X per month\", then list what each plan includes.",
      "Add a short \"what affects the price\" section and link to it from your navigation.",
    ],
    effect: "Assistants answer cost questions from pages that state prices plainly. Without one, they skip you or quote someone else.",
  },
  best: {
    page: "a \"best of\" page",
    actions: (b) => [
      `Publish an honest "best options" page that includes ${b} and says who it suits best and why.`,
      "Use one short section per option with the same headings, so the page is easy to quote.",
      "Ask a trusted site that publishes such lists to include you, and link to their list from yours.",
    ],
    effect: "\"Best of\" answers are built from list pages and reviews. Being on those lists is how a brand gets named.",
  },
  alternatives: {
    page: "a comparison page",
    actions: (b) => [
      `Publish a side-by-side comparison of ${b} and the brands people compare it with, covering price, features and who each is for.`,
      "Put the differences in a table, and state where you are the better choice plainly.",
      "Create one page per main rival (\"X vs us\") and link them together.",
    ],
    effect: "Comparison questions are answered from comparison pages. A table is easy for an assistant to read and quote.",
  },
  howto: {
    page: "a step-by-step guide",
    actions: (b) => [
      "Write a numbered, step-by-step guide that answers the question, with each step as a short heading.",
      `Show where ${b} fits in the process, as a step or a tool, rather than as an advert.`,
      "Add a short FAQ for the follow-up questions people ask next.",
    ],
    effect: "How-to answers are built from clear step-by-step pages, so a guide that includes you gets you named.",
  },
  benefits: {
    page: "a benefits page",
    actions: (b) => [
      `List the concrete benefits of ${b} as short statements, each with a number, example or customer proof.`,
      "Lead with the single strongest benefit in the first sentence of the page.",
      "Add a few real customer quotes or results, with names and dates where you can.",
    ],
    effect: "Assistants repeat benefits that are specific and backed by proof, and skip vague claims.",
  },
  reviews: {
    page: "a reviews and proof page",
    actions: (b) => [
      `Collect recent reviews of ${b} on the sites people trust and link to them from one proof page.`,
      "Publish case studies with real numbers, customer names and dates.",
      "Answer common doubts directly (is it safe, is it worth it) in plain language.",
    ],
    effect: "Trust questions are answered from third-party reviews, so more recent, specific reviews change what is said.",
  },
  general: {
    page: "a dedicated page",
    actions: (b) => [
      `Publish one page whose title is this question, with a 2-3 sentence direct answer at the very top that names ${b}.`,
      "Below it, add the details people ask next, as short headed sections or an FAQ.",
      "Link to it from your homepage and from related pages, and make sure it can be indexed.",
    ],
    effect: "Assistants quote pages that answer the exact question.",
  },
};

const MAX_STEPS = 4;
const MAX_AVOID = 4;

function hostOf(d: string | null): string | null {
  return d ? d.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "") : null;
}

const pct = (n: number) => `${Math.round(n)}%`;
const short = (t: string, max = 70) => (t.length > max ? `${t.slice(0, max - 3)}...` : t);

/** The questions the plan will give advice on, so callers can load evidence for exactly these. */
export function pickWeakPrompts(m: RealMetrics, n = 2) {
  return [...m.promptMetrics]
    .filter((p) => p.outOf > 0 && p.hits < p.outOf)
    .sort((a, b) => (a.visibility ?? 0) - (b.visibility ?? 0) || b.outOf - b.hits - (a.outOf - a.hits))
    .slice(0, n);
}

export function buildImprovementPlan(input: {
  brandName: string;
  domain: string | null;
  metrics: RealMetrics;
  competitorCount: number;
  /** Per-question evidence keyed by prompt id; optional. */
  evidence?: Record<string, PromptEvidence>;
}): ImprovementPlan | null {
  const { brandName, domain, metrics: m, competitorCount, evidence = {} } = input;
  if (!m.hasData) return null;

  const visibility = m.visibilityScore ?? 0;
  const rankIdx = m.shareOfVoice.findIndex((s) => s.name === brandName);
  const rank = m.mentionedTotal > 0 && rankIdx !== -1 ? rankIdx + 1 : null;
  const leader = m.shareOfVoice.find((s) => s.name !== brandName && s.pct > 0)?.name ?? null;

  let tone: ImprovementPlan["tone"];
  let headline: string;
  let detail: string;
  if (visibility === 0 || rank === null) {
    tone = "absent";
    headline = `AI doesn't name ${brandName} yet`;
    detail = leader
      ? `Right now ${leader} is the brand AI names for these questions. The steps below are how to get into those answers.`
      : "None of the answers named you. The steps below are how to get into those answers.";
  } else if (rank === 1) {
    tone = "top";
    headline = `${brandName} is the brand AI names most`;
    detail = `You appear in ${pct(visibility)} of answers. The steps below close the remaining gaps and protect the lead.`;
  } else {
    tone = "behind";
    headline = `${brandName} is #${rank} in AI answers`;
    detail = `${leader ? `${leader} is named more often. ` : ""}You appear in ${pct(visibility)} of answers, so there is room to move up.`;
  }

  const steps: PlanStep[] = [];

  // Each missed answer on a question is a point of overall visibility that fix could win back.
  const totalAnswers = m.promptMetrics.reduce((s, p) => s + p.outOf, 0);
  const own = hostOf(domain);
  const weak = pickWeakPrompts(m);
  for (const p of weak) {
    const lift = totalAnswers > 0 ? ((p.outOf - p.hits) / totalAnswers) * 100 : 0;
    const intent = INTENT_PLAYBOOK[intentOf(p.text)];
    const ev = evidence[p.id];
    const rivals = (ev?.competitors ?? []).filter((c) => c.name !== brandName && c.mentions > 0).slice(0, 3);
    const sources = (ev?.citedDomains ?? []).filter((d) => d.domain !== own).slice(0, 3);

    const actions: string[] = [];
    if (rivals.length) {
      actions.push(`AI names ${rivals.map((c) => `${c.name} (${c.mentions}x)`).join(", ")} for this question. Read how those answers describe them, then state ${brandName}'s edge on the same points.`);
    }
    if (sources.length) {
      actions.push(`It cites ${sources.map((d) => d.domain).join(", ")}. Get ${brandName} listed, reviewed or quoted there.`);
    }
    actions.push(...intent.actions(brandName));

    steps.push({
      title: `Get named for "${short(p.text)}"`,
      actions,
      effect: `${intent.effect} ${brandName} is named in ${p.hits} of ${p.outOf} answers to it today; once ${intent.page} is live and indexed, that should rise on later runs.`,
      metric: { label: "Mentioned on this question", from: pct(p.visibility ?? (p.hits / p.outOf) * 100), to: "100%" },
      lift: lift >= 0.5 ? `up to +${Math.round(lift)} pts overall` : undefined,
      href: `/prompts/${p.id}`,
      cta: "See the answers it got",
    });
  }

  const engines = m.engineBreakdown.filter((e) => e.sampleSize > 0).sort((a, b) => a.visibility - b.visibility);
  const weakestEngine = engines[0];
  if (weakestEngine && engines.length > 1 && weakestEngine.visibility < Math.min(95, visibility - 5)) {
    steps.push({
      title: `Close the gap on ${weakestEngine.label}`,
      actions: [ENGINE_TIPS[weakestEngine.id], "Open Citations to see which sites it already pulls from, and aim to be featured on the top ones."],
      effect: `${weakestEngine.label} names you less often than your average (${pct(visibility)}). Lifting it to your average would raise your overall visibility.`,
      metric: { label: `${weakestEngine.label} visibility`, from: pct(weakestEngine.visibility), to: pct(Math.min(100, Math.round(visibility))) },
      href: "/recommendations",
      cta: `More tips for ${weakestEngine.label}`,
    });
  } else if (weakestEngine && engines.length === 1 && weakestEngine.visibility < 90) {
    steps.push({
      title: `Improve on ${weakestEngine.label}`,
      actions: [ENGINE_TIPS[weakestEngine.id]],
      effect: `${weakestEngine.label} names you in ${pct(weakestEngine.visibility)} of answers.`,
      metric: { label: `${weakestEngine.label} visibility`, from: pct(weakestEngine.visibility), to: "90%+" },
      href: "/recommendations",
      cta: "More tips",
    });
  }

  const topOther = m.citationLeaderboard.find((c) => c.domain !== own);
  if (m.ownDomainPct !== null && m.ownDomainPct < 10 && topOther) {
    steps.push({
      title: "Get your own site cited, not just mentioned",
      actions: [
        `Ask ${topOther.domain}, the site AI cites most, to list or review ${brandName} (a profile, comparison or mention).`,
        "Add clear, quotable facts to your own pages: what you do, who it's for, prices, numbers, dates.",
      ],
      effect: "When AI cites your own pages it can describe you accurately, and the pages it trusts keep pointing back to you.",
      metric: { label: "Citations that are your site", from: `${m.ownDomainPct}%`, to: "10%+" },
      href: "/citations",
      cta: "See cited sources",
    });
  }

  if ((m.negativePct ?? 0) >= 25) {
    steps.push({
      title: "Fix how AI describes you",
      actions: [
        "Read the answers that describe you negatively and note the exact claim.",
        "Correct it at the source: update your own page, or the site the answer quotes.",
      ],
      effect: "Answers repeat what their sources say, so fixing the source changes the wording on later runs.",
      metric: { label: "Negative answers", from: pct(m.negativePct ?? 0), to: "under 10%" },
      href: "/chats",
      cta: "Read the answers",
    });
  } else if (m.avgPosition !== null && m.avgPosition > 2) {
    steps.push({
      title: "Move up the list",
      actions: ["Lead your key pages with what you do best, and back it with proof: numbers, awards, named customers.", "Make the first paragraph a plain one-line description of who you are and who you're for."],
      effect: "Assistants list brands in the order their sources rank them, so clearer proof moves you up.",
      metric: { label: "Average position when named", from: `#${m.avgPosition.toFixed(1)}`, to: `#${Math.max(1, Math.floor(m.avgPosition) - 1)}` },
      href: "/ranking",
      cta: "See your ranking",
    });
  }

  if (competitorCount === 0) {
    steps.push({
      title: "Add your competitors",
      actions: ["Add the 3-5 brands you lose customers to."],
      effect: "Then every run shows who AI names instead of you, and why.",
      href: "/competitors",
      cta: "Add competitors",
    });
  }

  if (steps.length === 0) {
    steps.push({
      title: "Keep it this way",
      actions: ["Re-run your checks every week or two.", "Add new questions your customers ask, so you find gaps before competitors do."],
      effect: "AI answers shift over time. Regular runs catch a drop early.",
      href: "/prompts/new",
      cta: "Add a question",
    });
  }

  const avoid: ImprovementPlan["avoid"] = [
    { title: "Don't stuff keywords or publish thin pages", detail: "AI favours clear, specific answers. Repeating your name or filling a page with filler gets ignored." },
    { title: "Don't fake mentions or reviews", detail: "Bought reviews and spam posts can get you dropped by the sources AI trusts, and they can backfire." },
    { title: "Don't change everything at once", detail: "You won't know what worked. Make one change, run again, then compare the metric above." },
  ];
  if (m.checksTotal < 30) {
    avoid.push({ title: "Don't judge from one run", detail: "AI answers vary from run to run. Look at the trend over several runs before you change course." });
  } else if (m.engineBreakdown.filter((e) => e.sampleSize > 0).length === 1) {
    avoid.push({ title: "Don't assume one assistant speaks for all", detail: "Each assistant uses different sources. Results on one don't carry over to the others." });
  }

  return { tone, headline, detail, steps: steps.slice(0, MAX_STEPS), avoid: avoid.slice(0, MAX_AVOID) };
}

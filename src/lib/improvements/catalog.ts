import { buildImprovementPlan, type PromptEvidence } from "@/lib/metrics/improvement-plan";
import type { RealMetrics } from "@/lib/metrics/real-metrics";
import type { CheckResult, ReadinessReport } from "@/server/readiness/check";

// The full list of things that make a site easier for AI assistants to find, understand and name.
// Three sources, merged into one list:
//  1. the latest AI-readiness scan of the site (real pass/warn/fail results),
//  2. the brand's own check results (weak questions, weak assistants, citations, sentiment),
//  3. an evergreen checklist of practices no scan can verify ("review" items).

export type ImprovementGroup = "Technical" | "Content" | "Authority" | "Reputation" | "Tracking";
export type Priority = "high" | "medium" | "low";
export type Effort = "Quick" | "Medium" | "Ongoing";
/** todo: a measured problem. review: can't be measured, check it yourself. done: measured and fine. */
export type ImprovementStatus = "todo" | "review" | "done";

export type Improvement = {
  id: string;
  group: ImprovementGroup;
  title: string;
  why: string;
  steps: string[];
  priority: Priority;
  effort: Effort;
  /** What should move, and where to watch it. */
  impact: string;
  status: ImprovementStatus;
  /** Where the status comes from, e.g. "Readiness scan" or "Your last run". */
  source: "Readiness scan" | "Your checks" | "Best practice";
  /** The measured fact behind the item, when there is one. */
  evidence?: string;
  /** Path under the brand, e.g. "/readiness". */
  href?: string;
  cta?: string;
};

export const GROUPS: { id: ImprovementGroup; blurb: string }[] = [
  { id: "Technical", blurb: "Let AI crawlers reach and read your site." },
  { id: "Content", blurb: "Publish the pages assistants quote." },
  { id: "Authority", blurb: "Be mentioned on the sites assistants trust." },
  { id: "Reputation", blurb: "Be described accurately and positively." },
  { id: "Tracking", blurb: "Measure what works and keep it working." },
];

const PRIORITY_RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 };

const HREF_GROUP: [string, ImprovementGroup][] = [
  ["/prompts", "Content"],
  ["/recommendations", "Content"],
  ["/ranking", "Content"],
  ["/citations", "Authority"],
  ["/chats", "Reputation"],
  ["/competitors", "Tracking"],
];

function fromReadiness(report: ReadinessReport | null): Improvement[] {
  if (!report || report.unreachable || report.blocked) {
    return [
      {
        id: "readiness-run",
        group: "Technical",
        title: report?.blocked ? "Allow our scanner through your bot protection" : report?.unreachable ? "Make your site reachable" : "Run the AI readiness scan",
        why: report?.blocked ?? report?.unreachable ?? "The scan reads the files AI crawlers read first (robots.txt, sitemap, page tags, structured data) and shows exactly what to fix.",
        steps: ["Open AI readiness and run the scan for your domain.", "Work through each failed and warned check; this page then tracks them for you."],
        priority: "high",
        effort: "Quick",
        impact: "Unlocks a pass/fail list of technical fixes on this page.",
        status: "todo",
        source: "Readiness scan",
        href: "/readiness",
        cta: "Open AI readiness",
      },
    ];
  }
  return report.checks.map((c: CheckResult): Improvement => {
    const done = c.status === "pass";
    return {
      id: `readiness-${c.id}`,
      group: "Technical",
      title: c.label,
      why: c.detail,
      steps: c.fix ? [c.fix] : done ? [] : ["Open AI readiness for the details of this check."],
      priority: c.status === "fail" ? "high" : "medium",
      effort: "Quick",
      impact: done ? "Already in place." : `Worth up to ${c.max - c.points} of the ${c.max} points for this check in your readiness score.`,
      status: done ? "done" : "todo",
      source: "Readiness scan",
      evidence: `${c.group}: ${c.points} of ${c.max} points`,
      href: "/readiness",
      cta: "See the scan",
    };
  });
}

function fromMetrics(input: { brandName: string; domain: string | null; metrics: RealMetrics; competitorCount: number; evidence?: Record<string, PromptEvidence> }): Improvement[] {
  const plan = buildImprovementPlan(input);
  if (!plan) return [];
  return plan.steps
    .filter((s) => s.href !== "/prompts/new")
    .map((s, i): Improvement => {
      const group = HREF_GROUP.find(([prefix]) => s.href?.startsWith(prefix))?.[1] ?? "Content";
      const question = s.href?.startsWith("/prompts/");
      return {
        id: `metrics-${i}-${s.title}`,
        group,
        title: s.title,
        why: s.effect,
        steps: s.actions,
        priority: question ? "high" : "medium",
        effort: question ? "Medium" : "Quick",
        impact: [s.metric ? `${s.metric.label}: ${s.metric.from} → ${s.metric.to}` : null, s.lift].filter(Boolean).join(" · ") || "Re-run a check to see the change.",
        status: "todo",
        source: "Your checks",
        evidence: plan.detail,
        href: s.href,
        cta: s.cta,
      };
    });
}

const EVERGREEN: Omit<Improvement, "status" | "source">[] = [
  {
    id: "faq-schema",
    group: "Technical",
    title: "Mark up FAQs and key pages with structured data",
    why: "Schema.org markup (FAQPage, Organization, Product) tells assistants exactly what each page says, so they quote it correctly.",
    steps: ["Add Organization schema to your homepage with your name, logo, site and social profiles.", "Add FAQPage schema where a page has questions and answers, and Product or Service schema on offer pages.", "Test each page with Google's Rich Results Test."],
    priority: "medium",
    effort: "Medium",
    impact: "More accurate descriptions of you in answers.",
  },
  {
    id: "server-rendered",
    group: "Technical",
    title: "Make sure your key text is in the HTML, not built by scripts",
    why: "Many AI crawlers don't run JavaScript. Content that only appears after scripts load can be invisible to them.",
    steps: ["View the page source (not the inspector) and search for your main headline and pricing.", "If they're missing, render those pages on the server or pre-render them."],
    priority: "high",
    effort: "Medium",
    impact: "Pages become readable to crawlers that skip scripts.",
  },
  {
    id: "answer-first",
    group: "Content",
    title: "Start every key page with a direct answer",
    why: "Assistants lift the first clear answer they find. A page that buries the answer under a story gets passed over.",
    steps: ["For each question customers ask, write a 2-3 sentence answer at the top that names your brand.", "Follow with short headed sections for the details and an FAQ for the next questions."],
    priority: "high",
    effort: "Medium",
    impact: "Higher mention rate on the questions you target.",
  },
  {
    id: "pricing",
    group: "Content",
    title: "Publish your pricing in plain text",
    why: "Cost is one of the most asked questions. Hidden or image-only pricing means assistants quote a competitor's instead.",
    steps: ["Put prices (or clear starting prices) on a public page, in text or a table.", "State what each plan includes and who it is for."],
    priority: "high",
    effort: "Quick",
    impact: "Named on cost and \"how much\" questions.",
  },
  {
    id: "comparison",
    group: "Content",
    title: "Create comparison pages against your main rivals",
    why: "\"X vs Y\" and \"alternatives to X\" questions are answered from comparison pages. If you don't have one, someone else writes it.",
    steps: ["Make one \"[You] vs [Rival]\" page per main rival with a feature and price table.", "Say plainly who each option is best for, including where the rival wins; honesty makes the page quotable."],
    priority: "medium",
    effort: "Medium",
    impact: "Named on comparison and alternatives questions.",
  },
  {
    id: "fresh",
    group: "Content",
    title: "Keep key pages fresh and dated",
    why: "Assistants favour current information. A visible \"last updated\" date and recent facts signal a page is safe to quote.",
    steps: ["Add a visible updated date to your main pages.", "Review pricing, features and stats every quarter."],
    priority: "low",
    effort: "Ongoing",
    impact: "Steadier mentions over time.",
  },
  {
    id: "original-data",
    group: "Content",
    title: "Publish original numbers people can quote",
    why: "Surveys, benchmarks and customer results are cited again and again, because assistants prefer facts with a source.",
    steps: ["Publish one data-backed report or stat page, with the method and date.", "Give each number its own sentence so it can be quoted alone."],
    priority: "medium",
    effort: "Ongoing",
    impact: "More citations to your own site.",
  },
  {
    id: "listings",
    group: "Authority",
    title: "Get listed on the review and directory sites AI cites",
    why: "Assistants lean on third-party lists and reviews. Being absent from them is the most common reason a brand isn't named.",
    steps: ["Open Citations to see which sites your assistants already cite.", "Claim or create your profile on the top ones, and complete every field.", "Ask happy customers to leave recent, specific reviews."],
    priority: "high",
    effort: "Medium",
    impact: "Higher mention rate, especially on Perplexity.",
    href: "/citations",
    cta: "See cited sites",
  },
  {
    id: "mentions",
    group: "Authority",
    title: "Earn mentions in articles and roundups",
    why: "A mention on a site assistants already trust counts for more than many posts on your own.",
    steps: ["List the articles that rank for your key questions.", "Pitch the authors with a useful angle: data, a quote or a tool.", "Contribute expert comments to journalists and newsletters in your field."],
    priority: "medium",
    effort: "Ongoing",
    impact: "More third-party citations naming you.",
  },
  {
    id: "communities",
    group: "Authority",
    title: "Take part in the communities where your customers ask",
    why: "Forums, Reddit and Q&A sites are heavily used by assistants, especially for real-world opinions.",
    steps: ["Find the threads where your questions are asked.", "Answer helpfully and disclose who you are; avoid promotion."],
    priority: "low",
    effort: "Ongoing",
    impact: "More mentions from community sources.",
  },
  {
    id: "entity",
    group: "Reputation",
    title: "Say the same facts about your brand everywhere",
    why: "Assistants cross-check. If your name, description, location and founding facts differ between sites, they hedge or leave you out.",
    steps: ["Write one short brand description and one fact sheet.", "Use them on your site, LinkedIn, directories and press pages.", "Fix outdated profiles."],
    priority: "medium",
    effort: "Quick",
    impact: "Clearer, more consistent descriptions of you.",
    href: "/entity-clarity",
    cta: "Open entity clarity",
  },
  {
    id: "reviews",
    group: "Reputation",
    title: "Collect fresh reviews and answer criticism",
    why: "Trust questions (\"is X legit?\") are answered from recent reviews. Old or negative-only reviews shape the answer.",
    steps: ["Ask for a review after every successful project or sale.", "Reply to negative reviews calmly with the facts and the fix."],
    priority: "medium",
    effort: "Ongoing",
    impact: "Better sentiment in answers.",
  },
  {
    id: "weekly",
    group: "Tracking",
    title: "Re-run your checks after every change",
    why: "AI answers vary between runs. Only repeated runs show whether a change worked.",
    steps: ["Run a check every week or two, and after publishing a new page.", "Compare the metric each improvement names before you move on."],
    priority: "medium",
    effort: "Ongoing",
    impact: "You learn what moves visibility.",
  },
  {
    id: "more-questions",
    group: "Tracking",
    title: "Track the questions your customers really ask",
    why: "Visibility on five questions isn't visibility. More real questions reveal gaps before competitors fill them.",
    steps: ["Add 10-20 questions from sales calls, support tickets and search data.", "Mark your most important ones as priority."],
    priority: "medium",
    effort: "Quick",
    impact: "A truer picture of how often you're named.",
    href: "/prompts/new",
    cta: "Add questions",
  },
  {
    id: "search-console",
    group: "Tracking",
    title: "Connect Google Search Console",
    why: "It shows the real searches people use, which are the best source of questions to track.",
    steps: ["Connect Search Console in your brand settings.", "Turn the top queries into tracked questions."],
    priority: "low",
    effort: "Quick",
    impact: "Better question ideas.",
    href: "/settings",
    cta: "Open brand settings",
  },
];

export function buildImprovements(input: {
  brandName: string;
  domain: string | null;
  metrics: RealMetrics;
  competitorCount: number;
  readiness: ReadinessReport | null;
  evidence?: Record<string, PromptEvidence>;
}): Improvement[] {
  const all: Improvement[] = [
    ...fromReadiness(input.readiness),
    ...fromMetrics(input),
    ...EVERGREEN.map((e): Improvement => ({ ...e, status: "review", source: "Best practice" })),
  ];
  const order = (s: ImprovementStatus) => (s === "todo" ? 0 : s === "review" ? 1 : 2);
  return all
    .map((x, i) => ({ x, i }))
    .sort((a, b) => order(a.x.status) - order(b.x.status) || PRIORITY_RANK[a.x.priority] - PRIORITY_RANK[b.x.priority] || a.i - b.i)
    .map(({ x }) => x);
}

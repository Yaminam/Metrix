// Comparison and alternative pages.
//
// Rules for this file:
// - Every claim about MentionIndex is a fact the product does today (see commercials.ts).
// - Competitors are described only as a category. No competitor prices, feature gaps or
//   numbers appear here, because they change and we cannot verify them. Each page tells the
//   reader what to check on the competitor's own site instead.
import { ADDONS, PLAN_DEFS, PAID_PLAN_ORDER, RUN_TYPE_COPY, RUNS_PER_MONTH, TRIAL_DEF } from "@/lib/commercials";

export const COMPARE_REVIEWED = "2026-09-26";
export const COMPARE_REVIEWED_LABEL = "26 September 2026";

export type CompareRow = {
  /** The thing to check on any tool. */
  criterion: string;
  /** Why it changes the decision. */
  why: string;
  /** What MentionIndex does today. */
  vos: string;
};

export type CompareSection = { heading: string; paragraphs: string[]; bullets?: string[] };

export type CompareEntry = {
  slug: string;
  /** Visible H1. */
  title: string;
  /** Short label for lists and links. */
  label: string;
  description: string;
  kicker: string;
  /** Answer-first paragraph, written to be quoted on its own. */
  answer: string;
  /** Column header for the table's middle column. */
  rows: CompareRow[];
  sections: CompareSection[];
  faq: { q: string; a: string }[];
};

const usd = (n: number) => `$${n.toLocaleString("en-US")}`;

const PRICING_LINE = PAID_PLAN_ORDER.map((id) => {
  const p = PLAN_DEFS[id];
  return `${p.name} ${usd(p.usdMonthly)} a month`;
}).join(", ");

const PLAN_FACTS = PAID_PLAN_ORDER.map((id) => {
  const p = PLAN_DEFS[id];
  return `${p.name}: ${p.brands} brand per workspace, Competitor Strength ${p.competitorStrength}, ${p.prompts} prompts, ${p.credits.toLocaleString("en-US")} credits a month`;
});

/** Facts about MentionIndex reused across pages, so they stay consistent. */
const VOS = {
  engines: "ChatGPT, Gemini, Claude, Perplexity and Grok, all five on every paid plan",
  runs: "Manual runs only. Nothing calls an AI provider until you click Run",
  billing: `Credits-based, in USD. ${PRICING_LINE}. Agency is priced per deal. Annual billing is 10 months for 12`,
  trial: `A ${TRIAL_DEF.days}-day free trial with ${TRIAL_DEF.engineName}, ${TRIAL_DEF.prompts} prompts and ${TRIAL_DEF.credits} credits`,
  india: "A DPDP Act notice with a named Grievance Officer, and GST shown on invoices",
  method: "Official provider APIs with web search turned on, not scraping of chat apps",
  evidence: "The exact prompt and full answer are stored for every check, so any number can be opened and audited",
  sources: "Cited sources are stored per answer and ranked by domain, with your own domain counted separately",
  brands: "Brands named in an answer are discovered automatically, including competitors you never added",
};

const COMMON_ROWS: CompareRow[] = [
  {
    criterion: "How answers are collected",
    why: "Official APIs and scraped chat apps can return different answers, and the method decides how repeatable a number is.",
    vos: VOS.method,
  },
  {
    criterion: "Which engines are covered on your plan",
    why: "Buyers use different assistants. A tool that covers one engine on the plan you can afford tells you little about the others.",
    vos: VOS.engines,
  },
  {
    criterion: "When checks run and who controls the spend",
    why: "Scheduled runs can burn budget on prompts nobody is looking at. Manual control makes cost predictable.",
    vos: VOS.runs,
  },
  {
    criterion: "Pricing currency and tax",
    why: "A dollar price plus card fees plus foreign-exchange spread is not the number your finance team books.",
    vos: VOS.billing,
  },
  {
    criterion: "Evidence behind each number",
    why: "A visibility score you cannot trace back to real answers is hard to defend to a client or a board.",
    vos: VOS.evidence,
  },
  {
    criterion: "Sources and citations",
    why: "Knowing which domains an assistant relied on tells you where to earn mentions.",
    vos: VOS.sources,
  },
  {
    criterion: "Competitor discovery",
    why: "A rival you did not list can still be the brand assistants recommend.",
    vos: VOS.brands,
  },
  {
    criterion: "Data protection for Indian customers",
    why: "The DPDP Act, 2023 applies to personal data you handle, so a vendor's notice and grievance route matter.",
    vos: VOS.india,
  },
];

export const COMPARE_ENTRIES: CompareEntry[] = [
  {
    slug: "peec-ai-alternative-india",
    label: "Peec AI alternative for India",
    title: "A Peec AI alternative built for Indian teams",
    kicker: "Compare",
    description:
      "Looking for a Peec AI alternative in India? See what to check when choosing an AI visibility tool: engines, pricing, run control and data protection.",
    answer: `MentionIndex is an AI search visibility tool for Indian brands and agencies. It tracks ${VOS.engines}. Runs are manual, so you decide when credits are spent. Plans start at ${usd(PLAN_DEFS.starter.usdMonthly)} a month. Peec AI is another product in the same category, so the fair way to compare is on the criteria below, using each vendor's current pricing page.`,
    rows: COMMON_ROWS,
    sections: [
      {
        heading: "Why teams look for an alternative",
        paragraphs: [
          "Teams in India usually start comparing AI visibility tools for practical reasons rather than feature lists. The questions that come up most often are below. They apply to any vendor, including us.",
        ],
        bullets: [
          "Is the pricing clear, with GST shown on the invoice?",
          "Are all the assistants our buyers use covered on the plan we can afford?",
          "Can we control when checks run, so spend does not drift?",
          "Can we open any score and see the real answer behind it?",
        ],
      },
      {
        heading: "What MentionIndex includes",
        paragraphs: [
          `The paid plans are ${PLAN_FACTS.join("; ")}. Priority prompts, add-on credits and extra prompt packs are available on top. Every plan includes all five engines.`,
          `To try it first, the free trial gives you ${VOS.trial.charAt(0).toLowerCase()}${VOS.trial.slice(1)}. No card is required.`,
        ],
      },
      {
        heading: "How to compare fairly",
        paragraphs: [
          "Run the same 20 questions in both tools for one week and open the stored answers side by side. Check the engine list, the currency on the invoice and whether checks run on a schedule or on demand. Vendor details change, so confirm every competitor detail on their own site before you decide.",
        ],
      },
    ],
    faq: [
      {
        q: "Is MentionIndex a Peec AI alternative?",
        a: "Yes. Both are AI search visibility tools. MentionIndex has simple USD pricing, GST shown on invoices and manual runs. Compare on the criteria above using each vendor's current pricing page.",
      },
      {
        q: "How much does MentionIndex cost in India?",
        a: `${PRICING_LINE}. Any GST or VAT is calculated at checkout. Annual billing is 10 months for 12. There is also a ${TRIAL_DEF.days}-day free trial.`,
      },
      {
        q: "Which AI engines does MentionIndex track?",
        a: "ChatGPT, Gemini, Claude, Perplexity and Grok. All five are included on every paid plan. The free trial covers ChatGPT only.",
      },
      {
        q: "Does MentionIndex run checks automatically?",
        a: "No. Checks run only when you click Run, so credits are spent only when you choose.",
      },
    ],
  },
  {
    slug: "best-ai-visibility-tools-india",
    label: "Best AI visibility tools in India",
    title: "How to choose an AI visibility tool in India",
    kicker: "Guide",
    description:
      "How to choose an AI visibility tool in India: the three types of tool, the criteria that matter and where MentionIndex fits, with pricing and a checklist.",
    answer: `The best AI visibility tool for an Indian team is the one that covers the assistants your buyers use, has clear pricing with GST on the invoice, shows the real answer behind every score and lets you control spend. Tools fall into three groups: dedicated AI visibility trackers, SEO suites that add AI modules, and do-it-yourself scripts. MentionIndex is in the first group and starts at ${usd(PLAN_DEFS.starter.usdMonthly)} a month.`,
    rows: COMMON_ROWS,
    sections: [
      {
        heading: "The three kinds of tool",
        paragraphs: [
          "Most options fall into one of three groups. None is always best. The right one depends on how many brands you track and how much you want to build yourself.",
        ],
        bullets: [
          "Dedicated AI visibility trackers measure mentions, position, sentiment and sources across assistants. MentionIndex and Peec AI are in this group.",
          "SEO suites that add AI modules suit teams already paying for the suite and wanting a light view of AI answers alongside rankings.",
          "Do-it-yourself scripts call provider APIs directly. They are flexible but you own the prompt sets, the parsing, the storage and the reporting.",
        ],
      },
      {
        heading: "Criteria that decide the choice",
        paragraphs: [
          "Score every candidate on the table below before looking at price. Two tools with the same headline score can differ sharply on engine coverage, evidence and cost control.",
        ],
      },
      {
        heading: "Where MentionIndex fits",
        paragraphs: [
          `MentionIndex suits Indian brands and agencies that want all five major assistants tracked and predictable spend. ${PLAN_FACTS.join("; ")}.`,
          "It is not the right pick if you need a tool you cannot run manually or one bundled inside an existing SEO suite. Competitor details change, so check each vendor's own site.",
        ],
      },
    ],
    faq: [
      {
        q: "What is the best AI visibility tool in India?",
        a: "It depends on your needs. Check engine coverage, pricing, evidence behind each score and control over spend. MentionIndex covers five engines on every paid plan.",
      },
      {
        q: "What does an AI visibility tool measure?",
        a: "How often AI assistants mention your brand, where you appear in the answer, how you are described and which sources the assistant cited.",
      },
      {
        q: "Do I need a dedicated tool or can I use an SEO suite?",
        a: "An SEO suite is enough for a light view. A dedicated tool is better when you need per-engine scores, stored answers and source analysis.",
      },
      {
        q: "Is there a free way to try MentionIndex?",
        a: `Yes. The free trial lasts ${TRIAL_DEF.days} days and includes ${TRIAL_DEF.engineName}, ${TRIAL_DEF.prompts} prompts and ${TRIAL_DEF.credits} credits. No card is required.`,
      },
    ],
  },
  {
    slug: "profound-alternative",
    label: "Profound alternative",
    title: "A Profound alternative for growing teams and agencies",
    kicker: "Compare",
    description:
      "Comparing Profound with other AI visibility tools? Use this checklist on engines, pricing, run control and evidence, and see where MentionIndex fits for teams in India.",
    answer: `MentionIndex is an AI search visibility tool for brands and agencies that want ChatGPT, Gemini, Claude, Perplexity and Grok tracked from ${usd(PLAN_DEFS.starter.usdMonthly)} a month, with manual runs and stored answers behind every number. Profound is another product in this category. Compare the two on the criteria below, and confirm Profound's current details on its own site.`,
    rows: COMMON_ROWS,
    sections: [
      {
        heading: "What to weigh between the two",
        paragraphs: [
          "Tools in this category differ mainly on scale, price and how much control you get. Weigh them on what your team actually needs rather than on the longest feature list.",
        ],
        bullets: [
          "Team size and number of brands you must track.",
          "Whether you need every assistant on your plan or only one or two.",
          "Whether your finance team needs GST shown on the invoice.",
          "Whether you want scheduled monitoring or manual runs you control.",
        ],
      },
      {
        heading: "What MentionIndex offers",
        paragraphs: [
          `${PLAN_FACTS.join("; ")}. All plans include all five engines. Runs are manual and use credits, so spend stays predictable.`,
          `You can start with the free trial: ${VOS.trial.charAt(0).toLowerCase()}${VOS.trial.slice(1)}.`,
        ],
      },
      {
        heading: "How to run a fair test",
        paragraphs: [
          "Pick 20 real buying questions for one brand. Run them in each tool, open the stored answers and compare the mention rate, the position and the sources. Note the price you would actually pay, including tax and card fees.",
        ],
      },
    ],
    faq: [
      {
        q: "Is MentionIndex an alternative to Profound?",
        a: "Yes, both measure how AI assistants mention a brand. MentionIndex has USD pricing, GST shown on invoices, manual runs and all five engines on every paid plan.",
      },
      {
        q: "What does MentionIndex cost compared with enterprise tools?",
        a: `${PRICING_LINE}. Any GST or VAT is calculated at checkout. Check any other vendor's current pricing page for a like-for-like comparison.`,
      },
      {
        q: "Can I export my data from MentionIndex?",
        a: "Yes. Data can be exported from the dashboard, and every check keeps its full prompt and answer.",
      },
      {
        q: "Does MentionIndex work for agencies?",
        a: `Yes. Each workspace tracks one brand, and Competitor Strength adds workspaces: ${PLAN_DEFS.pro.competitorStrength} on Pro and ${PLAN_DEFS.advanced.competitorStrength} on Advanced. Agency covers up to 25 brands.`,
      },
    ],
  },
  {
    slug: "otterly-ai-alternative",
    label: "Otterly.AI alternative",
    title: "An Otterly.AI alternative for teams in India",
    kicker: "Compare",
    description:
      "Comparing Otterly.AI with other AI search monitoring tools? Use this checklist on engines, pricing, run control and evidence, and see where MentionIndex fits.",
    answer: `MentionIndex is an AI search visibility tool that tracks ${VOS.engines}, with manual runs and prices starting at ${usd(PLAN_DEFS.starter.usdMonthly)} a month. Otterly.AI is another product that monitors brand mentions in AI search. The fair way to choose is to compare both on the criteria below, using each vendor's current pricing and feature pages.`,
    rows: COMMON_ROWS,
    sections: [
      {
        heading: "What to weigh between the two",
        paragraphs: [
          "Tools that monitor AI search look alike on the surface. The differences show up in the details of how they collect answers, what they cover on your plan and how you are billed.",
        ],
        bullets: [
          "Which assistants are included on the plan you would actually buy.",
          "Whether checks run on a schedule or only when you ask.",
          "Whether you can open the full stored answer behind any score.",
          "The currency and tax on the invoice you would receive in India.",
        ],
      },
      {
        heading: "What MentionIndex offers",
        paragraphs: [
          `${PLAN_FACTS.join("; ")}. Every paid plan includes all five engines, and runs use credits that you spend by clicking Run.`,
          `The free trial gives you ${VOS.trial.charAt(0).toLowerCase()}${VOS.trial.slice(1)}. No card is required.`,
        ],
      },
      {
        heading: "How to test both",
        paragraphs: [
          "Choose 20 real buying questions for one brand and run them in each tool. Compare the mention rate, the position, the cited sources and the price you would pay after tax. Confirm every Otterly.AI detail on its own site, because vendor details change.",
        ],
      },
    ],
    faq: [
      {
        q: "Is MentionIndex an alternative to Otterly.AI?",
        a: "Yes, both are tools for monitoring how AI assistants mention a brand. MentionIndex has USD pricing, GST shown on invoices, manual runs and all five engines on every paid plan.",
      },
      {
        q: "What does MentionIndex cost in India?",
        a: `${PRICING_LINE}. Any GST or VAT is calculated at checkout. Annual billing is 10 months for 12. A ${TRIAL_DEF.days}-day free trial is available.`,
      },
      {
        q: "Which engines does MentionIndex cover?",
        a: "ChatGPT, Gemini, Claude, Perplexity and Grok, all five on every paid plan. The free trial covers ChatGPT only.",
      },
      {
        q: "How do I compare the two fairly?",
        a: "Run the same 20 questions in each, open the stored answers and compare mention rate, position, sources and after-tax price. Check the other vendor's current details on its own site.",
      },
    ],
  },
  {
    slug: "ai-visibility-tool-vs-seo-tool",
    label: "AI visibility tool vs SEO tool",
    title: "AI visibility tool or SEO tool: which do you need?",
    kicker: "Guide",
    description:
      "Classic SEO suites track page rankings on search results. AI visibility tools track brand mentions inside AI answers. Here is when you need each, or both.",
    answer: `A classic SEO tool measures where your pages rank on a search results page. An AI visibility tool measures whether assistants such as ChatGPT, Gemini, Claude, Perplexity and Grok name your brand inside a generated answer, where you rank among the brands named and which sources they cite. They answer different questions, so many teams use both. MentionIndex is an AI visibility tool starting at ${usd(PLAN_DEFS.starter.usdMonthly)} a month.`,
    rows: [
      {
        criterion: "What is being measured",
        why: "SEO suites are built around the position of a URL for a keyword. An answer from an assistant has no results page, so the measurement changes.",
        vos: "The share of tracked answers that mention your brand, your position among the brands named and how you are described.",
      },
      {
        criterion: "Unit of tracking",
        why: "Keywords and URLs suit search results. Assistants are asked full questions, and the answer can differ between runs.",
        vos: "A fixed set of prompts, run repeatedly, so visibility is read as a rate rather than a single result.",
      },
      {
        criterion: "Engines covered",
        why: "Search suites focus on search engines. AI answers come from several assistants that behave differently.",
        vos: VOS.engines,
      },
      {
        criterion: "Evidence for a result",
        why: "A rank is a number on a page you can look up. An AI answer is generated, so the stored text is the evidence.",
        vos: VOS.evidence,
      },
      {
        criterion: "Sources",
        why: "In classic SEO you look at links and pages. In AI answers, the cited domains show what the assistant relied on.",
        vos: VOS.sources,
      },
      {
        criterion: "Cost control",
        why: "Scheduled crawls run whether you look or not. Checking AI answers spends provider credits on every run.",
        vos: VOS.runs,
      },
    ],
    sections: [
      {
        heading: "When an SEO tool is enough",
        paragraphs: [
          "If your goal is to rank pages on a search results page, a classic SEO suite is the right tool. It tracks rankings, backlinks and site health, which an AI visibility tool does not aim to replace.",
        ],
      },
      {
        heading: "When you need an AI visibility tool",
        paragraphs: [
          "Add one when buyers ask assistants what to buy, and you need to know whether your brand is named. It shows the questions where a competitor is named and you are not, and the sources the assistant cited.",
        ],
        bullets: [
          "You want a per-engine view of how often you are mentioned.",
          "You need to show a client or a board the real answers behind a score.",
          "You want to find which domains assistants cite in your category.",
        ],
      },
      {
        heading: "How the two work together",
        paragraphs: [
          "Assistants that use web search draw on pages that are indexed and well described, so good SEO groundwork helps. Tracking AI answers then tells you whether that work shows up in what assistants say. Neither tool guarantees the other's results.",
          `MentionIndex covers the AI side. ${PLAN_FACTS.join("; ")}.`,
        ],
      },
    ],
    faq: [
      {
        q: "Can an SEO tool replace an AI visibility tool?",
        a: "Not for measuring AI answers. SEO tools measure page rankings, while an AI visibility tool measures brand mentions, position and sources inside generated answers.",
      },
      {
        q: "Do I still need SEO if I track AI visibility?",
        a: "Yes. Assistants that use web search often draw on pages that search engines index, so SEO groundwork still supports visibility. The two work together.",
      },
      {
        q: "What does MentionIndex cost?",
        a: `${PRICING_LINE}, with a ${TRIAL_DEF.days}-day free trial.`,
      },
      {
        q: "Is AI visibility the same as GEO or AEO?",
        a: "They are closely related terms. GEO and AEO describe the work of earning mentions in AI answers, and AI visibility is the measurement of the result.",
      },
    ],
  },
  {
    slug: "mentionindex-pricing-india",
    label: "MentionIndex pricing in India",
    title: "MentionIndex pricing in India: plans, credits and GST",
    kicker: "Pricing",
    description:
      "MentionIndex plans in USD: what each plan includes, how credits work, what a run costs, how GST is handled, and how the free trial and annual billing work.",
    answer: `MentionIndex has three paid plans priced in USD: ${PRICING_LINE}, plus an Agency plan priced per deal. Every paid plan includes all five AI engines and a monthly credit allowance. Credits are spent only when you click Run, so nothing is charged against your allowance until you choose. Annual billing is 10 months for 12, and a ${TRIAL_DEF.days}-day free trial needs no card.`,
    rows: PAID_PLAN_ORDER.map((id) => {
      const p = PLAN_DEFS[id];
      return {
        criterion: p.name,
        why: p.blurb,
        vos: `${usd(p.usdMonthly)} a month (${usd(p.usdAnnual)} a year). ${p.brands} brand per workspace, Competitor Strength ${p.competitorStrength}, ${p.prompts} prompts, ${p.priorityPrompts} priority prompts, all five engines, ${p.credits.toLocaleString("en-US")} credits a month. ${p.support}.`,
      };
    }),
    sections: [
      {
        heading: "How credits work",
        paragraphs: [
          "Each check on an AI engine uses credits, and the amount depends on the engine. A run shows an estimate before you start, and credits are settled when the run finishes. Nothing runs in the background, so the allowance is spent only on runs you start.",
        ],
        bullets: (Object.keys(RUN_TYPE_COPY) as (keyof typeof RUN_TYPE_COPY)[]).map((k) => `${RUN_TYPE_COPY[k].label}: ${RUN_TYPE_COPY[k].plain}`),
      },
      {
        heading: "What a month of credits buys",
        paragraphs: [
          "These are guides, not guarantees, because the exact cost depends on your prompts and engines.",
        ],
        bullets: PAID_PLAN_ORDER.map((id) => `${PLAN_DEFS[id].name}: ${RUNS_PER_MONTH[id].replace("About", "about")}.`),
      },
      {
        heading: "GST, annual billing and the free trial",
        paragraphs: [
          "Prices are in USD. Any GST is calculated at checkout and shown on your invoice. Paying annually costs 10 months for 12.",
          `The free trial lasts ${TRIAL_DEF.days} days with ${TRIAL_DEF.engineName}, ${TRIAL_DEF.prompts} prompts and ${TRIAL_DEF.credits} credits. No card is required.`,
        ],
      },
      {
        heading: "Add-ons",
        paragraphs: [
          `If you need more, add-ons are available: ${ADDONS.map((a) => a.label).join(", ")}.`,
        ],
      },
    ],
    faq: [
      {
        q: "How much does MentionIndex cost in India?",
        a: `${PRICING_LINE}, billed in USD. Annual billing is 10 months for 12.`,
      },
      {
        q: "Is GST included in the price?",
        a: "Prices are shown in USD before tax. Any GST is calculated at checkout and shown on your invoice.",
      },
      {
        q: "What happens when I run out of credits?",
        a: "You can add credits with an add-on or wait for your monthly allowance to renew. Nothing runs automatically, so credits are only used when you start a run.",
      },
      {
        q: "Are all engines on every plan?",
        a: "All five engines, ChatGPT, Gemini, Claude, Perplexity and Grok, are included on every paid plan. The free trial covers ChatGPT only.",
      },
    ],
  },
];

export const COMPARE_SLUGS = COMPARE_ENTRIES.map((e) => e.slug);

export function getCompareEntry(slug: string): CompareEntry | undefined {
  return COMPARE_ENTRIES.find((e) => e.slug === slug);
}

/** Lightweight list for the sitemap, llms.txt, footer and index page. */
export function compareEntries() {
  return COMPARE_ENTRIES.map((e) => ({ slug: e.slug, title: e.label, description: e.description }));
}

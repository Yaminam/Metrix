import { PLAN_DEFS, TRIAL_DEF } from "@/lib/billing/commercials";

/**
 * FAQ for /platform/get-a-free-brand-report. Plain data (no "use client") so the page can also feed it to the
 * FAQPage JSON-LD. Numbers come from the app's commercials so answers stay true when plans change.
 */

export type FaqVisual = "trial" | "engines" | "plans";
export type FaqItem = { q: string; a: string; visual?: FaqVisual };

const { starter, pro, advanced } = PLAN_DEFS;

export const FREE_REPORT_FAQ: FaqItem[] = [
  {
    q: "Is the brand report really free?",
    a: `Yes. It runs on a ${TRIAL_DEF.days}-day free trial with no card: ${TRIAL_DEF.brands} brand, ${TRIAL_DEF.prompts} buyer questions and ${TRIAL_DEF.credits} credits on ChatGPT. When the trial ends, you choose a plan to keep running checks. There is one free trial per person.`,
    visual: "trial",
  },
  {
    q: "What do I need to get started?",
    a: "Your website and an email address. We read your homepage, draft a brand profile (name, category, market), find your competitors and suggest the questions buyers ask in your category. You review everything before the first check runs.",
  },
  {
    q: "Which AI assistants are included?",
    a: "The free report runs on ChatGPT. Paid plans track ChatGPT, Gemini, Claude, Perplexity and Grok, so you can see where each one names you and where it does not.",
    visual: "engines",
  },
  {
    q: "How do you get the answers?",
    a: "Through each assistant's official API. Nothing is scraped from the chat apps. Every answer is stored word for word, with the model that answered, the date and the sources it cited.",
  },
  {
    q: "Do checks run on their own?",
    a: "No. You start every check yourself from your dashboard, on any plan, so you always know what was asked and when. Results arrive as each assistant answers.",
  },
  {
    q: "How is this different from a paid plan?",
    a: `Paid plans add all five assistants, more questions, extra workspaces for competitors (Competitor Strength) and a monthly credit allowance: Starter covers ${starter.brands} brand and ${starter.prompts} questions, Pro adds Competitor Strength ${pro.competitorStrength} and ${pro.prompts} questions, Advanced Competitor Strength ${advanced.competitorStrength} and ${advanced.prompts}. Pro and Advanced also run stronger AI models. They also unlock reports, exports and share links, white-label reports, API access and AI crawler analytics.`,
    visual: "plans",
  },
];

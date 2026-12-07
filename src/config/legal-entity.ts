import { SITE_NAME } from "./site";

/**
 * Facts the legal pages quote. Everything here is deliberately overridable by
 * env so the registered details can be set without a code change. Fill these
 * in (NEXT_PUBLIC_LEGAL_*) before launch: they appear on the public pages.
 */
export const LEGAL = {
  product: SITE_NAME,
  entity: process.env.NEXT_PUBLIC_LEGAL_ENTITY ?? "Mobility Inclusive Private Limited",
  gstin: process.env.NEXT_PUBLIC_LEGAL_GSTIN ?? "09AAECI2046R3Z1",
  address: process.env.NEXT_PUBLIC_LEGAL_ADDRESS ?? "3/3, MCD Flat, Andrews Ganj, South Delhi, New Delhi, Delhi 110094, India",
  email: process.env.NEXT_PUBLIC_LEGAL_EMAIL ?? "legal@haylow.ai",
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "info@haylow.ai",
  billingEmail: process.env.NEXT_PUBLIC_BILLING_EMAIL ?? "billing@haylow.ai",
  securityEmail: process.env.NEXT_PUBLIC_SECURITY_EMAIL ?? "security@haylow.ai",
  grievanceOfficer: process.env.NEXT_PUBLIC_GRIEVANCE_OFFICER ?? "Ruby Rawat",
  grievanceEmail: process.env.NEXT_PUBLIC_GRIEVANCE_EMAIL ?? "ruby@garagecollective.agency",
  jurisdiction: process.env.NEXT_PUBLIC_LEGAL_JURISDICTION ?? "Noida, Uttar Pradesh",
  updated: "September 2026",
} as const;

export type LegalSection = { h: string; p?: string[]; ul?: string[] };

export type LegalDoc = {
  slug: string;
  path: string;
  title: string;
  short: string;
  description: string;
  sections: LegalSection[];
  note?: string;
};

export const SUBPROCESSORS: { name: string; purpose: string; region: string }[] = [
  { name: "Supabase", purpose: "Database, authentication and file storage", region: "Singapore (Asia-Pacific)" },
  { name: "Dodo Payments", purpose: "Payment processing and merchant of record (cards and local payment methods, tax and invoices). We do not see or store your payment details", region: "Global" },
  { name: "OpenAI", purpose: "Runs your prompts on ChatGPT models", region: "As per OpenAI's API terms" },
  { name: "Google (Gemini)", purpose: "Runs your prompts on Gemini models; answer analysis fallback", region: "As per Google's API terms" },
  { name: "Anthropic", purpose: "Runs your prompts on Claude models; answer analysis", region: "As per Anthropic's API terms" },
  { name: "Perplexity", purpose: "Runs your prompts on Perplexity", region: "As per Perplexity's API terms" },
  { name: "xAI", purpose: "Runs your prompts on Grok", region: "As per xAI's API terms" },
  { name: "Resend", purpose: "Transactional email (billing reminders, notifications)", region: "As per Resend's terms" },
  { name: "Google Analytics", purpose: "Website analytics (only after you accept cookies)", region: "As per Google's terms" },
  { name: "Microsoft Clarity", purpose: "Anonymous session replays on public pages (only after you accept cookies)", region: "As per Microsoft's terms" },
];

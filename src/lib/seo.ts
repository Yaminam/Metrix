// Shared structured data for the public pages.
//
// Everything here is written as one connected schema.org graph: a single
// Organization, WebSite and SoftwareApplication node that every page points
// back at by @id, plus per-page WebPage / FAQPage / BreadcrumbList nodes.
// Assistants and crawlers that read JSON-LD then see one entity (Metrix)
// described consistently across the site instead of eleven unrelated pages.
//
// Rule for this file: only claims we can stand behind. No ratings, no review
// counts, no customer numbers.

import { SITE_NAME, SITE_TAGLINE, SITE_URL } from "@/config/site";
import { LEGAL } from "@/config/legal-entity";
import { PLAN_DEFS, TRIAL_DEF, type PaidPlanId } from "@/lib/billing/commercials";

export const ORG_ID = `${SITE_URL}/#organization`;
export const SITE_ID = `${SITE_URL}/#website`;
export const APP_ID = `${SITE_URL}/#software`;

const DESCRIPTION =
  `${SITE_NAME} tracks how often ChatGPT, Gemini, Claude, Perplexity and Grok mention your brand, where you rank inside those answers, how you are described, and which sources the assistants cited.`;

export const SOCIAL_PROFILES = ["https://www.linkedin.com/company/haylow-ai/", "https://www.instagram.com/haylow.ai/"];

export type JsonLdNode = Record<string, unknown>;

/** Date the marketing pages were last substantively edited. Used for sitemap lastmod and WebPage dateModified. */
export const CONTENT_UPDATED_ISO = "2026-10-04";

export function organizationNode(): JsonLdNode {
  return {
    "@type": "Organization",
    "@id": ORG_ID,
    name: SITE_NAME,
    url: SITE_URL,
    legalName: LEGAL.entity,
    slogan: SITE_TAGLINE,
    description: DESCRIPTION,
    address: { "@type": "PostalAddress", streetAddress: "3/3, MCD Flat, Andrews Ganj, South Delhi", addressLocality: "New Delhi", addressRegion: "Delhi", postalCode: "110094", addressCountry: "IN" },
    logo: { "@type": "ImageObject", url: `${SITE_URL}/icon.svg` },
    areaServed: "IN",
    // Official profiles elsewhere on the web. They let search engines and AI systems tie these accounts to this one
    // organisation. Add more here (GitHub, Crunchbase, G2) as they exist.
    sameAs: SOCIAL_PROFILES,
    knowsAbout: ["AI search visibility", "Generative engine optimization", "Answer engine optimization", "AI brand monitoring", "AI citation tracking"],
  };
}

export function websiteNode(): JsonLdNode {
  return {
    "@type": "WebSite",
    "@id": SITE_ID,
    url: SITE_URL,
    name: SITE_NAME,
    description: DESCRIPTION,
    publisher: { "@id": ORG_ID },
    inLanguage: "en",
  };
}

/** The product itself. Prices come from the same plan table the app enforces. */
export function softwareApplicationNode(
  plans: { plan: string; monthly_price_usd: number | null }[] = [],
): JsonLdNode {
  const priced = plans.filter((p) => typeof p.monthly_price_usd === "number");
  const offer = (name: string, price: number, currency: "USD", description: string) => ({
    "@type": "Offer",
    name: `${name} (${currency})`,
    price: String(price),
    priceCurrency: currency,
    category: "SaaS subscription",
    url: `${SITE_URL}/#pricing`,
    availability: "https://schema.org/InStock",
    description,
    priceSpecification: {
      "@type": "UnitPriceSpecification",
      price: String(price),
      priceCurrency: currency,
      billingDuration: 1,
      unitCode: "MON",
    },
  });

  const offers = priced.flatMap((p) => {
    const def = PLAN_DEFS[p.plan as PaidPlanId];
    const label = `${p.plan.charAt(0).toUpperCase()}${p.plan.slice(1)}`;
    if (!def) return [offer(label, p.monthly_price_usd as number, "USD", `${label} plan, billed monthly.`)];
    const what = `${def.brands} brand per workspace, Competitor Strength ${def.competitorStrength}, ${def.prompts} tracked prompts, all five AI engines, ${def.credits} run credits a month.`;
    return [offer(def.name, def.usdMonthly, "USD", what)];
  });
  if (priced.length) {
    offers.unshift({
      ...offer("Free trial", 0, "USD", `${TRIAL_DEF.days}-day free trial: ${TRIAL_DEF.engineName} only, ${TRIAL_DEF.prompts} prompts, ${TRIAL_DEF.credits} credits. No card required.`),
      name: "Free trial",
    });
  }

  return {
    "@type": "SoftwareApplication",
    "@id": APP_ID,
    name: SITE_NAME,
    url: SITE_URL,
    applicationCategory: "BusinessApplication",
    applicationSubCategory: "AI search visibility and brand monitoring",
    operatingSystem: "Web browser",
    description: DESCRIPTION,
    publisher: { "@id": ORG_ID },
    featureList: [
      "AI visibility tracking across five assistants",
      "Position and ranking inside AI answers",
      "Share of voice against tracked competitors",
      "Citation and source tracking",
      "Sentiment on every brand mention",
      "Query fan-out analysis",
      "Branded PDF and CSV reporting",
    ],
    ...(offers.length ? { offers } : {}),
  };
}

export function breadcrumbNode(trail: { name: string; path: string }[]): JsonLdNode {
  return {
    "@type": "BreadcrumbList",
    itemListElement: trail.map((step, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: step.name,
      item: `${SITE_URL}${step.path}`,
    })),
  };
}

export function faqNode(items: { q: string; a: string }[]): JsonLdNode {
  return {
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };
}

/**
 * A page node wired into the graph, with the answer-first summary exposed as
 * `abstract` so an assistant reading only the structured data still gets the
 * one-paragraph answer the page leads with.
 */
export function webPageNode(opts: {
  url: string;
  name: string;
  description: string;
  summary?: string;
  primaryTopic?: string;
  keywords?: string[];
}): JsonLdNode {
  return {
    "@type": "WebPage",
    "@id": `${opts.url}#webpage`,
    url: opts.url,
    name: opts.name,
    description: opts.description,
    ...(opts.summary ? { abstract: opts.summary } : {}),
    ...(opts.keywords?.length ? { keywords: opts.keywords.join(", ") } : {}),
    dateModified: CONTENT_UPDATED_ISO,
    isPartOf: { "@id": SITE_ID },
    about: { "@id": APP_ID },
    publisher: { "@id": ORG_ID },
    inLanguage: "en",
    ...(opts.primaryTopic ? { mainEntity: { "@type": "Thing", name: opts.primaryTopic } } : {}),
  };
}

/** Meta descriptions over ~160 characters get cut in results: end at a sentence or word boundary. */
export function metaDescription(text: string, max = 160): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  const sentence = head.lastIndexOf(". ");
  if (sentence >= 90) return head.slice(0, sentence + 1);
  return `${head.slice(0, max - 3).replace(/[\s,;:]+\S*$/, "")}...`;
}

/** Wraps nodes into a single `@graph` document. */
export function graph(...nodes: JsonLdNode[]) {
  return { "@context": "https://schema.org", "@graph": nodes };
}

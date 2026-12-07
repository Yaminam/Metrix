import { callGeminiStructured } from "@/server/engines/gemini-structured";
import {
  type PromptTemplate,
  PROMPT_TEMPLATE_CATEGORIES,
  fillTemplate,
  SUGGESTION_RECOMMEND_COUNT,
  SUGGESTION_SELECT_LIMIT,
} from "@/lib/prompts/templates";
import { loadTemplates } from "@/server/prompts/templates-db";
import { marketPhrase, defaultTimezoneForCountry, COUNTRY_OPTIONS } from "@/config/countries";
import { validateQuestionTexts } from "@/server/prompts/suggest";

export type BrandProfileDraft = {
  companyName: string;
  category: string;
  description: string;
  country: string;
  language: string;
  timezone: string;
  aliases: string[];
};

export type CompetitorDraft = {
  name: string;
  domain: string;
  description: string;
};

const FALLBACK_COUNTRY = "US";
const FALLBACK_LANGUAGE = "en";

// Country-code top-level domains for the markets the product supports. A generic TLD (.com, .ai, .io)
// says nothing about the market, so it falls through to the default.
const TLD_COUNTRY: Record<string, string> = { in: "IN", uk: "GB", au: "AU", ca: "CA", de: "DE", fr: "FR", es: "ES", it: "IT", nl: "NL", br: "BR", mx: "MX", sg: "SG", ae: "AE", za: "ZA", jp: "JP", us: "US" };

/** Best guess of a brand's market from its domain when nothing else is known ("acme.co.in" is India). */
export function countryFromDomain(domain: string): string {
  const host = domain.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/?#:]/)[0] ?? "";
  const tld = host.split(".").pop() ?? "";
  const code = TLD_COUNTRY[tld];
  return code && COUNTRY_OPTIONS.some((c) => c.code === code) ? code : FALLBACK_COUNTRY;
}

function titleCaseFromDomain(domain: string, path = ""): string {
  // A brand that lives inside a parent site is named by its page ("/caprese" -> "Caprese"), not by the parent's domain.
  const segment = path.split("/").filter(Boolean).pop()?.replace(/\.[a-z0-9]+$/, "").replace(/[-_]+/g, " ").trim();
  const label = segment || domain.split(".")[0] || domain;
  return label.replace(/(^|\s)([a-z])/g, (_m, sp: string, ch: string) => sp + ch.toUpperCase());
}

const PROFILE_SCHEMA = {
  type: "object",
  properties: {
    company_name: { type: "string" },
    category: { type: "string", description: "Short industry/category label, 2-4 words, e.g. 'Software services'" },
    description: { type: "string", description: "Plain-language company description, under 500 characters" },
    country: { type: "string", description: "ISO 3166-1 alpha-2 country code, e.g. 'US', 'IN', 'GB'" },
    language: { type: "string", description: "ISO 639-1 language code, e.g. 'en', 'es', 'fr'" },
    aliases: {
      type: "array",
      items: { type: "string" },
      maxItems: 5,
      description: "Alternate short names or abbreviations an AI model might use for this brand",
    },
    competitors: {
      type: "array",
      minItems: 0,
      maxItems: 5,
      items: {
        type: "object",
        properties: {
          name: { type: "string", description: "The competing company's real, actual name" },
          domain: { type: "string", description: "Its real website domain, e.g. 'competitor.com', no https:// or path" },
          description: {
            type: "string",
            description: "One short factual sentence on what they do and how they compete, under 140 characters",
          },
        },
        required: ["name", "domain", "description"],
      },
      description:
        "Up to 5 real, well-known direct competitors in the same category. Only include a company if you are confident it actually exists and actually competes here - never invent a plausible-sounding name. Return fewer than 5, or an empty array, rather than guess.",
    },
  },
  required: ["company_name", "category", "description", "country", "language", "aliases", "competitors"],
};

function normalizeCompetitorDomain(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/.*$/, "");
}

// Draft a starting brand profile from a domain (+ optional scraped homepage
// meta as grounding). Always returns something usable - on any Gemini
// failure (no key, quota, bad response) this falls back to a plain
// domain-derived guess so onboarding never hard-blocks, but flags
// `aiGenerated: false` so the UI can be honest that it's an unaided guess
// rather than pretending the AI drafted it.
export async function draftBrandProfile(
  domain: string,
  scraped: { title: string | null; description: string | null } | null,
  // The brand's page inside the site ("/caprese"), when it is not the whole site.
  path = "",
): Promise<{ profile: BrandProfileDraft; competitors: CompetitorDraft[]; aiGenerated: boolean }> {
  const guessedCountry = countryFromDomain(domain);
  const fallback: BrandProfileDraft = {
    companyName: titleCaseFromDomain(domain, path),
    category: "",
    description: "",
    country: guessedCountry,
    language: FALLBACK_LANGUAGE,
    timezone: defaultTimezoneForCountry(guessedCountry),
    aliases: [],
  };

  try {
    const where = path ? "Brand page" : "Homepage";
    const context = scraped
      ? `${where} title: ${scraped.title ?? "(none)"}\n${where} meta description: ${scraped.description ?? "(none)"}`
      : "No page content could be fetched - infer only from the domain name itself, and keep the description general.";
    const scope = path
      ? `\nThe brand lives at ${domain}${path}, inside a larger site. Profile the brand on that page, not the company that owns the site, and do not list that site's other brands as competitors.`
      : "";

    const { data } = await callGeminiStructured(
      "You draft a starting company profile for a brand-monitoring tool, based on a domain name and (if available) its homepage content. Be concise and factual; if you're not confident about a detail, make a reasonable, clearly generic guess rather than inventing specifics. Never invent a contact email, phone number, or specific financial figures. For competitors, only name real companies you're confident actually exist and actually compete in this space - it's fine to return fewer than the max, or none, if you aren't sure.",
      `Domain: ${domain}${path}\n${context}${scope}`,
      PROFILE_SCHEMA,
    );

    const d = data as Partial<{
      company_name: string;
      category: string;
      description: string;
      country: string;
      language: string;
      aliases: string[];
      competitors: { name?: string; domain?: string; description?: string }[];
    }>;

    if (!d.company_name) return { profile: fallback, competitors: [], aiGenerated: false };

    const ownDomain = normalizeCompetitorDomain(domain);
    const seenDomains = new Set<string>();
    const competitors: CompetitorDraft[] = (d.competitors ?? [])
      .filter((c): c is { name: string; domain: string; description?: string } => Boolean(c.name && c.domain))
      .map((c) => ({
        name: c.name.trim(),
        domain: normalizeCompetitorDomain(c.domain),
        description: (c.description ?? "").trim().slice(0, 140),
      }))
      .filter((c) => c.domain && c.domain !== ownDomain)
      .filter((c) => (seenDomains.has(c.domain) ? false : (seenDomains.add(c.domain), true)))
      .slice(0, 5);

    const country = (d.country ?? guessedCountry).toUpperCase().slice(0, 2);
    return {
      profile: {
        companyName: d.company_name,
        category: d.category ?? "",
        description: (d.description ?? "").slice(0, 500),
        country,
        language: (d.language ?? FALLBACK_LANGUAGE).toLowerCase().slice(0, 2),
        timezone: defaultTimezoneForCountry(country),
        aliases: (d.aliases ?? []).filter(Boolean).slice(0, 5),
      },
      competitors,
      aiGenerated: true,
    };
  } catch (err) {
    // Logged so a missing GOOGLE_API_KEY or a quota error is visible to whoever runs the server.
    console.error("draftBrandProfile: AI draft failed, using the domain-only guess:", err instanceof Error ? err.message : err);
    return { profile: fallback, competitors: [], aiGenerated: false };
  }
}

const PROMPTS_SCHEMA = {
  type: "object",
  properties: {
    prompts: {
      type: "array",
      minItems: 8,
      maxItems: SUGGESTION_RECOMMEND_COUNT,
      items: {
        type: "object",
        properties: {
          text: { type: "string", description: "The question itself" },
          category: { type: "string", enum: [...PROMPT_TEMPLATE_CATEGORIES] },
        },
        required: ["text", "category"],
      },
      description: `Exactly ${SUGGESTION_RECOMMEND_COUNT} natural questions a buyer might ask an AI assistant that could plausibly surface this company, spread across the given category options`,
    },
  },
  required: ["prompts"],
};

export type PromptCandidate = { text: string; category: string };
export type PromptCandidates = { candidates: PromptCandidate[]; isTemplateBased: boolean; maxSelectable: number };

// Round-robins across the 8 topic categories, taking a different template
// from each pass, until `count` distinct prompts are collected - with 10+
// templates per category now, this reaches SUGGESTION_RECOMMEND_COUNT (10)
// as two templates each from the first two categories rather than stalling
// at 8 (one per category).
function templateCandidates(category: string, country: string, count: number, templates: PromptTemplate[]): PromptCandidate[] {
  // Fold the market straight into the noun phrase that fills {category} -
  // "CRM software in India" - rather than appending "in India" to the whole
  // sentence, which reads badly on templates that already end in "in 2026?"
  // etc. Every template's placeholder sits where a locative modifier is
  // grammatically fine right after it, so this stays natural across the
  // whole library without needing per-template handling.
  const localizedCategory = `${category} in ${marketPhrase(country)}`;

  const result: PromptCandidate[] = [];
  const used = new Set<string>();

  while (result.length < count) {
    let addedThisPass = false;
    for (const cat of PROMPT_TEMPLATE_CATEGORIES) {
      if (result.length >= count) break;
      const template = templates.find((t) => t.category === cat && !used.has(t.id));
      if (!template) continue;
      used.add(template.id);
      result.push({ text: fillTemplate(template.text, localizedCategory), category: cat });
      addedThisPass = true;
    }
    if (!addedThisPass) break; // ran out of templates across every category
  }

  return result;
}

// Trial workspaces can only save prompts that match the fixed template
// library (see prompt-templates.ts / addPrompt's matchesAnyTemplate check),
// so their candidates are deterministic template fills - no Gemini call
// needed, and every candidate is guaranteed to pass that validation later.
// Paid plans get real free-form AI-generated candidates, each still tagged
// with one of the same 8 categories so the Prompts page's topic filter and
// category chart work the same way regardless of how a prompt was created.
// Every plan recommends the same SUGGESTION_RECOMMEND_COUNT candidates and
// caps selection at SUGGESTION_SELECT_LIMIT - that's about keeping one
// suggestion round manageable, not the account's overall prompt limit.
export async function draftPromptCandidates(
  plan: string,
  profile: { companyName: string; domain?: string | null; category: string; description: string; country: string },
): Promise<PromptCandidates> {
  const category = profile.category.trim() || "products";
  const country = profile.country || FALLBACK_COUNTRY;
  const market = marketPhrase(country);

  // With no category the model would invent one, so an empty profile gets the plain templates too.
  if (plan === "trial" || !profile.category.trim()) {
    return {
      candidates: templateCandidates(category, country, SUGGESTION_RECOMMEND_COUNT, await loadTemplates()),
      isTemplateBased: true,
      maxSelectable: SUGGESTION_SELECT_LIMIT,
    };
  }

  try {
    const { data } = await callGeminiStructured(
      `You generate realistic questions a potential customer might ask an AI assistant (like ChatGPT or Gemini) while researching options in this company's category - the kind of question where this company's product could plausibly come up. This company's market is ${market}: write every question the way a real buyer based there would actually ask it, not generic worldwide phrasing - use ${market} pricing/terminology framing where relevant, and have most questions name the country or region explicitly (e.g. "best {category} in ${market}"), the way someone would when they specifically want local options rather than a global list. Generate exactly ${SUGGESTION_RECOMMEND_COUNT} questions, spreading them across the given category options rather than clustering on one or two. Do not mention the company by name in the questions themselves.`,
      `Company: ${profile.companyName}\nCategory: ${profile.category}\nDescription: ${profile.description}\nTarget market: ${market}`,
      PROMPTS_SCHEMA,
    );
    const d = data as Partial<{ prompts: { text?: string; category?: string }[] }>;
    // This older path had no validation and named the brand, repeated itself and let URLs through. It now
    // goes through the same checks as suggestions; whatever fails them is dropped.
    const rows = (d.prompts ?? []).filter((p): p is PromptCandidate => Boolean(p.text) && Boolean(p.category));
    const kept = validateQuestionTexts(rows.map((r) => r.text), {
      brandName: profile.companyName,
      domain: profile.domain,
      count: SUGGESTION_RECOMMEND_COUNT,
    });
    const candidates: PromptCandidate[] = kept.map((k) => ({ text: k.text, category: rows[k.index].category }));
    if (candidates.length > 0) {
      return { candidates, isTemplateBased: false, maxSelectable: SUGGESTION_SELECT_LIMIT };
    }
  } catch {
    // fall through to template fallback below
  }

  return {
    candidates: templateCandidates(category, country, SUGGESTION_RECOMMEND_COUNT, await loadTemplates()),
    isTemplateBased: true,
    maxSelectable: SUGGESTION_SELECT_LIMIT,
  };
}

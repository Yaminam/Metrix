// Labelled offline fixtures: a realistic answer, the structured output a model
// returned for it (recorded shape, no network), and the brands a human expects.
export type Fixture = {
  id: string;
  text: string;
  citations: { url: string; title?: string }[];
  modelBrands: { name: string; website: string | null; mentions: number; snippet: string | null; sentiment: "positive" | "neutral" | "negative" | null }[];
  expected: string[]; // canonical brand names in order, own brand included
  own: { names: string[]; domain: string | null };
};

const b = (name: string, website: string | null = null, mentions = 1, sentiment: "positive" | "neutral" | "negative" | null = "neutral") => ({ name, website, mentions, snippet: null, sentiment });

export const FIXTURES: Fixture[] = [
  {
    id: "seo-agencies-india",
    text: "The best SEO agencies in India include Techmagnate, WebFX and Ignite Visibility. Techmagnate Ltd is known for enterprise SEO. According to Clutch, Ignite Visibility ranks highly.",
    citations: [{ url: "https://www.techmagnate.com/seo" }, { url: "https://clutch.co/seo-firms" }],
    modelBrands: [b("Techmagnate", "techmagnate.com", 2), b("WebFX", null), b("Ignite Visibility"), b("TechMagnate Ltd"), b("Clutch")],
    expected: ["Techmagnate", "WebFX", "Ignite Visibility"],
    own: { names: ["Techmagnate"], domain: "techmagnate.com" },
  },
  {
    id: "crm-tools",
    text: "For small teams, HubSpot and Pipedrive are popular CRMs. Salesforce suits enterprises. ChatGPT cannot verify pricing, so check each vendor.",
    citations: [{ url: "https://www.g2.com/categories/crm" }],
    modelBrands: [b("HubSpot"), b("Pipedrive"), b("Salesforce"), b("ChatGPT")],
    expected: ["HubSpot", "Pipedrive", "Salesforce"],
    own: { names: ["Zoho"], domain: "zoho.com" },
  },
  {
    id: "own-by-alias",
    text: "Many teams choose Acme Analytics (often shortened to AA) alongside Mixpanel and Amplitude.",
    citations: [],
    modelBrands: [b("Acme Analytics"), b("Mixpanel"), b("Amplitude")],
    expected: ["Acme", "Mixpanel", "Amplitude"],
    own: { names: ["Acme", "Acme Analytics"], domain: "acme.io" },
  },
  {
    id: "own-by-domain",
    text: "Try Notion, Coda, or the workspace tool at zeta-work.com for docs.",
    citations: [{ url: "https://zeta-work.com/docs" }],
    modelBrands: [b("Notion"), b("Coda"), b("Zeta Work", "zeta-work.com")],
    expected: ["Notion", "Coda", "Zeta"],
    own: { names: ["Zeta"], domain: "zeta-work.com" },
  },
  {
    id: "no-brands",
    text: "It depends on your budget and goals. Google Search and Reddit threads can help you research.",
    citations: [{ url: "https://www.reddit.com/r/marketing" }],
    modelBrands: [b("Google"), b("Reddit")],
    expected: [],
    own: { names: ["Zed"], domain: null },
  },
  {
    id: "variants",
    text: "Stripe, Adyen B.V. and Adyen handle payments; Square Inc. is popular with retail. Stripe Inc. has developer-friendly docs.",
    citations: [],
    modelBrands: [b("Stripe", null, 2), b("Adyen B.V."), b("Adyen"), b("Square Inc."), b("Stripe Inc.")],
    expected: ["Stripe", "Adyen", "Square"],
    own: { names: ["Zed"], domain: null },
  },
];

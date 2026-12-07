import { SITE_NAME, SITE_URL } from "@/config/site";
import { PLAN_DEFS, PAID_PLAN_ORDER } from "@/lib/billing/commercials";

// A small machine-readable fact sheet about the site. This is a convention some GEO audit tools look for; no
// major assistant has said it reads it, so treat it as a cheap extra next to llms.txt, not a ranking lever.
export const dynamic = "force-static";

export function GET() {
  const body = {
    name: SITE_NAME,
    url: SITE_URL,
    type: "SoftwareApplication",
    category: "AI search visibility tracking",
    description:
      `${SITE_NAME} tracks how often ChatGPT, Gemini, Claude, Perplexity and Grok mention a brand, where the brand ranks inside those answers, how it is described, and which sources the assistants cite.`,
    engines: ["ChatGPT", "Gemini", "Claude", "Perplexity", "Grok"],
    dataSource: "The assistants' official APIs, run when the customer starts a run.",
    audience: ["Agencies", "Brand and marketing teams"],
    plans: [
      ...PAID_PLAN_ORDER.map((id) => ({
        name: PLAN_DEFS[id].name,
        usdPerMonth: PLAN_DEFS[id].usdMonthly,
        usdPerYear: PLAN_DEFS[id].usdAnnual,
        brandsPerWorkspace: PLAN_DEFS[id].brands,
        competitorStrength: PLAN_DEFS[id].competitorStrength,
        prompts: PLAN_DEFS[id].prompts,
        creditsPerMonth: PLAN_DEFS[id].credits,
      })),
      { name: "Agency", pricing: "custom, talk to us", brands: 25 },
    ],
    freeTrial: "7 days, 1 brand, 5 prompts, ChatGPT, no card",
    pages: { pricing: `${SITE_URL}/pricing`, about: `${SITE_URL}/about`, guides: `${SITE_URL}/blog`, fullText: `${SITE_URL}/llms-full.txt`, index: `${SITE_URL}/llms.txt` },
  };
  return Response.json(body, { headers: { "cache-control": "public, max-age=3600" } });
}

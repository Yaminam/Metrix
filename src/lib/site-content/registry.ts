import { LANDING_FAQ } from "@/content/landing-faq";

export type SiteContentField = {
  key: string;
  label: string;
  description: string;
  fallback: string;
  multiline?: boolean;
  json?: boolean;
};

// The narrow, deliberate scope this session settled on: hero, pricing
// heading, primary CTA label, and FAQ - not every string on the site. Add
// entries here as the scope grows; each fallback is the current live
// hardcoded copy, so this list is also the map of what an editor can affect.
export const SITE_CONTENT_FIELDS: SiteContentField[] = [
  {
    key: "hero_subcopy",
    label: "Hero subcopy",
    description: "The paragraph under the homepage headline.",
    fallback: "Track your brand against competitors, measure change over time, and inspect the answers behind every result.",
    multiline: true,
  },
  {
    key: "hero_cta_label",
    label: "Hero primary button label",
    description: "The domain-entry form's submit button on the homepage.",
    fallback: "Check my brand",
  },
  {
    key: "pricing_heading",
    label: "Pricing section heading",
    description: "The headline above the plan cards.",
    fallback: "Start free. Upgrade when the data pays for itself.",
  },
  {
    key: "value_shift_description",
    label: "\"The shift\" section text",
    description: "The paragraph under \"Your customers stopped scrolling results\".",
    fallback: "A strong Google ranking doesn't tell you whether the assistant answering that same question names two competitors and skips you.",
    multiline: true,
  },
  {
    key: "metric_tiles_heading",
    label: "Metrics section heading",
    description: "The heading above the six metric cards.",
    fallback: "Six numbers that show how AI talks about you",
  },
  {
    key: "faq_heading",
    label: "FAQ section heading",
    description: "The heading beside the FAQ list.",
    fallback: "Questions, answered plainly",
  },
  {
    key: "final_cta_heading",
    label: "Closing call-to-action heading",
    description: "The large heading in the final panel of the homepage.",
    fallback: "Find out what AI says about your brand today.",
  },
  {
    key: "final_cta_body",
    label: "Closing call-to-action text",
    description: "The paragraph under the closing heading.",
    fallback: "One domain is all it takes. We'll draft your prompts, find your competitors and run your first check, free on ChatGPT, with all five assistants on paid plans.",
    multiline: true,
  },
  {
    key: "faq_json",
    label: "FAQ",
    description: "JSON array of { \"q\": \"...\", \"a\": \"...\" }.",
    fallback: JSON.stringify(LANDING_FAQ, null, 2),
    multiline: true,
    json: true,
  },
];

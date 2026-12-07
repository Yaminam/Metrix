import { ogCard, OG_SIZE } from "@/lib/og-card";

export const alt = "MentionIndex: AI search visibility for brands";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return ogCard({
    eyebrow: "AI search visibility",
    title: "See where your brand stands in AI answers.",
    subtitle: "Track how often ChatGPT, Gemini, Claude, Perplexity and Grok name you, with position, sentiment and sources.",
  });
}

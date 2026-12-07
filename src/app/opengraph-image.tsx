import { ogCard, OG_SIZE } from "@/server/seo/og-card";

export const alt = "Metrix: your next customer is asking AI. See how AI sees your brand.";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return ogCard({
    eyebrow: "AI visibility analytics",
    title: "Your next customer is asking AI.",
    highlight: "asking AI.",
    subtitle: "See how AI sees your brand. Track mentions, competitors and the sources behind every answer.",
  });
}

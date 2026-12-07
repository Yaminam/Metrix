import type { MetadataRoute } from "next";
import { SITE_URL } from "@/config/site";

// Signed-in surfaces hold customer data and have no search value.
const PRIVATE = ["/orgs/", "/dashboard", "/api/", "/reports/", "/auth/", "/accept-terms", "/invite/", "/forgot-password"];

// The assistants we want quoting these pages. Naming them explicitly matters:
// several of these crawlers treat an absent rule as a reason to back off, and a
// named Allow is the clearest signal that the marketing pages are fair game.
// (Answer engines, then their training/indexing bots.)
const AI_AGENTS = [
  "OAI-SearchBot", // ChatGPT search
  "ChatGPT-User", // ChatGPT browsing on a user's behalf
  "GPTBot", // OpenAI indexing
  "PerplexityBot",
  "Perplexity-User",
  "ClaudeBot",
  "Claude-User",
  "Claude-SearchBot",
  "Google-Extended", // Gemini grounding
  "Applebot-Extended",
  "meta-externalagent",
  "Bytespider",
  "cohere-ai",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: PRIVATE },
      ...AI_AGENTS.map((userAgent) => ({ userAgent, allow: "/", disallow: PRIVATE })),
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}

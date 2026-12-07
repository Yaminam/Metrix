import { getPublishedBlogPosts } from "@/server/blog/service";
import { PRODUCT_PAGES, PLATFORM_PAGES } from "@/content/marketing";
import { compareEntries } from "@/content/compare";
import { MARKETING_SEO } from "@/content/marketing-seo";
import { SITE_NAME, SITE_URL } from "@/config/site";

// Rendered per request so new blog posts are listed without a rebuild.
export const dynamic = "force-dynamic";

export async function GET() {
  const posts = await getPublishedBlogPosts();

  const line = (title: string, path: string, note?: string) => `- [${title}](${SITE_URL}${path})${note ? `: ${note}` : ""}`;
  const product = Object.entries(PRODUCT_PAGES).map(([slug, p]) => line(p.eyebrow, `/product/${slug}`, MARKETING_SEO[slug]?.question));
  const platforms = Object.entries(PLATFORM_PAGES).map(([slug, p]) => line(p.eyebrow, `/platforms/${slug}`, MARKETING_SEO[slug]?.question));
  const compare = compareEntries().map((e) => line(e.title, `/compare/${e.slug}`, e.description));
  const blog = posts.map((p) => line(p.title, `/blog/${p.slug}`, p.description));

  const body = [
    `# ${SITE_NAME}`,
    "",
    `> ${SITE_NAME} tracks how AI assistants (ChatGPT, Gemini, Claude, Perplexity and Grok) mention a brand: visibility score, position in the answer, sentiment, competitors named and the sources cited. Checks run on the assistants' official APIs when the customer starts a run. Prices are in USD.`,
    "",
    `Full text of every guide and comparison in one file: ${SITE_URL}/llms-full.txt`,
    "",
    "## Product",
    ...product,
    "",
    "## Platforms",
    ...platforms,
    "",
    "## Comparisons and tools",
    ...compare,
    line("Free AI visibility checker", "/tools/ai-visibility-checker", "Checks whether a site is set up for AI crawlers: robots.txt, llms.txt, sitemap and structured data."),
    "",
    "## Guides",
    ...blog,
    "",
    "## Company and legal",
    line("About", "/about"),
    line("Contact", "/contact"),
    line("Security", "/security"),
    line("Privacy", "/privacy"),
    line("Pricing", "/pricing"),
    line("Terms", "/terms"),
    line("Cancellation and refund policy", "/refunds"),
    line("Delivery and service access", "/delivery"),
    line("AI transparency", "/ai-transparency"),
    line("DPDP Act notice", "/dpdp"),
    "",
  ].join("\n");

  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
}

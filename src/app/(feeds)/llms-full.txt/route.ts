import { getPublishedBlogPosts } from "@/server/blog/service";
import { COMPARE_ENTRIES } from "@/content/compare";
import { SITE_NAME, SITE_URL } from "@/config/site";

// The full text of every guide and comparison in one plain-text file, so an assistant can read the site's
// reasoning in one request instead of crawling page by page. llms.txt is the index; this is the content.
// Rendered per request so new posts appear without a rebuild.
export const dynamic = "force-dynamic";

export async function GET() {
  const posts = await getPublishedBlogPosts();
  const out: string[] = [
    `# ${SITE_NAME}: full text`,
    "",
    `> ${SITE_NAME} tracks how AI assistants (ChatGPT, Gemini, Claude, Perplexity and Grok) mention a brand: visibility score, position in the answer, sentiment, competitors named and the sources cited. Checks run on the assistants' official APIs when the customer starts a run. Prices are in USD.`,
    "",
    `Index of pages: ${SITE_URL}/llms.txt`,
    "",
    "# Comparisons",
    "",
  ];

  for (const e of COMPARE_ENTRIES) {
    out.push(`## ${e.title}`, `URL: ${SITE_URL}/compare/${e.slug}`, "", e.answer, "");
    for (const s of e.sections) {
      out.push(`### ${s.heading}`, ...s.paragraphs, ...(s.bullets ?? []).map((b) => `- ${b}`), "");
    }
    if (e.faq.length) out.push("### Frequently asked questions", ...e.faq.flatMap((f) => [`Q: ${f.q}`, `A: ${f.a}`, ""]));
  }

  out.push("# Guides", "");
  for (const p of posts) {
    out.push(`## ${p.title}`, `URL: ${SITE_URL}/blog/${p.slug}`, `Published: ${p.published}. Updated: ${p.updated}.`, "", `In short: ${p.inShort}`, "");
    for (const s of p.sections) {
      out.push(`### ${s.heading}`, s.answer, ...(s.body ?? []), ...(s.list ?? []).map((l) => `- ${l.title}: ${l.body}`), "");
    }
    if (p.faq.length) out.push("### Frequently asked questions", ...p.faq.flatMap((f) => [`Q: ${f.q}`, `A: ${f.a}`, ""]));
  }

  return new Response(out.join("\n"), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
}

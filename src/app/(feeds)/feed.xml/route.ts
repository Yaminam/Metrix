import { getPublishedBlogPosts } from "@/server/blog/service";
import { SITE_NAME, SITE_URL } from "@/config/site";

// RSS 2.0 feed of the blog. Feed readers, aggregators and AI crawlers use it to find new posts without
// crawling. Rendered per request so a post published from the admin panel shows up at once.
export const dynamic = "force-dynamic";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export async function GET() {
  const posts = await getPublishedBlogPosts();
  const items = posts.slice(0, 50).map((p) => {
    const url = `${SITE_URL}/blog/${p.slug}`;
    return [
      "    <item>",
      `      <title>${esc(p.title)}</title>`,
      `      <link>${url}</link>`,
      `      <guid isPermaLink="true">${url}</guid>`,
      `      <pubDate>${new Date(`${p.published}T00:00:00Z`).toUTCString()}</pubDate>`,
      `      <category>${esc(p.category)}</category>`,
      `      <description>${esc(p.description)}</description>`,
      "    </item>",
    ].join("\n");
  });
  const newest = posts[0] ? new Date(`${posts[0].updated}T00:00:00Z`) : new Date();
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    `    <title>${esc(SITE_NAME)} blog</title>`,
    `    <link>${SITE_URL}/blog</link>`,
    `    <atom:link href="${SITE_URL}/feed.xml" rel="self" type="application/rss+xml" />`,
    "    <description>Guides on AI search visibility, generative engine optimization and answer engine optimization.</description>",
    "    <language>en</language>",
    `    <lastBuildDate>${newest.toUTCString()}</lastBuildDate>`,
    ...items,
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");
  return new Response(xml, { headers: { "content-type": "application/rss+xml; charset=utf-8", "cache-control": "public, max-age=3600" } });
}

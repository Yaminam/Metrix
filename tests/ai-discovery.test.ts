import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/blog/service", () => ({
  getPublishedBlogPosts: async () => [
    { slug: "a-post", title: "Tom & Jerry <guide>", description: 'Says "hi" & more', category: "Strategy", published: "2026-10-04", updated: "2026-10-04", inShort: "", readingMinutes: 3, keywords: [], takeaways: [], sections: [], faq: [], related: [] },
  ],
}));
vi.mock("@/server/site-content/service", () => ({ getSiteContentMany: async () => ({ faq_json: JSON.stringify([{ q: "What is it?", a: "A tracker." }]) }) }));

import { GET as feed } from "@/app/(feeds)/feed.xml/route";
import { GET as summary } from "@/app/(feeds)/ai/summary.json/route";
import { GET as faq } from "@/app/(feeds)/ai/faq.json/route";
import { PUBLIC_PATHS, normalizePath } from "@/server/supabase/proxy";

describe("RSS feed", () => {
  it("is valid-looking RSS with escaped text and a self link", async () => {
    const res = await feed();
    expect(res.headers.get("content-type")).toContain("application/rss+xml");
    const xml = await res.text();
    expect(xml).toContain('<rss version="2.0"');
    expect(xml).toContain("<title>Tom &amp; Jerry &lt;guide&gt;</title>");
    expect(xml).toContain("&quot;hi&quot; &amp; more");
    expect(xml).toContain("<guid isPermaLink=\"true\">https://haylow.ai/blog/a-post</guid>");
    expect(xml).toContain('rel="self"');
  });
});

describe("AI discovery files", () => {
  it("summary.json states what the product is and lists plans", async () => {
    const body = await summary().json();
    expect(body.name).toBe("Metrix");
    expect(body.engines).toContain("ChatGPT");
    expect(body.plans.length).toBeGreaterThan(0);
  });
  it("faq.json uses the admin-edited FAQ when there is one", async () => {
    const body = await (await faq()).json();
    expect(body.items).toEqual([{ question: "What is it?", answer: "A tracker." }]);
  });
});

describe("public routes", () => {
  it("the proxy lets signed-out visitors and crawlers reach the new files", () => {
    for (const p of ["/llms-full.txt", "/feed.xml", "/ai/summary.json", "/ai/faq.json"]) expect(PUBLIC_PATHS.some((x) => normalizePath(p) === x || normalizePath(p).startsWith(`${x}/`)), p).toBe(true);
  });
});

import { organizationNode } from "@/lib/seo";

describe("organization schema", () => {
  it("links the official LinkedIn and Instagram pages with clean addresses", () => {
    const sameAs = organizationNode().sameAs as string[];
    expect(sameAs).toContain("https://www.linkedin.com/company/haylow-ai/");
    expect(sameAs).toContain("https://www.instagram.com/haylow.ai/");
    expect(sameAs.every((u) => !u.includes("?"))).toBe(true);
  });
});

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BLOG_POSTS } from "@/lib/blog-content";
import { BLOG_REDIRECTS } from "@/lib/blog-redirects";
import { COMPARE_ENTRIES, compareEntries } from "@/lib/compare-content";
import { PAID_PLAN_ORDER, PLAN_DEFS } from "@/lib/commercials";

// Titles longer than 60 characters that pre-date this check. The blog page drops a
// trailing parenthetical for the <title> tag (seoTitle), so only newly added posts are held to 60.
const LEGACY_LONG_TITLES = new Set(["geo-vs-seo-vs-aeo"]);

const DASHES = /[–—]/;

function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => strings(v, out));
  else if (value && typeof value === "object") Object.values(value).forEach((v) => strings(v, out));
  return out;
}

describe("blog content", () => {
  const slugs = BLOG_POSTS.map((p) => p.slug);

  it("redirects merged posts to a post that exists, never to another redirect", () => {
    for (const [from, to] of Object.entries(BLOG_REDIRECTS)) {
      expect(slugs, `${from} is merged and must not be in source`).not.toContain(from);
      expect(slugs, `${from} -> ${to}`).toContain(to);
      expect(BLOG_REDIRECTS[to], `${to} is itself redirected`).toBeUndefined();
    }
  });

  it("has unique slugs", () => {
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it.each(BLOG_POSTS.map((p) => [p.slug, p] as const))("%s: title and description fit search results", (slug, post) => {
    if (!LEGACY_LONG_TITLES.has(slug)) expect(post.title.length).toBeLessThanOrEqual(60);
    expect(post.description.length).toBeGreaterThanOrEqual(120);
    expect(post.description.length).toBeLessThanOrEqual(160);
  });

  it.each(BLOG_POSTS.map((p) => [p.slug, p] as const))("%s: has 3 to 4 FAQs, sections and takeaways", (_slug, post) => {
    expect(post.faq.length).toBeGreaterThanOrEqual(3);
    expect(post.faq.length).toBeLessThanOrEqual(4);
    expect(post.sections.length).toBeGreaterThanOrEqual(3);
    expect(post.takeaways.length).toBeGreaterThanOrEqual(3);
  });

  it("uses no em or en dashes anywhere", () => {
    for (const post of BLOG_POSTS) {
      for (const text of strings(post)) expect(text, `${post.slug}: ${text.slice(0, 60)}`).not.toMatch(DASHES);
    }
  });

  it("only links related posts, products, platforms, compare pages and tools that exist", () => {
    const compare = new Set(COMPARE_ENTRIES.map((e) => e.slug));
    for (const post of BLOG_POSTS) {
      for (const { href } of post.related) {
        if (href.startsWith("/blog/")) expect(slugs, `${post.slug} -> ${href}`).toContain(href.replace("/blog/", ""));
        else if (href.startsWith("/compare/")) expect(compare.has(href.replace("/compare/", "")), `${post.slug} -> ${href}`).toBe(true);
        else expect(href, `${post.slug} -> ${href}`).toMatch(/^\/(product|platforms|tools)\/[a-z0-9-]+$/);
      }
    }
  });

  it("never links a post to itself", () => {
    for (const post of BLOG_POSTS) expect(post.related.map((r) => r.href)).not.toContain(`/blog/${post.slug}`);
  });
});

describe("compare content", () => {
  it("has unique slugs and a matching lightweight list", () => {
    const slugs = COMPARE_ENTRIES.map((e) => e.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(compareEntries().map((e) => e.slug)).toEqual(slugs);
  });

  it.each(COMPARE_ENTRIES.map((e) => [e.slug, e] as const))("%s: metadata and structure are in range", (_slug, entry) => {
    expect(entry.title.length).toBeGreaterThanOrEqual(20);
    expect(entry.title.length).toBeLessThanOrEqual(80);
    expect(entry.label.length).toBeGreaterThan(0);
    expect(entry.description.length).toBeGreaterThanOrEqual(100);
    expect(entry.description.length).toBeLessThanOrEqual(170);
    expect(entry.rows.length).toBeGreaterThanOrEqual(3);
    expect(entry.faq.length).toBeGreaterThanOrEqual(3);
  });

  it("uses no em or en dashes anywhere", () => {
    for (const entry of COMPARE_ENTRIES) {
      for (const text of strings(entry)) expect(text, `${entry.slug}: ${text.slice(0, 60)}`).not.toMatch(DASHES);
    }
  });

  it("only shows USD amounts that come from the plan table, and no rupee prices", () => {
    const allowed = new Set<number>();
    for (const id of PAID_PLAN_ORDER) {
      allowed.add(PLAN_DEFS[id].usdMonthly);
      allowed.add(PLAN_DEFS[id].usdAnnual);
    }
    for (const entry of COMPARE_ENTRIES) {
      for (const text of strings(entry)) {
        for (const match of text.matchAll(/\$\s?([\d,]+)/g)) {
          const amount = Number(match[1].replace(/,/g, ""));
          expect(allowed.has(amount), `${entry.slug}: unexpected amount ${match[0]}`).toBe(true);
        }
        expect(text, `${entry.slug}: rupee amount`).not.toMatch(/₹\s?\d|\bINR\s?\d/);
      }
    }
  });
});

describe("no hard-coded prices in content source", () => {
  it.each(["src/lib/blog-content.ts", "src/lib/compare-content.ts"])("%s has no currency literals", (file) => {
    const source = readFileSync(join(process.cwd(), file), "utf8");
    expect(source).not.toMatch(/\$\s?\d/);
    expect(source).not.toMatch(/₹\s?\d/);
    expect(source).not.toMatch(/\bINR\s?\d/);
    expect(source).not.toMatch(/\bRs\.?\s?\d/);
  });

  it("blog posts state no prices at all", () => {
    for (const post of BLOG_POSTS) {
      for (const text of strings(post)) expect(text, `${post.slug}: ${text.slice(0, 60)}`).not.toMatch(/[$₹]\s?\d/);
    }
  });
});

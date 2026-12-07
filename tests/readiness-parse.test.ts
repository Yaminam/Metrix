import { describe, expect, it } from "vitest";
import { buildReport, crawlerAccess, looksLikeTextFile, parseHtml, parseRobots, type ReportInput } from "@/server/readiness/check";
import type { FetchedPage } from "@/server/readiness/net";

const page = (over: Partial<FetchedPage> = {}): FetchedPage => ({ ok: true, status: 200, finalUrl: "https://example.com/", headers: {}, body: "", truncated: false, ms: 300, ...over });

describe("parseRobots / crawlerAccess", () => {
  it("allows everything when there are no rules", () => {
    expect(crawlerAccess(parseRobots("").groups, "GPTBot")).toBe("allowed");
  });
  it("applies the * group when no named group exists", () => {
    const r = parseRobots("User-agent: *\nDisallow: /");
    expect(crawlerAccess(r.groups, "PerplexityBot")).toBe("blocked");
  });
  it("lets a named group override *", () => {
    const r = parseRobots("User-agent: *\nDisallow: /\n\nUser-agent: GPTBot\nAllow: /");
    expect(crawlerAccess(r.groups, "GPTBot")).toBe("allowed");
    expect(crawlerAccess(r.groups, "ClaudeBot")).toBe("blocked");
  });
  it("treats stacked user-agent lines as one group", () => {
    const r = parseRobots("User-agent: GPTBot\nUser-agent: ClaudeBot\nDisallow: /\n");
    expect(crawlerAccess(r.groups, "ClaudeBot")).toBe("blocked");
    expect(crawlerAccess(r.groups, "PerplexityBot")).toBe("allowed");
  });
  it("does not treat a path-only Disallow as a full block", () => {
    const r = parseRobots("User-agent: *\nDisallow: /orgs/\nDisallow: /api/");
    expect(crawlerAccess(r.groups, "GPTBot")).toBe("allowed");
  });
  it("collects sitemaps and ignores comments", () => {
    const r = parseRobots("# hi\nUser-agent: *\nDisallow: # nothing\nSitemap: https://a.com/sitemap.xml");
    expect(r.sitemaps).toEqual(["https://a.com/sitemap.xml"]);
    expect(crawlerAccess(r.groups, "GPTBot")).toBe("allowed");
  });
});

describe("parseHtml", () => {
  const html = `<!doctype html><html lang="en"><head>
    <title>Acme &amp; Co: widgets</title>
    <meta name="description" content="We make widgets for teams."/>
    <link rel="canonical" href="https://acme.com/"/>
    <meta property="og:image" content="https://acme.com/og.png"/>
    <meta name="robots" content="index, follow"/>
    <script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Organization"},{"@type":["WebSite","Thing"]}]}</script>
    <script type="application/ld+json">[{"@type":"FAQPage"}]</script>
    <script type="application/ld+json">{ broken</script>
  </head><body><h1>Widgets</h1></body></html>`;
  it("extracts the basics", () => {
    const f = parseHtml(html);
    expect(f).toMatchObject({ title: "Acme & Co: widgets", description: "We make widgets for teams.", canonical: "https://acme.com/", ogImage: "https://acme.com/og.png", h1Count: 1, lang: "en", metaNoindex: false, jsonLdInvalid: 1 });
    expect(f.jsonLdTypes.sort()).toEqual(["FAQPage", "Organization", "Thing", "WebSite"]);
  });
  it("detects noindex", () => {
    expect(parseHtml('<meta name="robots" content="noindex, nofollow">').metaNoindex).toBe(true);
  });
  it("reads attributes in either order and quote style", () => {
    const f = parseHtml(`<meta content='Hello there' name='description'><link href="/c" rel="canonical">`);
    expect(f.description).toBe("Hello there");
    expect(f.canonical).toBe("/c");
  });
});

describe("looksLikeTextFile", () => {
  it("rejects HTML soft-404s and empty bodies", () => {
    expect(looksLikeTextFile(page({ body: "<!DOCTYPE html><html>", headers: { "content-type": "text/html" } }))).toBe(false);
    expect(looksLikeTextFile(page({ body: "  " }))).toBe(false);
    expect(looksLikeTextFile(page({ ok: false, status: 404, body: "nope" }))).toBe(false);
  });
  it("accepts plain text", () => {
    expect(looksLikeTextFile(page({ body: "# Site", headers: { "content-type": "text/plain" } }))).toBe(true);
  });
});

describe("buildReport", () => {
  const goodHtml = `<html lang="en"><head><title>Acme widgets for teams</title>
    <meta name="description" content="Acme makes widgets for product teams, with reporting, alerts and an API for everything."/>
    <link rel="canonical" href="https://acme.com/"/><meta property="og:image" content="/og.png"/>
    <script type="application/ld+json">{"@graph":[{"@type":"Organization"},{"@type":"FAQPage"}]}</script></head><body><h1>Widgets</h1></body></html>`;
  const good: ReportInput = {
    domain: "acme.com",
    home: page({ body: goodHtml }),
    robots: page({ body: "User-agent: *\nAllow: /\nSitemap: https://acme.com/sitemap.xml", headers: { "content-type": "text/plain" } }),
    llms: page({ body: "# Acme", headers: { "content-type": "text/plain" } }),
    sitemap: null,
  };
  it("scores a fully ready site 100", () => {
    const r = buildReport(good);
    expect(r.score).toBe(100);
    expect(r.grade).toBe("Strong");
    expect(r.checks.reduce((n, c) => n + c.max, 0)).toBe(100);
  });
  it("fails hard when search crawlers are blocked and noindex is set", () => {
    const r = buildReport({
      ...good,
      home: page({ body: goodHtml.replace("<head>", '<head><meta name="robots" content="noindex">') }),
      robots: page({ body: "User-agent: *\nDisallow: /", headers: { "content-type": "text/plain" } }),
    });
    expect(r.checks.find((c) => c.id === "ai-crawlers")?.status).toBe("fail");
    expect(r.checks.find((c) => c.id === "noindex")?.status).toBe("fail");
    expect(r.score).toBeLessThan(75);
    expect(r.checks.find((c) => c.id === "noindex")?.fix).toBeTruthy();
  });
  it("reports an unreachable site instead of scoring it", () => {
    const r = buildReport({ ...good, home: page({ ok: false, status: 0, error: "unreachable" }) });
    expect(r.unreachable).toBeTruthy();
    expect(r.score).toBe(0);
  });
  it("warns when a sitemap exists but robots.txt does not reference it", () => {
    const r = buildReport({
      ...good,
      robots: page({ body: "User-agent: *\nAllow: /", headers: { "content-type": "text/plain" } }),
      sitemap: page({ body: '<?xml version="1.0"?><urlset></urlset>' }),
    });
    expect(r.checks.find((c) => c.id === "sitemap")?.status).toBe("warn");
  });
});

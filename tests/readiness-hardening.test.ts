import { beforeEach, describe, expect, it, vi } from "vitest";
import { BOTS } from "@/lib/botlogs/bots";

// runReadinessCheck fetches through safeFetch; everything else in net.ts stays real.
const fetchCalls: { host: string; path: string; opts?: { allowHttpFallback?: boolean } }[] = [];
const responses: Record<string, Partial<import("@/server/readiness/net").FetchedPage>> = {};

vi.mock("@/server/readiness/net", async (orig) => {
  const real = await orig<typeof import("@/server/readiness/net")>();
  return {
    ...real,
    safeFetch: async (host: string, path: string, opts?: { allowHttpFallback?: boolean }) => {
      fetchCalls.push({ host, path, opts });
      const base = { ok: true, status: 200, finalUrl: `https://${host}${path}`, headers: {}, body: "", truncated: false, ms: 200 };
      return { ...base, ...(responses[path] ?? { ok: false, status: 404 }) };
    },
  };
});

import {
  AI_CRAWLERS,
  BOT_PROTECTION_MESSAGE,
  HTML_PARSE_LIMIT,
  MAX_DETAIL_CHARS,
  buildReport,
  crawlerAccess,
  crawlerVerdict,
  decodeEntities,
  isBotChallenge,
  looksLikeLlms,
  looksLikeRobots,
  normalizeAgentToken,
  parseHtml,
  parseRobots,
  pathAllowed,
  robotsPatternMatches,
  runReadinessCheck,
  type ReportInput,
} from "@/server/readiness/check";
import { isPrivateAddress, type FetchedPage } from "@/server/readiness/net";

const page = (over: Partial<FetchedPage> = {}): FetchedPage => ({ ok: true, status: 200, finalUrl: "https://example.com/", headers: {}, body: "", truncated: false, ms: 300, ...over });
const text = { "content-type": "text/plain" };

/* ---------------------------------------------------------------- F1: no quadratic parsing */

describe("parseHtml stays linear on hostile input (F1)", () => {
  const MB15 = 1_500_000;
  const rep = (unit: string) => unit.repeat(Math.ceil(MB15 / unit.length)).slice(0, MB15);
  const cases: Record<string, string> = {
    "<meta repeated": rep("<meta "),
    "<link repeated": rep("<link "),
    "<title> repeated": rep("<title>"),
    "unterminated ld+json scripts": rep('<script type="application/ld+json">'),
    "comment openers": rep("<!--"),
    "anchors without a close": rep("<a href="),
    "unterminated quotes": rep('<meta name="description" content="'),
    "lots of angle brackets": rep("<<<<<<<<"),
    "an h1 flood": rep("<h1>"),
    "nested script openers": rep("<script><script>"),
  };
  for (const [name, body] of Object.entries(cases)) {
    it(`${name}: a 1.5 MB body parses in well under 500 ms`, () => {
      const t = performance.now();
      parseHtml(body);
      expect(performance.now() - t).toBeLessThan(500);
    });
  }
  it("parses a realistic large page fast", () => {
    const filler = "<div class='x'><p>hello world</p></div>\n".repeat(20_000);
    const t = performance.now();
    const f = parseHtml(`<html lang="en"><head><title>Big page here</title></head><body>${filler}</body></html>`);
    expect(performance.now() - t).toBeLessThan(300);
    expect(f.title).toBe("Big page here");
  });
  it("reads only the first part of the page and says so", () => {
    const late = `${"x".repeat(HTML_PARSE_LIMIT + 10)}<title>too late</title><h1>late</h1>`;
    const f = parseHtml(late);
    expect(f.truncated).toBe(true);
    expect(f.title).toBeNull();
    expect(f.h1Count).toBe(0);
    expect(parseHtml("<title>early</title>").truncated).toBe(false);
  });
  it("buildReport marks a long page as truncated", () => {
    const home = page({ body: `<html lang="en"><head><title>A fine title for it</title></head>${" ".repeat(HTML_PARSE_LIMIT + 50)}`, truncated: false });
    const r = buildReport({ domain: "example.com", home, robots: page({ ok: false, status: 404 }), llms: page({ ok: false, status: 404 }), sitemap: null });
    expect(r.truncated).toBe(true);
  });
});

/* ---------------------------------------------------------------- robots.txt per RFC 9309 */

describe("robots.txt matching", () => {
  const allowed = (robots: string, agent = "GPTBot") => crawlerAccess(parseRobots(robots).groups, agent);

  it("Disallow: / with Allow: /$ opens the homepage only (regression 1)", () => {
    const r = "User-agent: *\nDisallow: /\nAllow: /$";
    expect(allowed(r)).toBe("allowed");
    expect(crawlerVerdict(parseRobots(r).groups, "GPTBot")).toMatchObject({ status: "partial" });
    expect(crawlerVerdict(parseRobots(r).groups, "GPTBot").blockedPaths[0]).toMatch(/every page except the homepage/);
  });
  it("Disallow: /$ blocks the homepage only (regression 2)", () => {
    const r = "User-agent: *\nDisallow: /$";
    expect(allowed(r)).toBe("blocked");
    expect(pathAllowed(parseRobots(r).groups[0].rules, "/about")).toBe(true);
  });
  it("Disallow: /*$ blocks everything (regression 3)", () => {
    expect(allowed("User-agent: *\nDisallow: /*$")).toBe("blocked");
  });
  it("a Crawl-delay line between User-agent lines does not split the group (regression 4)", () => {
    const r = "User-agent: GPTBot\nCrawl-delay: 10\nUser-agent: ClaudeBot\nDisallow: /";
    expect(allowed(r, "GPTBot")).toBe("blocked");
    expect(allowed(r, "ClaudeBot")).toBe("blocked");
    expect(allowed(r, "PerplexityBot")).toBe("allowed");
  });
  it("a Sitemap line between User-agent lines does not split the group either", () => {
    const r = "User-agent: GPTBot\nSitemap: https://a.com/s.xml\nUser-agent: ClaudeBot\nDisallow: /";
    expect(allowed(r, "GPTBot")).toBe("blocked");
  });
  it("a version suffix on the agent is ignored (regression 5)", () => {
    expect(normalizeAgentToken("GPTBot/1.0 (+https://openai.com/gptbot)")).toBe("gptbot");
    expect(allowed("User-agent: GPTBot/1.0\nDisallow: /", "GPTBot")).toBe("blocked");
    expect(normalizeAgentToken("*")).toBe("*");
  });
  it("CR-only line endings are split (regression 6)", () => {
    expect(allowed("User-agent: *\rDisallow: /\r")).toBe("blocked");
    expect(parseRobots("User-agent: *\rSitemap: https://a.com/s.xml\r").sitemaps).toEqual(["https://a.com/s.xml"]);
  });
  it("handles BOM, tabs, CRLF, comments and odd casing", () => {
    expect(allowed("﻿USER-AGENT:\t*\r\nDISALLOW:\t/ # everything\r\n")).toBe("blocked");
  });
  it("the longest matching rule wins", () => {
    const rules = parseRobots("User-agent: *\nDisallow: /blog\nAllow: /blog/public").groups[0].rules;
    expect(pathAllowed(rules, "/blog/private")).toBe(false);
    expect(pathAllowed(rules, "/blog/public/post")).toBe(true);
    expect(pathAllowed(rules, "/about")).toBe(true);
  });
  it("on a tie the allowing rule wins", () => {
    const rules = parseRobots("User-agent: *\nDisallow: /page\nAllow: /page").groups[0].rules;
    expect(pathAllowed(rules, "/page")).toBe(true);
  });
  it("supports * and $ wildcards", () => {
    const rules = parseRobots("User-agent: *\nDisallow: /*.pdf$\nDisallow: /tmp*/private").groups[0].rules;
    expect(pathAllowed(rules, "/docs/a.pdf")).toBe(false);
    expect(pathAllowed(rules, "/docs/a.pdf?x=1")).toBe(true);
    expect(pathAllowed(rules, "/tmp123/private")).toBe(false);
    expect(pathAllowed(rules, "/tmp123/public")).toBe(true);
  });
  it("an empty Disallow allows everything", () => {
    expect(allowed("User-agent: *\nDisallow:")).toBe("allowed");
  });
  it("merges two groups for the same agent", () => {
    const r = "User-agent: GPTBot\nAllow: /a\n\nUser-agent: GPTBot\nDisallow: /";
    // both groups apply: "/" is disallowed and there is no allowing rule for it
    expect(allowed(r)).toBe("blocked");
  });
  it("uses the most specific group, else *, else allows", () => {
    const r = "User-agent: *\nDisallow: /\n\nUser-agent: GPTBot\nAllow: /";
    expect(allowed(r, "GPTBot")).toBe("allowed");
    expect(allowed(r, "ClaudeBot")).toBe("blocked");
    expect(allowed("User-agent: googlebot\nDisallow: /", "GPTBot")).toBe("allowed");
  });
  it("rules before any User-agent line are ignored", () => {
    expect(allowed("Disallow: /\nUser-agent: *\nAllow: /")).toBe("allowed");
  });
  it("flags blocked sections as partial, and ignores housekeeping paths", () => {
    const blog = crawlerVerdict(parseRobots("User-agent: *\nDisallow: /blog").groups, "GPTBot");
    expect(blog).toEqual({ status: "partial", blockedPaths: ["/blog"] });
    const tech = crawlerVerdict(parseRobots("User-agent: *\nDisallow: /admin/\nDisallow: /api/\nDisallow: /wp-admin/\nDisallow: /cart\nDisallow: /*?").groups, "GPTBot");
    expect(tech).toEqual({ status: "allowed", blockedPaths: [] });
  });
  it("robotsPatternMatches: a pathological pattern on a long path stays fast", () => {
    const t = performance.now();
    expect(robotsPatternMatches("/a*a*a*a*a*a*a*a*a*a*b", `/${"a".repeat(3000)}`)).toBe(false);
    expect(performance.now() - t).toBeLessThan(500);
  });
  it("a 1.7 MB robots file with 40k groups parses quickly", () => {
    const big = Array.from({ length: 40_000 }, (_, i) => `User-agent: bot${i}\nDisallow: /x${i}\n`).join("");
    const t = performance.now();
    parseRobots(big);
    expect(performance.now() - t).toBeLessThan(1000);
  });
});

/* ---------------------------------------------------------------- soft-404 handling */

describe("soft-404 handling", () => {
  it("llms.txt must be markdown-like", () => {
    expect(looksLikeLlms(page({ body: "# Acme\n\n> What we do\n", headers: text }))).toBe(true);
    expect(looksLikeLlms(page({ body: "Docs: [Guide](https://acme.com/guide)", headers: text }))).toBe(true);
    expect(looksLikeLlms(page({ body: "Not Found", headers: text }))).toBe(false);
    expect(looksLikeLlms(page({ body: '{"error":"not found"}', headers: { "content-type": "application/json" } }))).toBe(false);
    expect(looksLikeLlms(page({ body: '{"error":"not found"}', headers: text }))).toBe(false);
    expect(looksLikeLlms(page({ body: "<!doctype html><html><title>404</title>", headers: { "content-type": "text/html" } }))).toBe(false);
    expect(looksLikeLlms(page({ body: "<!-- x --><html><body>404</body></html>" }))).toBe(false);
    expect(looksLikeLlms(page({ ok: false, status: 404, body: "# x" }))).toBe(false);
  });
  it("robots.txt must contain a directive", () => {
    expect(looksLikeRobots(page({ body: "User-agent: *\nDisallow:", headers: text }))).toBe(true);
    expect(looksLikeRobots(page({ body: "Sitemap: https://a.com/s.xml", headers: text }))).toBe(true);
    expect(looksLikeRobots(page({ body: "Not Found", headers: text }))).toBe(false);
    expect(looksLikeRobots(page({ body: '{"error":"nope"}', headers: text }))).toBe(false);
    expect(looksLikeRobots(page({ body: "<html><body>User-agent: fake</body></html>", headers: { "content-type": "text/html" } }))).toBe(false);
  });
  it("a genuine robots.txt served as text/html still counts", () => {
    expect(looksLikeRobots(page({ body: "User-agent: *\nDisallow: /private\n", headers: { "content-type": "text/html" } }))).toBe(true);
  });
  it("a plain-text 'Not Found' robots.txt does not pass as robots.txt in the report", () => {
    const good = `<html lang="en"><head><title>Acme widgets for teams</title></head><body><h1>Hi</h1></body></html>`;
    const r = buildReport({ domain: "acme.com", home: page({ body: good }), robots: page({ body: "Not Found", headers: text }), llms: page({ body: "Not Found", headers: text }), sitemap: null });
    expect(r.checks.find((c) => c.id === "robots")?.status).toBe("warn");
    expect(r.checks.find((c) => c.id === "llms")?.status).toBe("fail");
  });
});

/* ---------------------------------------------------------------- server errors and challenges */

const goodHtml = `<html lang="en"><head><title>Acme widgets for teams</title>
  <meta name="description" content="Acme makes widgets for product teams, with reporting, alerts and an API for everything."/>
  <link rel="canonical" href="https://acme.com/"/><meta property="og:image" content="/og.png"/>
  <script type="application/ld+json">{"@graph":[{"@type":"Organization"},{"@type":"FAQPage"}]}</script></head><body><h1>Widgets</h1></body></html>`;
const good = (over: Partial<ReportInput> = {}): ReportInput => ({
  domain: "acme.com",
  home: page({ body: goodHtml }),
  robots: page({ body: "User-agent: *\nAllow: /\nSitemap: https://acme.com/sitemap.xml", headers: text }),
  llms: page({ body: "# Acme", headers: text }),
  sitemap: null,
  ...over,
});

describe("robots.txt status codes", () => {
  it("a 5xx robots.txt is an error verdict for every crawler, scored as a failure", () => {
    const r = buildReport(good({ robots: page({ ok: false, status: 503, body: "oops" }) }));
    expect(r.crawlers.every((c) => c.status === "error")).toBe(true);
    expect(r.checks.find((c) => c.id === "ai-crawlers")).toMatchObject({ status: "fail" });
    expect(r.checks.find((c) => c.id === "ai-crawlers")?.detail).toMatch(/server error/);
    expect(r.checks.find((c) => c.id === "robots")).toMatchObject({ status: "fail" });
    expect(r.checks.find((c) => c.id === "robots")?.detail).toMatch(/server error/);
  });
  it("429 is treated like a server error", () => {
    const r = buildReport(good({ robots: page({ ok: false, status: 429 }) }));
    expect(r.crawlers[0].status).toBe("error");
  });
  it("a 404 robots.txt means allowed", () => {
    const r = buildReport(good({ robots: page({ ok: false, status: 404 }) }));
    expect(r.crawlers.every((c) => c.status === "unknown")).toBe(true);
    expect(r.checks.find((c) => c.id === "ai-crawlers")?.status).toBe("pass");
    expect(r.checks.find((c) => c.id === "robots")?.status).toBe("warn");
  });
  it("a partly blocked site gets a warning that names the sections", () => {
    const r = buildReport(good({ robots: page({ body: "User-agent: *\nDisallow: /blog\nSitemap: https://acme.com/s.xml", headers: text }) }));
    const c = r.checks.find((x) => x.id === "ai-crawlers");
    expect(c?.status).toBe("warn");
    expect(c?.detail).toContain("/blog");
    expect(r.crawlers[0]).toMatchObject({ status: "partial", blockedPaths: ["/blog"] });
  });
});

describe("bot-protection challenges", () => {
  const cf403 = page({ ok: false, status: 403, headers: { "cf-mitigated": "challenge", server: "cloudflare" }, body: "<title>Just a moment...</title>" });
  it("is detected from cf-mitigated, challenge markup and vendor headers", () => {
    expect(isBotChallenge(cf403)).toBe(true);
    expect(isBotChallenge(page({ ok: false, status: 403, headers: { server: "cloudflare" }, body: "denied" }))).toBe(true);
    expect(isBotChallenge(page({ ok: false, status: 503, body: "<title>Just a moment...</title><script src='/cdn-cgi/challenge-platform/x'>" }))).toBe(true);
    expect(isBotChallenge(page({ status: 200, body: "<html><head><title>Just a moment...</title></head><body>cf-chl-x</body></html>" }))).toBe(true);
    expect(isBotChallenge(page({ ok: false, status: 429, headers: { server: "AkamaiGHost" }, body: "" }))).toBe(true);
  });
  it("does not fire on ordinary pages or ordinary errors", () => {
    expect(isBotChallenge(page({ body: goodHtml }))).toBe(false);
    expect(isBotChallenge(page({ ok: false, status: 403, headers: { server: "nginx" }, body: "Forbidden" }))).toBe(false);
    expect(isBotChallenge(page({ ok: false, status: 503, headers: { server: "cloudflare" }, body: "Service unavailable" }))).toBe(false);
    expect(isBotChallenge(page({ ok: false, status: 404, body: "" }))).toBe(false);
    expect(isBotChallenge(page({ body: "<html><body>Take the challenge: join our just a moment club</body></html>" }))).toBe(false);
  });
  it("produces an 'unknown' report: no checks, no grade, an honest message", () => {
    const r = buildReport(good({ home: cf403, robots: page({ body: "User-agent: *\nDisallow: /", headers: text }) }));
    expect(r.blocked).toBe(BOT_PROTECTION_MESSAGE);
    expect(r.blocked).toMatch(/blocks automated checks/);
    expect(r.grade).toBe("Unknown");
    expect(r.checks).toEqual([]);
    expect(r.crawlers).toEqual([]);
    expect(r.unreachable).toBeUndefined();
  });
});

/* ---------------------------------------------------------------- HTML extraction */

describe("parseHtml extraction", () => {
  it("reads unquoted and single-quoted attributes in any order", () => {
    const f = parseHtml(`<!doctype html><html lang=en><head><title>Acme</title><meta name=description content=Short-text><meta content='Hello there' property='og:image'><link href=/canon rel=canonical></head><h1>x</h1>`);
    expect(f).toMatchObject({ lang: "en", description: "Short-text", ogImage: "Hello there", canonical: "/canon", h1Count: 1, title: "Acme" });
  });
  it("finds og:image whether it is declared with property or name", () => {
    expect(parseHtml('<meta property="og:image" content="/a.png">').ogImage).toBe("/a.png");
    expect(parseHtml('<meta name="og:image" content="/b.png">').ogImage).toBe("/b.png");
  });
  it("takes lang only from the html element itself", () => {
    expect(parseHtml('<html data-lang="fr"><body></body></html>').lang).toBeNull();
    expect(parseHtml('<html><body><div lang="de"></div></body></html>').lang).toBeNull();
    expect(parseHtml('<HTML LANG="en-IN">').lang).toBe("en-IN");
  });
  it("finds JSON-LD types nested anywhere and normalises full URL types", () => {
    const ld = { "@context": "https://schema.org", "@type": "https://schema.org/Article", publisher: { "@type": "Organization", name: "A" }, mainEntity: { "@type": "FAQPage" }, author: [{ "@type": ["Person", "schema:Thing"] }] };
    const f = parseHtml(`<script type="application/ld+json">${JSON.stringify(ld)}</script>`);
    expect(f.jsonLdTypes.sort()).toEqual(["Article", "FAQPage", "Organization", "Person", "Thing"]);
  });
  it("accepts JSON-LD wrapped in comments or CDATA", () => {
    const f = parseHtml(`<script type="application/ld+json"><!-- {"@type":"Organization"} --></script><script type="application/ld+json">//<![CDATA[
{"@type":"WebSite"}
//]]></script><script type="application/ld+json"><![CDATA[{"@type":"Product"}]]></script>`);
    expect(f.jsonLdInvalid).toBe(0);
    expect(f.jsonLdTypes.sort()).toEqual(["Organization", "Product", "WebSite"]);
  });
  it("counts invalid JSON-LD without throwing", () => {
    expect(parseHtml('<script type="application/ld+json">{ nope</script>').jsonLdInvalid).toBe(1);
  });
  it("decodes entities before the title length is measured", () => {
    const f = parseHtml("<title>Acme&nbsp;&#8211;&#x2013;&ndash; widgets &amp;&amp; more</title>");
    expect(f.title).toBe("Acme ––– widgets && more");
    expect(decodeEntities("&amp;lt;")).toBe("&lt;"); // no double decoding
    expect(decodeEntities("&#0;&#99999999;&bogus;")).toBe("&#0;&#99999999;&bogus;");
  });
  it("does not count h1 inside scripts, styles or comments", () => {
    const f = parseHtml("<body><!-- <h1>old</h1> --><script>var s = '<h1>x</h1>'</script><style>/* <h1> */</style><h1>Real</h1></body>");
    expect(f.h1Count).toBe(1);
  });
  it("ignores meta and link tags inside comments and scripts", () => {
    const f = parseHtml('<!-- <link rel="canonical" href="/old"> --><script>document.write(\'<meta name="robots" content="noindex">\')</script>');
    expect(f.canonical).toBeNull();
    expect(f.metaNoindex).toBe(false);
  });
  it("still detects noindex from robots or googlebot meta", () => {
    expect(parseHtml('<meta name="googlebot" content="noindex">').metaNoindex).toBe(true);
    expect(parseHtml('<meta name=robots content="index,follow">').metaNoindex).toBe(false);
  });
  it("a '>' inside a quoted attribute does not end the tag", () => {
    expect(parseHtml('<meta name="description" content="a > b, and more">').description).toBe("a > b, and more");
  });
});

/* ---------------------------------------------------------------- network ranges, messages, storage size */

describe("network ranges (F11)", () => {
  it("blocks IPv4-compatible, SIIT and local-use NAT64 addresses", () => {
    for (const ip of ["::ffff:0:127.0.0.1", "::7f00:1", "::127.0.0.1", "::a00:1", "64:ff9b:1::1", "64:ff9b::7f00:1", "::1", "::"]) expect(isPrivateAddress(ip), ip).toBe(true);
  });
  it("still allows ordinary public addresses", () => {
    for (const ip of ["8.8.8.8", "1.1.1.1", "93.184.216.34", "2606:4700:4700::1111", "2a00:1450:4001:81b::200e"]) expect(isPrivateAddress(ip), ip).toBe(false);
  });
});

describe("what a caller can learn (F11) and what is stored (F12)", () => {
  it("'blocked' and 'unreachable' read the same", () => {
    const a = buildReport(good({ home: page({ ok: false, status: 0, error: "blocked" }) }));
    const b = buildReport(good({ home: page({ ok: false, status: 0, error: "unreachable" }) }));
    expect(a.unreachable).toBe(b.unreachable);
    expect(a.unreachable).not.toMatch(/public website|not one we can/i);
  });
  it("clips long titles, canonicals and details to a short length", () => {
    const long = "T".repeat(5000);
    const html = `<html lang="${"x".repeat(200)}"><head><title>${long}</title><link rel="canonical" href="https://a.com/${long}"><meta name="description" content="d"></head><body><h1>x</h1></body></html>`;
    const r = buildReport(good({ home: page({ body: html }) }));
    for (const c of r.checks) {
      expect(c.detail.length).toBeLessThanOrEqual(MAX_DETAIL_CHARS);
      if (c.fix) expect(c.fix.length).toBeLessThanOrEqual(300);
    }
    expect(JSON.stringify(r).length).toBeLessThan(20_000);
  });
});

/* ---------------------------------------------------------------- crawler list, weights, fetch options */

describe("crawler list", () => {
  it("includes every crawler the log analytics recognises, plus the robots-only tokens", () => {
    const agents = new Set(AI_CRAWLERS.map((c) => c.agent));
    for (const b of BOTS) expect(agents.has(b.token), b.token).toBe(true);
    for (const a of ["Bytespider", "Amazonbot", "DuckAssistBot", "meta-externalagent", "CCBot", "GoogleOther", "cohere-ai", "Google-Extended", "Applebot-Extended", "OAI-SearchBot", "ChatGPT-User"]) expect(agents.has(a), a).toBe(true);
  });
  it("has unique agents and readable labels", () => {
    const agents = AI_CRAWLERS.map((c) => c.agent);
    expect(new Set(agents).size).toBe(agents.length);
    for (const c of AI_CRAWLERS) expect(c.label.length).toBeGreaterThan(3);
  });
  it("checks weights still sum to 100", () => {
    const r = buildReport(good());
    expect(r.checks.reduce((n, c) => n + c.max, 0)).toBe(100);
    expect(r.score).toBe(100);
  });
});

describe("runReadinessCheck fetches (http-only bug)", () => {
  beforeEach(() => {
    fetchCalls.length = 0;
    for (const k of Object.keys(responses)) delete responses[k];
  });
  it("gives robots.txt, llms.txt and the sitemap the same http fallback as the homepage", async () => {
    responses["/"] = { body: goodHtml };
    responses["/robots.txt"] = { body: "User-agent: *\nAllow: /", headers: text }; // no Sitemap line, so /sitemap.xml is fetched too
    await runReadinessCheck("acme.com");
    const paths = fetchCalls.map((c) => c.path).sort();
    expect(paths).toEqual(["/", "/llms.txt", "/robots.txt", "/sitemap.xml"]);
    for (const c of fetchCalls) expect(c.opts?.allowHttpFallback, c.path).toBe(true);
  });
  it("does not fetch the sitemap when the site answered with a bot challenge", async () => {
    responses["/"] = { ok: false, status: 403, headers: { "cf-mitigated": "challenge" }, body: "<title>Just a moment...</title>" };
    const r = await runReadinessCheck("acme.com");
    expect(fetchCalls.map((c) => c.path)).not.toContain("/sitemap.xml");
    expect(r.ok && r.report.blocked).toBeTruthy();
  });
  it("still rejects an input that is not a public domain, before any fetch", async () => {
    const r = await runReadinessCheck("127.0.0.1");
    expect(r.ok).toBe(false);
    expect(fetchCalls).toHaveLength(0);
  });
});

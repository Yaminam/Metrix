// Technical AEO/GEO readiness check. No AI APIs, no storage: it fetches a handful of
// public files from the site the visitor names and scores what an answer engine's
// crawler would see. The parsers are pure so they can be tested without a network.

import { BOTS, crawlerLabel } from "@/lib/botlogs/bots";
import { normalizeDomain, safeFetch, type FetchedPage } from "./net";

export type Status = "pass" | "warn" | "fail";

/** Longest stored text (details, titles, URLs) inside a report. The site's own strings are untrusted. */
export const MAX_DETAIL_CHARS = 200;
/** Only the first part of a page is parsed: real pages carry their metadata near the top. */
export const HTML_PARSE_LIMIT = 300_000;

const clip = (v: string, n = MAX_DETAIL_CHARS) => (v.length > n ? `${v.slice(0, n - 1)}…` : v);

export type CheckResult = {
  id: string;
  group: "Access" | "Discovery" | "Page" | "Structured data";
  label: string;
  status: Status;
  points: number;
  max: number;
  detail: string;
  fix?: string;
};

export type CrawlerStatus = "allowed" | "blocked" | "partial" | "error" | "unknown";

export type ReadinessReport = {
  domain: string;
  score: number;
  grade: "Strong" | "Decent" | "Needs work" | "At risk" | "Unknown";
  checks: CheckResult[];
  crawlers: { agent: string; label: string; status: CrawlerStatus; blockedPaths?: string[] }[];
  /** Set when the site could not be reached at all. */
  unreachable?: string;
  /** Set when the site answered with a bot-protection challenge: nothing else can be judged. */
  blocked?: string;
  /** True when the page was longer than the part we read. */
  truncated?: boolean;
};

export const BOT_PROTECTION_MESSAGE =
  "We could not read this site because it blocks automated checks (a bot-protection challenge answered instead of the page). Nothing was scored. If you own the site, allow the Haylow-Readiness user agent in your firewall and check again.";

/* ------------------------------------------------------------------ parsers */

type CrawlerDef = { agent: string; label: string; search: boolean };

// robots.txt tokens that never appear as a log user-agent, so they are not in botlogs/bots.ts.
const ROBOTS_ONLY: CrawlerDef[] = [
  { agent: "Google-Extended", label: "Gemini grounding", search: true },
  { agent: "Applebot-Extended", label: "Apple AI", search: false },
];

// One list for both features: every crawler the log analytics recognises is also checked
// against robots.txt (a search or user-action crawler that is blocked cannot cite the site).
export const AI_CRAWLERS: CrawlerDef[] = [
  ...BOTS.map((b) => ({ agent: b.token, label: crawlerLabel(b), search: b.category === "search" || b.category === "user-action" })),
  ...ROBOTS_ONLY,
];

/* -------------------------------------------------------------- robots.txt */

type RobotsRule = { allow: boolean; path: string };
type RobotsGroup = { agents: string[]; rules: RobotsRule[]; disallow: string[]; allow: string[] };

/** "GPTBot/1.0 (+https://...)" -> "gptbot"; "*" stays "*". */
export function normalizeAgentToken(value: string): string {
  const v = value.trim().toLowerCase();
  if (v.startsWith("*")) return "*";
  return /^[a-z0-9_-]*/.exec(v)?.[0] ?? "";
}

export function parseRobots(text: string): { groups: RobotsGroup[]; sitemaps: string[] } {
  const groups: RobotsGroup[] = [];
  const sitemaps: string[] = [];
  let current: RobotsGroup | null = null;
  // A group is one or more User-agent lines followed by rules. Lines that are neither
  // (Sitemap, Crawl-delay, Host, unknown keys) do not close the run of User-agent lines.
  let inAgentRun = false;
  for (const rawLine of text.replace(/^\uFEFF/, "").split(/\r\n|\r|\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;
    const idx = line.indexOf(":");
    if (idx < 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();
    if (key === "sitemap") {
      if (value) sitemaps.push(value);
    } else if (key === "user-agent") {
      if (!current || !inAgentRun) {
        current = { agents: [], rules: [], disallow: [], allow: [] };
        groups.push(current);
      }
      const token = normalizeAgentToken(value);
      if (token) current.agents.push(token);
      inAgentRun = true;
    } else if (key === "disallow" || key === "allow") {
      inAgentRun = false;
      if (current) {
        current[key].push(value);
        current.rules.push({ allow: key === "allow", path: value.slice(0, 500) });
      }
    }
  }
  return { groups, sitemaps };
}

/** Glob match for robots paths: `*` is any run of characters, a trailing `$` anchors the end. Linear-ish, no regex. */
export function robotsPatternMatches(pattern: string, path: string): boolean {
  let pat = pattern.replace(/\*{2,}/g, "*");
  let anchored = false;
  if (pat.endsWith("$")) {
    anchored = true;
    pat = pat.slice(0, -1);
  }
  let p = 0;
  let s = 0;
  let star = -1;
  let mark = 0;
  while (s < path.length) {
    if (p >= pat.length && !anchored) return true; // pattern consumed: it is a prefix of the path
    if (p < pat.length && pat[p] === "*") {
      star = p++;
      mark = s;
    } else if (p < pat.length && pat[p] === path[s]) {
      p++;
      s++;
    } else if (star >= 0) {
      p = star + 1;
      s = ++mark;
    } else return false;
  }
  while (p < pat.length && pat[p] === "*") p++;
  return p >= pat.length;
}

function groupsFor(groups: RobotsGroup[], agent: string): RobotsGroup[] {
  const name = normalizeAgentToken(agent);
  const named = groups.filter((g) => g.agents.includes(name));
  return named.length ? named : groups.filter((g) => g.agents.includes("*"));
}

/** Longest matching rule wins; on a tie the allowing rule wins; no matching rule means allowed. */
export function pathAllowed(rules: RobotsRule[], path: string): boolean {
  let best: { len: number; allow: boolean } | null = null;
  for (const r of rules) {
    if (!r.path) continue; // "Disallow:" with nothing after it allows everything
    if (!robotsPatternMatches(r.path, path)) continue;
    const len = r.path.length;
    if (!best || len > best.len || (len === best.len && r.allow && !best.allow)) best = { len, allow: r.allow };
  }
  return best ? best.allow : true;
}

// Disallowed paths that are ordinary housekeeping: not worth flagging as blocked content.
const TECHNICAL_SEGMENTS = new Set([
  "wp-admin", "wp-login.php", "wp-json", "wp-includes", "wp-content", "cgi-bin", "admin", "administrator", "api", "_next", "login", "logout", "signin", "signup",
  "register", "account", "my-account", "cart", "checkout", "basket", "search", "tmp", "temp", "private", "includes", "scripts", "script", "assets", "static",
  "cdn-cgi", "feed", "xmlrpc.php", "trackback", "comments", "comment", "reset", "auth", "dashboard", "orgs", "staff", "node_modules",
]);

function isTechnicalPath(path: string): boolean {
  if (path.startsWith("*") || path.includes("?")) return true; // wildcard and query-string rules
  const segment = path.replace(/^\/+/, "").split("/")[0].replace(/[*$]+$/, "").toLowerCase();
  if (!segment) return false;
  return TECHNICAL_SEGMENTS.has(segment) || /\.(?:php|json|xml|txt|js|css)$/.test(segment);
}

export type CrawlerVerdict = { status: "allowed" | "blocked" | "partial"; blockedPaths: string[] };

export function crawlerVerdict(groups: RobotsGroup[], agent: string): CrawlerVerdict {
  const applicable = groupsFor(groups, agent);
  if (!applicable.length) return { status: "allowed", blockedPaths: [] };
  const rules = applicable.flatMap((g) => g.rules);
  if (!pathAllowed(rules, "/")) return { status: "blocked", blockedPaths: ["/"] };
  // "Disallow: /" with "Allow: /$" opens only the homepage: every other page is blocked.
  if (!pathAllowed(rules, "/a-page-on-the-site")) return { status: "partial", blockedPaths: ["/ (every page except the homepage)"] };
  const blockedPaths = [
    ...new Set(
      rules
        .filter((r) => !r.allow && r.path && !isTechnicalPath(r.path))
        .filter((r) => !pathAllowed(rules, r.path.replace(/[*$]/g, "")))
        .map((r) => r.path.slice(0, 80)),
    ),
  ].slice(0, 5);
  return { status: blockedPaths.length ? "partial" : "allowed", blockedPaths };
}

/** Whether `agent` may fetch the site root (kept for callers that only need a yes or no). */
export function crawlerAccess(groups: RobotsGroup[], agent: string): "allowed" | "blocked" {
  return pathAllowed(groupsFor(groups, agent).flatMap((g) => g.rules), "/") ? "allowed" : "blocked";
}

export type HtmlFacts = {
  title: string | null;
  description: string | null;
  canonical: string | null;
  ogImage: string | null;
  h1Count: number;
  lang: string | null;
  metaNoindex: boolean;
  jsonLdTypes: string[];
  jsonLdInvalid: number;
  /** The page was longer than the part that was read. */
  truncated: boolean;
};

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " ", ndash: "–", mdash: "—", hellip: "…", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”",
  copy: "©", reg: "®", trade: "™", middot: "·", bull: "•", laquo: "«", raquo: "»", euro: "€", pound: "£", rupee: "₹",
};

/** Decodes the common HTML entities in one pass (so "&amp;lt;" stays "&lt;") and collapses whitespace. */
export function decodeEntities(s: string): string {
  return s
    .replace(/&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([a-zA-Z]{2,8}));/g, (m, dec: string | undefined, hex: string | undefined, name: string | undefined) => {
      if (name) return NAMED_ENTITIES[name.toLowerCase()] ?? m;
      const cp = dec ? Number(dec) : parseInt(hex ?? "", 16);
      if (!Number.isFinite(cp) || cp < 1 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return m;
      return String.fromCodePoint(cp);
    })
    .replace(/\s+/g, " ")
    .trim();
}

/** ASCII-only lowercase: unlike toLowerCase() it never changes the string length, so indexes line up. */
function asciiLower(s: string): string {
  return s.replace(/[A-Z]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 32));
}

type Tag = { name: string; attrs: Record<string, string>; end: number };

const MAX_TAG_CHARS = 2000;

/**
 * Reads one tag whose name starts at `nameStart`, honouring quoted attribute values, within a
 * bounded window. Returns null when no closing `>` is found in that window (not a tag).
 */
function readTag(doc: string, nameStart: number, budget: { left: number }): Tag | null {
  let i = nameStart;
  const limit = Math.min(doc.length, nameStart + MAX_TAG_CHARS);
  while (i < limit && /[A-Za-z0-9:_-]/.test(doc[i])) i++;
  const name = asciiLower(doc.slice(nameStart, i));
  if (!name) return null;
  const attrs: Record<string, string> = {};
  while (i < limit) {
    budget.left--;
    if (budget.left < 0) return null;
    const ch = doc[i];
    if (ch === ">") return { name, attrs, end: i + 1 };
    if (ch === "/" || /\s/.test(ch)) {
      i++;
      continue;
    }
    // attribute name
    const ns = i;
    while (i < limit && !/[\s=>/]/.test(doc[i])) i++;
    const attr = asciiLower(doc.slice(ns, i));
    while (i < limit && /\s/.test(doc[i])) i++;
    let value = "";
    if (doc[i] === "=") {
      i++;
      while (i < limit && /\s/.test(doc[i])) i++;
      const q = doc[i];
      if (q === '"' || q === "'") {
        const close = doc.indexOf(q, i + 1);
        if (close < 0 || close >= limit) return null;
        value = doc.slice(i + 1, close);
        i = close + 1;
      } else {
        const vs = i;
        while (i < limit && !/[\s>]/.test(doc[i])) i++;
        value = doc.slice(vs, i);
      }
    }
    if (attr && !(attr in attrs)) attrs[attr] = value;
  }
  return null;
}

/** Strips comment, CDATA and script-comment wrappers some CMSes put around JSON-LD. */
function unwrapJsonLd(raw: string): string {
  return raw
    .replace(/^\s*(?:<!--|\/\/\s*<!\[CDATA\[|\/\*\s*<!\[CDATA\[\s*\*\/|<!\[CDATA\[)/, "")
    .replace(/(?:-->|\/\/\s*\]\]>|\/\*\s*\]\]>\s*\*\/|\]\]>)\s*$/, "")
    .trim();
}

function normalizeType(t: string): string {
  return t.replace(/^https?:\/\/schema\.org\//i, "").replace(/^schema:/i, "");
}

/** Walks the whole JSON-LD value (nested objects, arrays, @graph) and collects every @type. Bounded. */
function collectTypes(root: unknown, out: Set<string>) {
  const stack: { node: unknown; depth: number }[] = [{ node: root, depth: 0 }];
  let seen = 0;
  while (stack.length && seen < 5000) {
    const { node, depth } = stack.pop()!;
    seen++;
    if (Array.isArray(node)) {
      if (depth < 12) for (const n of node) stack.push({ node: n, depth: depth + 1 });
      continue;
    }
    if (!node || typeof node !== "object") continue;
    const obj = node as Record<string, unknown>;
    const t = obj["@type"];
    if (typeof t === "string") out.add(normalizeType(t));
    else if (Array.isArray(t)) for (const x of t) if (typeof x === "string") out.add(normalizeType(x));
    if (depth < 12) for (const v of Object.values(obj)) if (v && typeof v === "object") stack.push({ node: v, depth: depth + 1 });
  }
}

const MAX_LD_JSON_CHARS = 200_000;

/**
 * Reads the facts we score from a page with one linear pass. Comments, scripts and styles are
 * skipped (so a tag inside them is not counted), attribute parsing is bounded, and only the
 * first HTML_PARSE_LIMIT characters are read, so no input can make this quadratic.
 */
export function parseHtml(html: string): HtmlFacts {
  const truncated = html.length > HTML_PARSE_LIMIT;
  const doc = truncated ? html.slice(0, HTML_PARSE_LIMIT) : html;
  const lower = asciiLower(doc);
  const n = doc.length;
  // Total tag-scan steps. Each step consumes at least one character of a real tag, so a real page never needs more than its own length.
  const budget = { left: n + 1000 };

  let title: string | null = null;
  let description: string | null = null;
  let canonical: string | null = null;
  let ogImage: string | null = null;
  let lang: string | null = null;
  let h1Count = 0;
  let robots = "";
  const types = new Set<string>();
  let invalid = 0;
  let ldBlocks = 0;

  let i = 0;
  while (i < n && budget.left > 0) {
    const lt = doc.indexOf("<", i);
    if (lt < 0) break;
    if (lower.startsWith("<!--", lt)) {
      const e = doc.indexOf("-->", lt + 4);
      i = e < 0 ? n : e + 3;
      continue;
    }
    const c = lower.charCodeAt(lt + 1);
    const isLetter = c >= 97 && c <= 122;
    if (!isLetter) {
      i = lt + 1;
      continue;
    }
    const tag = readTag(doc, lt + 1, budget);
    if (!tag) {
      i = lt + 1;
      continue;
    }
    i = tag.end;
    const { name, attrs } = tag;
    if (name === "script" || name === "style") {
      const close = lower.indexOf(`</${name}`, tag.end);
      const contentEnd = close < 0 ? n : close;
      if (name === "script" && /application\/ld\+json/i.test(attrs.type ?? "") && ldBlocks < 50) {
        ldBlocks++;
        const body = doc.slice(tag.end, Math.min(contentEnd, tag.end + MAX_LD_JSON_CHARS));
        try {
          collectTypes(JSON.parse(unwrapJsonLd(body)), types);
        } catch {
          invalid++;
        }
      }
      i = close < 0 ? n : close + name.length + 2;
      continue;
    }
    switch (name) {
      case "title": {
        if (title === null) {
          const close = lower.indexOf("</title", tag.end);
          const end = close < 0 || close - tag.end > 1000 ? Math.min(n, tag.end + 1000) : close;
          title = decodeEntities(doc.slice(tag.end, end));
          i = close >= 0 && close === end ? close : end;
        }
        break;
      }
      case "meta": {
        const content = attrs.content;
        const key = (attrs.name ?? attrs.property ?? "").toLowerCase();
        const key2 = (attrs.property ?? "").toLowerCase();
        if (content !== undefined) {
          if (key === "description" && description === null) description = decodeEntities(content);
          if ((key === "og:image" || key2 === "og:image") && ogImage === null) ogImage = decodeEntities(content);
          if (key === "robots" || key === "googlebot") robots += ` ${content.toLowerCase()}`;
        }
        break;
      }
      case "link": {
        if (canonical === null && attrs.href !== undefined && (attrs.rel ?? "").toLowerCase().split(/\s+/).includes("canonical")) canonical = decodeEntities(attrs.href);
        break;
      }
      case "html": {
        if (lang === null && attrs.lang) lang = attrs.lang.trim().slice(0, 35);
        break;
      }
      case "h1":
        h1Count++;
        break;
    }
  }

  return {
    title,
    description,
    canonical,
    ogImage,
    h1Count,
    lang,
    metaNoindex: /\bnoindex\b|\bnone\b/.test(robots),
    jsonLdTypes: [...types].slice(0, 40),
    jsonLdInvalid: invalid,
    truncated,
  };
}

const HTML_LOOKING = /^\s*(?:<\?xml[^>]*>\s*)?<(?:!doctype|html|head|body|meta|title|script|div)\b/i;

/** A soft-404 (an HTML page served for a missing text file) must not count as the file existing. */
export function looksLikeTextFile(page: FetchedPage): boolean {
  if (!page.ok || !page.body.trim()) return false;
  const ct = (page.headers["content-type"] ?? "").toLowerCase();
  if (ct.includes("text/html")) return false;
  return !/^\s*<(!doctype|html)/i.test(page.body);
}

const ROBOTS_DIRECTIVE = /^[ \t]*(?:user-agent|allow|disallow|sitemap|crawl-delay)[ \t]*:/im;

/** A real robots.txt has at least one directive; an error message served as 200 does not. */
export function looksLikeRobots(page: FetchedPage): boolean {
  if (!page.ok || !page.body.trim()) return false;
  const head = page.body.replace(/^﻿/, "").slice(0, 2000);
  if (HTML_LOOKING.test(head)) return false;
  return ROBOTS_DIRECTIVE.test(page.body.slice(0, 200_000));
}

/** llms.txt is markdown: a heading or links. JSON, HTML and a plain "Not Found" do not count. */
export function looksLikeLlms(page: FetchedPage): boolean {
  if (!looksLikeTextFile(page)) return false;
  const ct = (page.headers["content-type"] ?? "").toLowerCase();
  if (ct.includes("json")) return false;
  const body = page.body.replace(/^﻿/, "").trim();
  if (body.startsWith("{") || body.startsWith("[") || HTML_LOOKING.test(body.slice(0, 500))) return false;
  const head = body.slice(0, 50_000);
  return /^#{1,6}\s+\S/m.test(head) || /\[[^\]\n]{1,200}\]\([^)\s]{1,500}\)/.test(head);
}

/** Bot-protection interstitials (Cloudflare and others): the page we got is not the site. */
export function isBotChallenge(page: FetchedPage): boolean {
  const h = page.headers;
  if ((h["cf-mitigated"] ?? "").toLowerCase() === "challenge") return true;
  const head = page.body.slice(0, 20_000);
  const marker = /<title>\s*(?:just a moment|attention required|access denied|checking your browser|verify(?:ing)? you are human|one more step)|cf-chl-|challenge-platform|__cf_chl|px-captcha|perimeterx|datadome|distil_r_captcha|Pardon Our Interruption|cf-browser-verification|Enable JavaScript and cookies to continue/i.test(head);
  const vendor = /cloudflare|akamai|imperva|sucuri|datadome|perimeterx/i.test(`${h.server ?? ""} ${h["x-sucuri-id"] ?? ""} ${h["x-datadome"] ?? ""}`);
  if ((page.status === 403 || page.status === 429) && (marker || vendor)) return true;
  if (page.status === 503 && marker) return true;
  return page.status === 200 && marker && /<title>\s*just a moment/i.test(head);
}

/* ------------------------------------------------------------------ scoring */

function score(id: string, group: CheckResult["group"], label: string, max: number, status: Status, detail: string, fix?: string): CheckResult {
  const points = status === "pass" ? max : status === "warn" ? Math.round(max / 2) : 0;
  return { id, group, label, status, points, max, detail, ...(status === "pass" ? {} : { fix }) };
}

export type ReportInput = {
  domain: string;
  home: FetchedPage;
  robots: FetchedPage;
  llms: FetchedPage;
  sitemap: FetchedPage | null;
};

export function buildReport(input: ReportInput): ReadinessReport {
  const { domain, home, robots, llms, sitemap } = input;

  if (!home.status) {
    // "Blocked" (a non-public address) and "unreachable" read the same, so the tool cannot be
    // used to learn which names resolve to internal addresses.
    const why =
      home.error === "timeout"
        ? "The site did not answer within 5 seconds. Slow or blocked responses also stop AI crawlers."
        : "We could not connect to that domain. Check the spelling, or whether the site is online.";
    return { domain, score: 0, grade: "At risk", checks: [], crawlers: [], unreachable: why };
  }

  if (isBotChallenge(home)) {
    return { domain, score: 0, grade: "Unknown", checks: [], crawlers: [], blocked: BOT_PROTECTION_MESSAGE };
  }

  const facts = parseHtml(home.body);
  const checks: CheckResult[] = [];
  const finalHttps = home.finalUrl.startsWith("https:");

  /* Access */
  checks.push(
    score("https", "Access", "Served over HTTPS", 5, finalHttps ? "pass" : "fail", finalHttps ? "The site loads over HTTPS." : "The site is served over plain HTTP.", "Install a certificate and redirect all http:// traffic to https://. Crawlers and users both distrust plain HTTP."),
  );

  const slow = home.ms;
  const reachable = home.ok;
  checks.push(
    score(
      "reachable",
      "Access",
      "Homepage responds fast",
      5,
      !reachable ? "fail" : slow < 1500 ? "pass" : slow < 3500 ? "warn" : "fail",
      !reachable ? `The homepage returned status ${home.status}.` : `Responded in ${(slow / 1000).toFixed(1)}s.`,
      !reachable ? "Make sure the homepage returns 200 to automated requests, not a block page or error." : "Aim for under 1.5 seconds. Cache the page at the edge and trim server work on the homepage.",
    ),
  );

  const xRobots = (home.headers["x-robots-tag"] ?? "").toLowerCase();
  const noindex = facts.metaNoindex || /\bnoindex\b|\bnone\b/.test(xRobots);
  checks.push(
    score("noindex", "Access", "Homepage is indexable", 10, noindex ? "fail" : "pass", noindex ? "The homepage carries a noindex directive, so search and answer engines are told to skip it." : "No noindex directive found.", "Remove the noindex meta tag or X-Robots-Tag header from the homepage."),
  );

  /* Crawlers */
  // A server error on robots.txt is not "no robots.txt": Google treats it as "crawl nothing".
  const robotsError = robots.status >= 500 || robots.status === 429;
  const robotsFound = !robotsError && looksLikeRobots(robots);
  const parsed = robotsFound ? parseRobots(robots.body) : { groups: [], sitemaps: [] };
  const verdicts = AI_CRAWLERS.map((c) => ({ c, v: robotsFound ? crawlerVerdict(parsed.groups, c.agent) : null }));
  const crawlers: ReadinessReport["crawlers"] = verdicts.map(({ c, v }) => ({
    agent: c.agent,
    label: c.label,
    status: robotsError ? "error" : v ? v.status : "unknown",
    ...(v && v.blockedPaths.length && v.status !== "blocked" ? { blockedPaths: v.blockedPaths.map((x) => clip(x, 80)) } : {}),
  }));
  checks.push(
    score(
      "robots",
      "Access",
      "robots.txt is available",
      5,
      robotsFound ? "pass" : robotsError ? "fail" : "warn",
      robotsFound ? "robots.txt found." : robotsError ? `robots.txt returned a server error (${robots.status}).` : "No robots.txt found. Crawlers assume everything is allowed, but you cannot point them to a sitemap.",
      robotsError ? "Make /robots.txt return 200 (or a plain 404). Crawlers that get a server error may treat the whole site as off limits." : "Publish /robots.txt with a Sitemap: line and explicit rules for AI crawlers.",
    ),
  );

  const blockedList = crawlers.filter((c) => c.status === "blocked");
  const partialList = crawlers.filter((c) => c.status === "partial");
  const blockedSearch = blockedList.filter((c) => AI_CRAWLERS.find((a) => a.agent === c.agent)?.search);
  const crawlerStatus: Status = robotsError ? "fail" : blockedSearch.length >= 2 ? "fail" : blockedList.length || partialList.length ? "warn" : "pass";
  const partialPaths = [...new Set(partialList.flatMap((c) => c.blockedPaths ?? []))].slice(0, 5);
  checks.push(
    score(
      "ai-crawlers",
      "Access",
      "AI crawlers are allowed",
      18,
      crawlerStatus,
      robotsError
        ? "robots.txt returned a server error, so AI crawlers may skip the whole site."
        : blockedList.length
          ? `Blocked in robots.txt: ${blockedList.map((c) => c.agent).join(", ")}.${partialPaths.length ? ` Some sections are also blocked: ${partialPaths.join(", ")}.` : ""}`
          : partialList.length
            ? `The homepage is open, but some sections are blocked for ${partialList.length} crawler${partialList.length === 1 ? "" : "s"}: ${partialPaths.join(", ")}.`
            : robotsFound
              ? `All ${crawlers.length} AI crawlers we checked are allowed.`
              : "No robots.txt rules, so AI crawlers are allowed by default.",
      robotsError
        ? "Fix the robots.txt server error first, then check again."
        : blockedList.length
          ? `Remove the Disallow rules for ${blockedList.map((c) => c.agent).join(", ")}. A brand that blocks ChatGPT-User or PerplexityBot cannot be quoted from its own site.`
          : `Check that the blocked sections (${partialPaths.join(", ")}) are meant to be hidden from AI assistants. Pages behind these rules cannot be cited.`,
    ),
  );

  /* Discovery */
  const sitemapInRobots = parsed.sitemaps.length > 0;
  const sitemapAtRoot = sitemap ? sitemap.ok && /<(urlset|sitemapindex)\b/i.test(sitemap.body) : false;
  checks.push(
    score(
      "sitemap",
      "Discovery",
      "XML sitemap",
      8,
      sitemapInRobots || sitemapAtRoot ? "pass" : "fail",
      sitemapInRobots ? "A Sitemap: line in robots.txt points crawlers to your sitemap." : sitemapAtRoot ? "Found /sitemap.xml, but robots.txt does not reference it." : "No sitemap found.",
      "Publish /sitemap.xml and add a Sitemap: line to robots.txt so new pages are found without waiting for links.",
    ),
  );
  if (sitemapAtRoot && !sitemapInRobots) {
    const c = checks[checks.length - 1];
    c.status = "warn";
    c.points = Math.round(c.max / 2);
    c.fix = "Add a Sitemap: line to robots.txt pointing at /sitemap.xml.";
  }

  const hasLlms = looksLikeLlms(llms);
  checks.push(
    score("llms", "Discovery", "llms.txt", 7, hasLlms ? "pass" : "fail", hasLlms ? "A /llms.txt file summarises the site for AI assistants." : "No /llms.txt found.", "Publish /llms.txt: a plain-text summary of what you do, with links to your key pages, written for AI assistants."),
  );

  /* Page */
  const tl = facts.title?.length ?? 0;
  checks.push(
    score("title", "Page", "Title tag", 5, !tl ? "fail" : tl >= 15 && tl <= 65 ? "pass" : "warn", !tl ? "No title tag." : `${tl} characters: "${clip(facts.title ?? "", 100)}"`, tl ? "Keep the title between 15 and 65 characters so it is not cut off, and lead with what the page is." : "Add a unique, descriptive <title>."),
  );
  const dl = facts.description?.length ?? 0;
  checks.push(
    score("description", "Page", "Meta description", 5, !dl ? "fail" : dl >= 70 && dl <= 165 ? "pass" : "warn", !dl ? "No meta description." : `${dl} characters.`, dl ? "Write 70 to 160 characters that state plainly what the site offers. Assistants often reuse it as the summary." : "Add a meta description that states plainly what the site offers."),
  );
  checks.push(
    score("canonical", "Page", "Canonical URL", 5, facts.canonical ? "pass" : "fail", facts.canonical ? `Canonical is ${clip(facts.canonical, 150)}` : "No canonical link.", 'Add <link rel="canonical"> so duplicate URLs are treated as one page.'),
  );
  checks.push(
    score("og-image", "Page", "Social preview image", 4, facts.ogImage ? "pass" : "fail", facts.ogImage ? "og:image is set." : "No og:image.", "Add an og:image (1200 x 630) so shares and link previews show a card."),
  );
  checks.push(
    score("h1", "Page", "One clear H1", 5, facts.h1Count === 1 ? "pass" : facts.h1Count === 0 ? "fail" : "warn", `${facts.h1Count} H1 heading${facts.h1Count === 1 ? "" : "s"} found.`, facts.h1Count === 0 ? "Add one H1 that states what the page is about." : "Use exactly one H1 per page."),
  );
  checks.push(
    score("lang", "Page", "Language declared", 3, facts.lang ? "pass" : "warn", facts.lang ? `<html lang="${clip(facts.lang, 35)}">` : "No lang attribute on <html>.", 'Set <html lang="en"> (or your language) so engines pick the right audience.'),
  );

  /* Structured data */
  const types = facts.jsonLdTypes;
  checks.push(
    score("jsonld", "Structured data", "JSON-LD present", 8, types.length ? (facts.jsonLdInvalid ? "warn" : "pass") : "fail", types.length ? `Types found: ${clip(types.slice(0, 8).join(", "), 120)}${facts.jsonLdInvalid ? `. ${facts.jsonLdInvalid} block(s) had invalid JSON.` : ""}` : "No JSON-LD structured data.", facts.jsonLdInvalid ? "Fix the invalid JSON in your ld+json script tags." : "Add JSON-LD (schema.org) to the homepage so machines can read who you are without guessing."),
  );
  const hasEntity = types.some((t) => ["Organization", "LocalBusiness", "Corporation", "Person", "WebSite", "SoftwareApplication", "Product"].includes(t));
  checks.push(
    score("entity", "Structured data", "Brand entity declared", 4, hasEntity ? "pass" : "fail", hasEntity ? "Organization or product entity found." : "No Organization, WebSite or Product entity.", "Add an Organization node with name, url, logo and sameAs links to your official profiles."),
  );
  const hasAnswers = types.some((t) => ["FAQPage", "Article", "BlogPosting", "HowTo", "QAPage"].includes(t));
  checks.push(
    score("answers", "Structured data", "Answer-ready content", 3, hasAnswers ? "pass" : "warn", hasAnswers ? "FAQ or article markup found." : "No FAQPage or Article markup on the homepage.", "Add a short FAQ section marked up as FAQPage, written as the exact questions buyers ask."),
  );

  for (const c of checks) {
    c.detail = clip(c.detail);
    if (c.fix) c.fix = clip(c.fix, 300);
  }
  const total = checks.reduce((n, c) => n + c.points, 0);
  const max = checks.reduce((n, c) => n + c.max, 0);
  const pct = Math.round((total / max) * 100);
  return {
    domain,
    score: pct,
    grade: pct >= 85 ? "Strong" : pct >= 65 ? "Decent" : pct >= 40 ? "Needs work" : "At risk",
    checks,
    crawlers,
    ...(facts.truncated || home.truncated ? { truncated: true } : {}),
  };
}

/** Full check: normalise, fetch four small files in parallel, score. */
export async function runReadinessCheck(input: string): Promise<{ ok: true; report: ReadinessReport } | { ok: false; error: string }> {
  const domain = normalizeDomain(input);
  if (!domain) return { ok: false, error: "Enter a public website domain, like example.com." };

  // Every fetch gets the same http fallback, so an http-only site is read consistently.
  const [home, robots, llms] = await Promise.all([
    safeFetch(domain, "/", { allowHttpFallback: true }),
    safeFetch(domain, "/robots.txt", { allowHttpFallback: true }),
    safeFetch(domain, "/llms.txt", { allowHttpFallback: true }),
  ]);

  const robotsHasSitemap = looksLikeRobots(robots) && parseRobots(robots.body).sitemaps.length > 0;
  const sitemap = home.status && !isBotChallenge(home) && !robotsHasSitemap ? await safeFetch(domain, "/sitemap.xml", { allowHttpFallback: true }) : null;

  return { ok: true, report: buildReport({ domain, home, robots, llms, sitemap }) };
}

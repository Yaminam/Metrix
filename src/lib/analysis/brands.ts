import { findAllMentionRanges, findFirstMentionIndex } from "@/lib/text-match";
import { matchPathPrefix, scopedKey, urlHostAndPath } from "@/lib/brand-url";
import type { BrandMention, SentimentLabel } from "./types";

export const MAX_BRANDS_PER_ANSWER = 25;

export type RawBrand = {
  name: string;
  website?: string | null;
  mentions?: number | null;
  snippet?: string | null;
  sentiment?: SentimentLabel | null;
};

/**
 * `paths` scopes `domain` to part of a site (a sub-brand inside a parent site, e.g. vipbags.com + ["/caprese"]).
 * When set, the bare host is NOT the brand: only URLs under those paths (and the alias domains) are.
 */
export type OwnBrand = { names: string[]; domain: string | null; aliasesDomains?: string[]; paths?: string[] };

const LEGAL_SUFFIXES = new Set([
  "ltd", "limited", "llc", "inc", "incorporated", "corp", "corporation", "co", "gmbh", "pvt", "plc", "pty", "llp", "lp", "sa", "ag", "bv", "nv", "srl", "pte", "company",
]);

// AI products and search engines: they are the channel, not a brand to rank.
const AI_PRODUCT_NAMES = new Set([
  "chatgpt", "chat gpt", "gpt", "gpt4", "gpt 4", "gpt 5", "openai", "gemini", "google", "google gemini", "bard", "claude", "anthropic", "perplexity", "perplexity ai",
  "grok", "xai", "copilot", "microsoft copilot", "bing", "google search", "ai overviews", "ai overview", "siri", "alexa", "meta ai", "llama",
]);

// Directories, review sites and platforms that are shown as sources rather than as brands.
const DIRECTORY_NAMES = new Set([
  "clutch", "g2", "g2 crowd", "capterra", "goodfirms", "trustpilot", "designrush", "sortlist", "upcity", "yelp", "glassdoor", "software advice", "getapp", "trustradius",
  "reddit", "quora", "wikipedia", "youtube", "linkedin", "medium", "facebook", "instagram", "x", "twitter", "tiktok", "pinterest", "github", "stack overflow", "forbes", "crunchbase",
  "product hunt", "gartner peer insights", "the manifest", "expertise com", "topseos", "trustmary",
]);

const GENERIC_WORDS = new Set([
  "the", "a", "an", "and", "or", "seo", "ai", "agency", "agencies", "company", "companies", "best", "top", "software", "tool", "tools", "platform", "platforms",
  "services", "service", "solutions", "solution", "other", "others", "options", "option", "brand", "brands", "marketing", "digital", "web", "website", "online",
  "example", "examples", "none", "n a", "na", "unknown", "etc", "user", "users", "customer", "customers", "team", "we", "you", "it", "they",
]);

export function normaliseDomain(input: string | null | undefined): string | null {
  if (!input) return null;
  let s = input.trim().toLowerCase();
  if (!s) return null;
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, "");
  s = s.split(/[/?#]/)[0] ?? "";
  s = s.replace(/^[^@]*@/, "").replace(/:\d+$/, "").replace(/^www\d?\./, "").replace(/\.+$/, "");
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(s)) return null;
  return s;
}

/** Registrable-ish root: strips a leading subdomain when the host has 3+ labels and is not a known 2-level TLD. */
export function rootDomain(domain: string): string {
  const parts = domain.split(".");
  if (parts.length <= 2) return domain;
  const twoLevel = new Set(["co", "com", "org", "net", "gov", "edu", "ac"]);
  const tail = parts.slice(-2);
  if (parts[parts.length - 1].length === 2 && twoLevel.has(tail[0])) return parts.slice(-3).join(".");
  return tail.join(".");
}

function stripLegalSuffix(words: string[]): string[] {
  const out = [...words];
  while (out.length > 1 && LEGAL_SUFFIXES.has(out[out.length - 1].toLowerCase().replace(/\./g, ""))) out.pop();
  return out;
}

/** Lower case, punctuation stripped, legal suffixes removed. "TechMagnate Ltd." -> "techmagnate". */
export function normaliseName(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]s\b/g, "")
    .replace(/[^\p{L}\p{N}\s.]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  const words = stripLegalSuffix(cleaned.split(" ").filter(Boolean));
  return words.join(" ").replace(/\./g, "").trim();
}

/** Comparison key that also ignores spaces: "Tech Magnate" and "TechMagnate" match. */
export function compactName(name: string): string {
  return normaliseName(name).replace(/\s+/g, "");
}

/** Display name: original casing, trimmed, legal suffix and trailing punctuation removed. */
export function cleanDisplayName(name: string): string {
  const words = name.replace(/\s+/g, " ").trim().replace(/[,;:.\-\s]+$/, "").split(" ").filter(Boolean);
  const stripped = stripLegalSuffix(words.map((w) => w.replace(/,$/, "")));
  return stripped.join(" ").replace(/[,;:.\-\s]+$/, "").trim();
}

export function isIgnoredBrandName(name: string): boolean {
  const n = normaliseName(name);
  if (!n || n.length < 2) return true;
  if (/^\d+$/.test(n)) return true;
  return AI_PRODUCT_NAMES.has(n) || DIRECTORY_NAMES.has(n) || GENERIC_WORDS.has(n);
}

/** Domain a citation URL belongs to whose host label matches this brand name, else null. */
export function domainFromCitations(name: string, citationDomains: string[]): string | null {
  const key = compactName(name);
  if (key.length < 4) return null;
  for (const d of citationDomains) {
    const label = rootDomain(d).split(".")[0].replace(/-/g, "");
    if (label === key) return d;
  }
  return null;
}

function hostMatches(d: string, o: string): boolean {
  return d === o || d.endsWith(`.${o}`) || rootDomain(d) === rootDomain(o);
}

/** Whole-site ownership by host. A path-scoped brand does not own its primary host, only its alias domains. */
export function isOwnDomain(domain: string | null | undefined, own: OwnBrand): boolean {
  const d = normaliseDomain(domain);
  if (!d) return false;
  const scoped = (own.paths ?? []).length > 0;
  const domains = [scoped ? null : own.domain, ...(own.aliasesDomains ?? [])].map(normaliseDomain).filter((x): x is string => Boolean(x));
  return domains.some((o) => hostMatches(d, o));
}

/** The brand path a URL falls under ("/caprese"), or null: not a scoped brand, or the URL is outside every path. */
export function ownPathOf(url: string | null | undefined, own: OwnBrand): string | null {
  const paths = own.paths ?? [];
  const primary = normaliseDomain(own.domain);
  const hp = urlHostAndPath(url);
  if (!paths.length || !primary || !hp || !hostMatches(hp.host, primary)) return null;
  return matchPathPrefix(hp.path, paths);
}

/** Page-level ownership: a whole-site brand owns every URL on its host, a path-scoped brand only its paths. */
export function isOwnUrl(url: string | null | undefined, own: OwnBrand): boolean {
  const hp = urlHostAndPath(url);
  if (!hp) return false;
  return isOwnDomain(hp.host, own) || ownPathOf(url, own) !== null;
}

export function isOwnName(name: string, own: OwnBrand): boolean {
  const key = compactName(name);
  if (!key) return false;
  return own.names.some((n) => compactName(n) === key);
}

/** Deterministic own-brand detection over the answer text and its citation URLs. */
export function detectOwnInText(
  text: string,
  citationUrls: string[],
  own: OwnBrand,
): { inText: boolean; inCitations: boolean; firstIndex: number; count: number } {
  let firstIndex = -1;
  let count = 0;
  const needles = own.names.filter((n) => n.trim());
  for (const n of needles) {
    const idx = findFirstMentionIndex(text, n);
    if (idx !== -1 && (firstIndex === -1 || idx < firstIndex)) firstIndex = idx;
  }
  // Count non-overlapping hits across names by union of ranges.
  const seen = new Set<number>();
  for (const n of needles) for (const r of findAllMentionRanges(text, n)) if (!seen.has(r.start)) { seen.add(r.start); count++; }

  const primary = normaliseDomain(own.domain);
  const scopedNeedles = primary ? (own.paths ?? []).map((p) => scopedKey(primary, p)) : [];
  const domains = [...(scopedNeedles.length ? scopedNeedles : [primary]), ...(own.aliasesDomains ?? []).map(normaliseDomain)].filter((x): x is string => Boolean(x));
  const lower = text.toLowerCase();
  for (const d of domains) {
    const idx = lower.indexOf(d);
    if (idx !== -1) {
      if (firstIndex === -1 || idx < firstIndex) firstIndex = idx;
      count++;
    }
  }
  const inCitations = citationUrls.some((u) => isOwnUrl(u, own));
  return { inText: firstIndex !== -1, inCitations, firstIndex, count };
}

type Candidate = {
  name: string;
  key: string;
  domain: string | null;
  mentions: number;
  snippet: string | null;
  sentiment: SentimentLabel | null;
  order: number;
};

/**
 * Turns the model's raw brand list into canonical, merged brands: strips legal
 * suffixes, drops generic words / AI products / directories, resolves a domain
 * (stated or from a matching citation), merges variants by domain then by
 * normalised name, flags the customer's own brand and caps the list.
 */
export function normaliseBrands(args: {
  raw: RawBrand[];
  text: string;
  citationDomains: string[];
  own: OwnBrand;
  max?: number;
}): BrandMention[] {
  const { raw, text, citationDomains, own } = args;
  const max = args.max ?? MAX_BRANDS_PER_ANSWER;
  const candidates: Candidate[] = [];

  raw.forEach((b, i) => {
    if (!b || typeof b.name !== "string") return;
    const display = cleanDisplayName(b.name);
    const own_ = isOwnName(display, own) || isOwnDomain(normaliseDomain(b.website), own);
    if (!display || (!own_ && isIgnoredBrandName(display))) return;
    const stated = normaliseDomain(b.website);
    const domain = stated ?? domainFromCitations(display, citationDomains);
    candidates.push({
      name: display,
      key: compactName(display),
      domain,
      mentions: Math.max(1, Math.round(Number(b.mentions) || 1)),
      snippet: b.snippet ? String(b.snippet).slice(0, 200) : null,
      sentiment: b.sentiment ?? null,
      order: i,
    });
  });

  const merged: Candidate[] = [];
  for (const c of candidates) {
    const hit = merged.find(
      (m) => (m.domain && c.domain && rootDomain(m.domain) === rootDomain(c.domain)) || m.key === c.key,
    );
    if (!hit) {
      merged.push({ ...c });
      continue;
    }
    hit.mentions += c.mentions;
    if (!hit.domain && c.domain) hit.domain = c.domain;
    if (!hit.snippet && c.snippet) hit.snippet = c.snippet;
    if (!hit.sentiment && c.sentiment) hit.sentiment = c.sentiment;
    // Prefer the name that is not just a domain-looking or all-caps variant; keep the first otherwise.
    if (hit.name === hit.name.toUpperCase() && c.name !== c.name.toUpperCase()) hit.name = c.name;
  }

  // Own brand: deterministic first.
  const detection = detectOwnInText(text, [], own);
  const ownName = own.names.find((n) => n.trim()) ?? null;
  const out: (BrandMention & { _idx: number; _order: number })[] = merged.map((m) => {
    const isOwn = isOwnName(m.name, own) || isOwnDomain(m.domain, own);
    let idx = findFirstMentionIndex(text, m.name);
    if (idx === -1 && m.domain) idx = text.toLowerCase().indexOf(m.domain);
    const literalCount = findAllMentionRanges(text, m.name).length;
    return {
      name: isOwn && ownName ? ownName : m.name,
      domain: isOwn ? normaliseDomain(own.domain) ?? m.domain : m.domain,
      position: null,
      sentiment: m.sentiment,
      mentions: Math.max(literalCount, m.mentions),
      snippet: m.snippet,
      isOwn,
      _idx: idx,
      _order: m.order,
    };
  });

  // Own brand literally in the text but missing from the model's list: add it.
  if (detection.inText && ownName && !out.some((b) => b.isOwn)) {
    out.push({
      name: ownName,
      domain: normaliseDomain(own.domain),
      position: null,
      sentiment: null,
      mentions: Math.max(1, detection.count),
      snippet: null,
      isOwn: true,
      _idx: detection.firstIndex,
      _order: Number.MAX_SAFE_INTEGER,
    });
  }
  // Collapse duplicates of own that came in under different keys.
  const ownRows = out.filter((b) => b.isOwn);
  if (ownRows.length > 1) {
    const keep = ownRows[0];
    for (const extra of ownRows.slice(1)) {
      keep.mentions += extra.mentions;
      keep.snippet = keep.snippet ?? extra.snippet;
      keep.sentiment = keep.sentiment ?? extra.sentiment;
      keep._idx = keep._idx === -1 ? extra._idx : extra._idx === -1 ? keep._idx : Math.min(keep._idx, extra._idx);
      out.splice(out.indexOf(extra), 1);
    }
  }

  // Order of appearance: text offset when we can find it, model order otherwise.
  out.sort((a, b) => {
    if (a._idx !== -1 && b._idx !== -1) return a._idx - b._idx;
    if (a._idx !== -1) return -1;
    if (b._idx !== -1) return 1;
    return a._order - b._order;
  });

  let capped = out;
  if (out.length > max) {
    // Keep own brand always, then earliest appearing.
    const ownRow = out.find((b) => b.isOwn);
    capped = out.slice(0, max);
    if (ownRow && !capped.includes(ownRow)) capped = [...capped.slice(0, max - 1), ownRow];
  }
  return capped.map((b, i) => ({
    name: b.name,
    domain: b.domain,
    position: i + 1,
    sentiment: b.sentiment,
    mentions: b.mentions,
    snippet: b.snippet,
    isOwn: b.isOwn,
  }));
}

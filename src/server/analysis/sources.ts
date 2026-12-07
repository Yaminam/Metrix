import type { SupabaseClient } from "@supabase/supabase-js";
import { isOwnDomain, isOwnUrl, normaliseDomain, rootDomain, type OwnBrand } from "@/lib/analysis/brands";
import { callWithFallback, type Provider, type StructuredCaller } from "./llm";
import type { SourceRow } from "@/lib/analysis/types";

export const DOMAIN_TYPES = ["corporate", "ugc", "editorial", "reference", "institutional", "review", "you", "other"] as const;
export type DomainType = (typeof DOMAIN_TYPES)[number];

const UGC = new Set([
  "reddit.com", "quora.com", "youtube.com", "youtu.be", "linkedin.com", "medium.com", "x.com", "twitter.com", "facebook.com", "instagram.com", "tiktok.com",
  "pinterest.com", "tumblr.com", "substack.com", "stackoverflow.com", "stackexchange.com", "github.com", "discord.com", "wordpress.com", "blogspot.com", "dev.to",
  "hashnode.com", "producthunt.com", "vimeo.com", "twitch.tv", "threads.net", "bsky.app", "mastodon.social", "hackernoon.com",
]);
const REFERENCE = new Set(["wikipedia.org", "wikimedia.org", "wikidata.org", "britannica.com", "investopedia.com", "dictionary.com", "merriam-webster.com", "wikihow.com"]);
const REVIEW = new Set([
  "clutch.co", "g2.com", "capterra.com", "goodfirms.co", "trustpilot.com", "trustradius.com", "softwareadvice.com", "getapp.com", "designrush.com", "sortlist.com",
  "upcity.com", "yelp.com", "glassdoor.com", "gartner.com", "themanifest.com", "sitejabber.com", "bbb.org", "consumeraffairs.com", "expertise.com", "topseos.com",
]);
const EDITORIAL = new Set([
  "forbes.com", "techcrunch.com", "theverge.com", "wired.com", "nytimes.com", "wsj.com", "bbc.com", "bbc.co.uk", "cnn.com", "reuters.com", "bloomberg.com", "theguardian.com",
  "businessinsider.com", "entrepreneur.com", "inc.com", "fastcompany.com", "hbr.org", "zdnet.com", "cnet.com", "pcmag.com", "techradar.com", "engadget.com", "mashable.com",
  "searchengineland.com", "searchenginejournal.com", "searchenginewatch.com", "econsultancy.com", "adweek.com", "adage.com", "moz.com", "backlinko.com",
  "neilpatel.com", "contentmarketinginstitute.com", "socialmediaexaminer.com", "economictimes.indiatimes.com",
  "timesofindia.indiatimes.com", "hindustantimes.com", "livemint.com", "business-standard.com", "thehindu.com", "ndtv.com", "yourstory.com", "inc42.com", "medianama.com",
  "financialexpress.com", "moneycontrol.com", "thenextweb.com", "venturebeat.com", "gizmodo.com", "vox.com", "time.com", "usatoday.com", "washingtonpost.com", "ft.com",
  "economist.com", "digitaltrends.com", "tomsguide.com", "tomshardware.com", "makeuseof.com", "lifewire.com",
]);

/** Rule-based domain classification. Returns null when the domain is unknown (goes to the LLM). */
export function ruleDomainType(domain: string, own?: OwnBrand | null, url?: string | null): DomainType | null {
  // With a url the page decides (a path-scoped brand owns only its pages); without one, the host does.
  if (own && (url ? isOwnUrl(url, own) : isOwnDomain(domain, own))) return "you";
  const root = rootDomain(domain);
  const tld = domain.split(".").slice(-1)[0];
  if (UGC.has(root) || UGC.has(domain)) return "ugc";
  if (REFERENCE.has(root) || root.startsWith("wikipedia.")) return "reference";
  if (REVIEW.has(root) || REVIEW.has(domain)) return "review";
  if (tld === "gov" || tld === "edu" || /\.(gov|edu|ac|mil)\.[a-z]{2}$/.test(domain) || root.endsWith(".gov") || root.endsWith(".edu") || domain.endsWith(".europa.eu") || domain.endsWith(".nic.in")) {
    return "institutional";
  }
  if (EDITORIAL.has(root) || EDITORIAL.has(domain)) return "editorial";
  if (/(^|[.-])(news|times|post|journal|magazine|tribune|gazette|herald)([.-]|$)/.test(root.split(".")[0] ?? "") && root.split(".")[0].length > 4) return "editorial";
  return null;
}

/** URL shape classification. */
export function classifyUrl(url: string): string {
  let path = "";
  try {
    const u = new URL(/^[a-z]+:\/\//i.test(url) ? url : `https://${url}`);
    path = decodeURIComponent(u.pathname).toLowerCase();
  } catch {
    return "other";
  }
  const trimmed = path.replace(/\/+$/, "");
  if (trimmed === "" || /^\/(index|home)(\.\w+)?$/.test(trimmed) || /^\/[a-z]{2}(-[a-z]{2})?$/.test(trimmed)) return "homepage";
  if (/(^|[/-])(vs|versus|compare|comparison|alternatives?)([/-]|$)/.test(trimmed) || /\bvs\b/.test(trimmed)) return "comparison";
  if (/(^|[/-])(best|top)-[\w-]*|(^|[/-])top-?\d+|(^|[/-])\d+-(best|top)|list-of|(^|[/-])\d+-[\w-]*(tools|companies|agencies|apps|software|platforms|services|providers|options)/.test(trimmed)) return "listicle";
  if (/how-to|how-do|how-can|guide|tutorial|step-by-step|(^|\/)learn(\/|$)|(^|\/)docs?(\/|$)/.test(trimmed)) return "how_to_guide";
  if (/^\/(company|companies|profile|profiles|in|user|users|u|r|biz|agency|agencies|people|author|authors|@[^/]+|c|channel|pub)(\/|$)/.test(trimmed) || /^\/@/.test(trimmed)) return "profile";
  if (/^\/(category|categories|tag|tags|topic|topics|collections?|directory|browse|industries|industry)(\/|$)/.test(trimmed)) return "category_page";
  if (/^\/(products?|pricing|features?|solutions?|services?|shop|store|p|item|dp)(\/|$)/.test(trimmed)) return "product_page";
  if (/^\/(blog|news|articles?|posts?|insights|resources|stories|press|magazine|wiki|questions|answers)(\/|$)/.test(trimmed) || /\/\d{4}\/\d{1,2}\//.test(trimmed)) return "article";
  const segments = trimmed.split("/").filter(Boolean);
  const last = segments[segments.length - 1] ?? "";
  if (segments.length >= 1 && last.split("-").length >= 5) return "article";
  return "other";
}

type CitationIn = { url: string; title?: string; domain?: string };

/** Sources with domain, urlType and rule-based domainType (null when unknown). De-duplicated by URL, in citation order. */
export function buildSourceRows(citations: CitationIn[], own?: OwnBrand | null): SourceRow[] {
  const rows: SourceRow[] = [];
  const seen = new Set<string>();
  for (const c of citations ?? []) {
    if (!c || typeof c.url !== "string") continue;
    const domain = normaliseDomain(c.url) ?? normaliseDomain(c.domain);
    if (!domain) continue;
    const key = c.url.trim();
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({
      url: key,
      domain,
      title: c.title?.trim() || null,
      position: rows.length + 1,
      urlType: classifyUrl(key),
      domainType: ruleDomainType(domain, own, key),
    });
  }
  return rows;
}

const CLASSIFY_SYSTEM =
  "Classify each website domain by what kind of site it is. Types: corporate (a company's or product's own site), ugc (user-generated content or social platform), editorial (news, magazine or blog publisher), reference (encyclopedia or reference), institutional (government, education, non-profit body), review (review or directory site that rates providers), other. Judge by the domain name only; if unsure use corporate.";

function classifyRequest(domains: string[]) {
  const enumValues = ["corporate", "ugc", "editorial", "reference", "institutional", "review", "other"];
  return {
    toolName: "record_domain_types",
    toolDescription: "Record the site type for each domain.",
    system: CLASSIFY_SYSTEM,
    user: `Domains:\n${domains.join("\n")}`,
    claudeSchema: {
      type: "object",
      properties: {
        domains: {
          type: "array",
          items: {
            type: "object",
            properties: { domain: { type: "string" }, type: { type: "string", enum: enumValues } },
            required: ["domain", "type"],
            additionalProperties: false,
          },
        },
      },
      required: ["domains"],
      additionalProperties: false,
    },
    geminiSchema: {
      type: "OBJECT",
      properties: {
        domains: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: { domain: { type: "STRING" }, type: { type: "STRING", enum: enumValues } },
            required: ["domain", "type"],
          },
        },
      },
      required: ["domains"],
    },
    maxTokens: 1500,
  };
}

export type ClassifyDeps = {
  supabase?: SupabaseClient | null;
  caller?: StructuredCaller;
  primary?: Provider;
};

/**
 * Fills domainType on rows the rules could not decide. Reads the domain_types
 * cache first, sends only remaining unknown domains in ONE batched call and
 * writes the results back. Never throws: on any failure unknown domains
 * default to "corporate". Returns the cost of the call (0 when cached).
 */
export async function classifyUnknownDomains(rows: SourceRow[], deps: ClassifyDeps = {}): Promise<{ rows: SourceRow[]; costUsd: number }> {
  const unknown = [...new Set(rows.filter((r) => !r.domainType).map((r) => r.domain))];
  if (!unknown.length) return { rows, costUsd: 0 };

  const resolved = new Map<string, string>();
  let costUsd = 0;
  const sb = deps.supabase ?? null;

  try {
    if (sb) {
      const { data } = await sb.from("domain_types").select("domain, type").in("domain", unknown);
      for (const r of (data ?? []) as { domain: string; type: string }[]) resolved.set(r.domain, r.type);
    }
  } catch (e) {
    console.error("domain_types cache read failed:", e instanceof Error ? e.message : e);
  }

  const todo = unknown.filter((d) => !resolved.has(d)).slice(0, 40);
  if (todo.length) {
    try {
      const res = await callWithFallback(classifyRequest(todo), { caller: deps.caller, primary: deps.primary });
      costUsd += res.costUsd;
      const list = (res.data as { domains?: { domain?: unknown; type?: unknown }[] } | null)?.domains;
      const fresh: { domain: string; type: string; source: "llm"; updated_at: string }[] = [];
      for (const item of Array.isArray(list) ? list : []) {
        const d = typeof item?.domain === "string" ? normaliseDomain(item.domain) : null;
        const t = typeof item?.type === "string" ? item.type.toLowerCase() : "";
        if (d && todo.includes(d) && (DOMAIN_TYPES as readonly string[]).includes(t) && t !== "you") {
          resolved.set(d, t);
          fresh.push({ domain: d, type: t, source: "llm", updated_at: new Date().toISOString() });
        }
      }
      if (sb && fresh.length) {
        try {
          const { error } = await sb.from("domain_types").upsert(fresh, { onConflict: "domain" });
          if (error) console.error("domain_types cache write failed:", error.message);
        } catch (e) {
          console.error("domain_types cache write failed:", e instanceof Error ? e.message : e);
        }
      }
    } catch (e) {
      console.error("domain classification failed, defaulting to corporate:", e instanceof Error ? e.message : e);
    }
  }

  return { rows: rows.map((r) => (r.domainType ? r : { ...r, domainType: resolved.get(r.domain) ?? "corporate" })), costUsd };
}

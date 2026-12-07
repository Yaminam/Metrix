// Free entity facts: does the brand have a Wikipedia article or a Wikidata item?
//
// Fixed hosts only (en.wikipedia.org, www.wikidata.org), so there is no user-controlled
// URL and no SSRF surface. Redirects are refused. Everything is best effort with a short
// timeout: a failure returns null and never blocks a page, a setup step or a run.
//
// Honesty rule: a title match is a candidate, not proof. The UI says "check this is your
// brand" and nothing here implies a Wikipedia page changes how AI assistants rank a brand.

export const WIKI_HOSTS = ["en.wikipedia.org", "www.wikidata.org"] as const;
export const ENTITY_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const LOOKUP_TIMEOUT_MS = 4000;

const USER_AGENT = "Haylow/1.0 (https://haylow.ai; entity lookup, contact via site)";

export type WikipediaFact = {
  exists: boolean;
  /** "exact" = an article titled the same as the brand; "possible" = closest search result. */
  match: "exact" | "possible" | "none";
  title: string | null;
  url: string | null;
  description: string | null;
  disambiguation: boolean;
};

export type WikidataFact = {
  exists: boolean;
  match: "exact" | "possible" | "none";
  id: string | null;
  label: string | null;
  description: string | null;
  url: string | null;
};

export function normalizeName(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Clean a brand name into a safe search string (length capped, no control characters). */
export function searchTerm(brand: string): string | null {
  const t = brand.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);
  return t.length >= 2 ? t : null;
}

export function wikipediaUrl(title: string): string {
  return `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;
}

const NONE_WIKIPEDIA: WikipediaFact = { exists: false, match: "none", title: null, url: null, description: null, disambiguation: false };
const NONE_WIKIDATA: WikidataFact = { exists: false, match: "none", id: null, label: null, description: null, url: null };

/**
 * Parses the MediaWiki action API response for
 * action=query&generator=search&prop=pageprops|description&ppprop=disambiguation.
 * Pages come back with an `index` giving the search rank.
 */
export function parseWikipediaSearch(data: unknown, brand: string): WikipediaFact {
  const pages = (data as { query?: { pages?: unknown } } | null)?.query?.pages;
  if (!Array.isArray(pages) || pages.length === 0) return NONE_WIKIPEDIA;

  type Page = { title?: unknown; index?: unknown; description?: unknown; pageprops?: { disambiguation?: unknown }; missing?: unknown };
  const rows = (pages as Page[])
    .filter((p) => typeof p?.title === "string" && !p.missing)
    .sort((a, b) => Number(a.index ?? 99) - Number(b.index ?? 99));
  if (rows.length === 0) return NONE_WIKIPEDIA;

  const want = normalizeName(brand);
  const exact = rows.find((p) => normalizeName(p.title as string) === want);
  const pick = exact ?? rows[0];
  const title = pick.title as string;
  return {
    exists: true,
    match: exact ? "exact" : "possible",
    title,
    url: wikipediaUrl(title),
    description: typeof pick.description === "string" ? pick.description.slice(0, 200) : null,
    disambiguation: pick.pageprops?.disambiguation !== undefined,
  };
}

/** Parses action=wbsearchentities. */
export function parseWikidataSearch(data: unknown, brand: string): WikidataFact {
  const rows = (data as { search?: unknown } | null)?.search;
  if (!Array.isArray(rows) || rows.length === 0) return NONE_WIKIDATA;

  type Row = { id?: unknown; label?: unknown; description?: unknown };
  const valid = (rows as Row[]).filter((r) => typeof r?.id === "string" && /^Q\d+$/.test(r.id as string));
  if (valid.length === 0) return NONE_WIKIDATA;

  const want = normalizeName(brand);
  const exact = valid.find((r) => typeof r.label === "string" && normalizeName(r.label) === want);
  const pick = exact ?? valid[0];
  const id = pick.id as string;
  return {
    exists: true,
    match: exact ? "exact" : "possible",
    id,
    label: typeof pick.label === "string" ? pick.label.slice(0, 120) : null,
    description: typeof pick.description === "string" ? pick.description.slice(0, 200) : null,
    url: `https://www.wikidata.org/wiki/${id}`,
  };
}

type Fetcher = typeof fetch;

async function getJson(url: URL, fetcher: Fetcher): Promise<unknown | null> {
  if (!(WIKI_HOSTS as readonly string[]).includes(url.hostname) || url.protocol !== "https:") return null;
  try {
    const res = await fetcher(url, {
      headers: { "user-agent": USER_AGENT, accept: "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function lookupWikipedia(brand: string, fetcher: Fetcher = fetch): Promise<WikipediaFact | null> {
  const term = searchTerm(brand);
  if (!term) return null;
  const url = new URL("https://en.wikipedia.org/w/api.php");
  url.search = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    generator: "search",
    gsrsearch: term,
    gsrlimit: "5",
    gsrnamespace: "0",
    prop: "pageprops|description",
    ppprop: "disambiguation",
    origin: "*",
  }).toString();
  const data = await getJson(url, fetcher);
  // A response with no `query` key means "no results", which is a real answer; null means the call failed.
  if (data === null) return null;
  return parseWikipediaSearch(data, term);
}

export async function lookupWikidata(brand: string, fetcher: Fetcher = fetch): Promise<WikidataFact | null> {
  const term = searchTerm(brand);
  if (!term) return null;
  const url = new URL("https://www.wikidata.org/w/api.php");
  url.search = new URLSearchParams({
    action: "wbsearchentities",
    format: "json",
    language: "en",
    uselang: "en",
    type: "item",
    limit: "5",
    search: term,
    origin: "*",
  }).toString();
  const data = await getJson(url, fetcher);
  if (data === null) return null;
  return parseWikidataSearch(data, term);
}

/** Cache freshness: a row is reusable for `ttlMs` after it was fetched. Bad dates count as stale. */
export function isFresh(fetchedAt: string | null | undefined, now: number = Date.now(), ttlMs: number = ENTITY_TTL_MS): boolean {
  if (!fetchedAt) return false;
  const t = Date.parse(fetchedAt);
  if (!Number.isFinite(t)) return false;
  const age = now - t;
  return age >= 0 && age < ttlMs;
}

// "Crawled vs cited": compares the pages AI crawlers fetched (from an uploaded log) with
// the pages of the customer's own domain that AI answers cited (check_sources). Pages
// cited but not crawled in the period show up because the crawl happened outside the log
// window or the log is partial; pages crawled but never cited are the opportunity list.

export type CitedUrl = { url: string; domain: string | null };

/** A cited URL to a bare path when it belongs to one of the own domains, else null. */
export function ownPath(url: string, ownDomains: string[]): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  if (!ownDomains.some((d) => host === d || host.endsWith(`.${d}`))) return null;
  let p = u.pathname || "/";
  try {
    p = decodeURI(p);
  } catch {
    /* keep as is */
  }
  p = p.replace(/\/{2,}/g, "/");
  if (p.length > 1) p = p.replace(/\/+$/, "") || "/";
  return p.slice(0, 300);
}

export type CrawlVsCite = {
  /** Cited by an AI answer in the period but no AI crawler visit in the uploaded log. */
  citedNotCrawled: { path: string; citations: number }[];
  /** Crawled by AI bots but never cited. */
  crawledNotCited: { path: string; hits: number }[];
  /** Both crawled and cited. */
  both: { path: string; hits: number; citations: number }[];
};

export function crawlVsCite(
  crawled: { path: string; hits: number }[],
  cited: CitedUrl[],
  ownDomains: string[],
  limit = 15,
): CrawlVsCite | null {
  const domains = ownDomains.map((d) => d.toLowerCase().replace(/^www\./, "")).filter(Boolean);
  if (domains.length === 0 || crawled.length === 0) return null;

  const citations = new Map<string, number>();
  for (const c of cited) {
    const p = ownPath(c.url, domains);
    if (p) citations.set(p, (citations.get(p) ?? 0) + 1);
  }
  const crawlMap = new Map(crawled.filter((c) => c.path !== "(other)").map((c) => [c.path, c.hits]));

  const citedNotCrawled = Array.from(citations.entries())
    .filter(([p]) => !crawlMap.has(p))
    .map(([path, n]) => ({ path, citations: n }))
    .sort((a, b) => b.citations - a.citations)
    .slice(0, limit);
  const crawledNotCited = Array.from(crawlMap.entries())
    .filter(([p]) => !citations.has(p))
    .map(([path, hits]) => ({ path, hits }))
    .sort((a, b) => b.hits - a.hits)
    .slice(0, limit);
  const both = Array.from(crawlMap.entries())
    .filter(([p]) => citations.has(p))
    .map(([path, hits]) => ({ path, hits, citations: citations.get(path) ?? 0 }))
    .sort((a, b) => b.citations - a.citations)
    .slice(0, limit);
  return { citedNotCrawled, crawledNotCited, both };
}

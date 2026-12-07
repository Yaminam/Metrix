import { describe, expect, it } from "vitest";
import {
  ENTITY_TTL_MS,
  isFresh,
  lookupWikidata,
  lookupWikipedia,
  normalizeName,
  parseWikidataSearch,
  parseWikipediaSearch,
  searchTerm,
  wikipediaUrl,
} from "@/lib/entity/wiki";
import { faviconUrl, logoHost } from "@/lib/metrics/insight-filters";

describe("wikipedia parsing", () => {
  const brand = "Zoho";
  it("marks an article titled like the brand as an exact match", () => {
    const data = {
      query: {
        pages: [
          { title: "Zoho Corporation", index: 1, description: "Indian software company" },
          { title: "Zoho", index: 2, description: "Cloud software", pageprops: {} },
        ],
      },
    };
    const f = parseWikipediaSearch(data, brand);
    expect(f).toMatchObject({ exists: true, match: "exact", title: "Zoho", disambiguation: false });
    expect(f.url).toBe("https://en.wikipedia.org/wiki/Zoho");
  });

  it("marks the top search result as only a possible match when no title matches", () => {
    const f = parseWikipediaSearch({ query: { pages: [{ title: "Zoho Corporation", index: 1, description: "Software" }] } }, brand);
    expect(f).toMatchObject({ exists: true, match: "possible", title: "Zoho Corporation" });
  });

  it("flags disambiguation pages", () => {
    const f = parseWikipediaSearch({ query: { pages: [{ title: "Mercury", index: 1, pageprops: { disambiguation: "" } }] } }, "Mercury");
    expect(f.disambiguation).toBe(true);
  });

  it("returns none for empty or malformed responses", () => {
    for (const bad of [null, {}, { query: {} }, { query: { pages: [] } }, { query: { pages: [{ missing: true, title: "X" }] } }, "x", 5]) {
      expect(parseWikipediaSearch(bad, brand)).toMatchObject({ exists: false, match: "none", title: null, url: null });
    }
  });

  it("orders by search index, not array order, and trims long descriptions", () => {
    const f = parseWikipediaSearch(
      { query: { pages: [{ title: "B", index: 2 }, { title: "A", index: 1, description: "d".repeat(500) }] } },
      "Other",
    );
    expect(f.title).toBe("A");
    expect(f.description?.length).toBe(200);
  });

  it("encodes titles in the article url", () => {
    expect(wikipediaUrl("AT&T Inc")).toBe("https://en.wikipedia.org/wiki/AT%26T_Inc");
  });
});

describe("wikidata parsing", () => {
  it("prefers an exact label match", () => {
    const f = parseWikidataSearch(
      { search: [{ id: "Q1", label: "Zoho Corporation", description: "company" }, { id: "Q2", label: "Zoho", description: "brand" }] },
      "zoho",
    );
    expect(f).toMatchObject({ exists: true, match: "exact", id: "Q2", url: "https://www.wikidata.org/wiki/Q2" });
  });

  it("falls back to the first result as a possible match", () => {
    expect(parseWikidataSearch({ search: [{ id: "Q9", label: "Other" }] }, "zoho")).toMatchObject({ match: "possible", id: "Q9" });
  });

  it("rejects ids that are not Q-numbers and empty results", () => {
    expect(parseWikidataSearch({ search: [{ id: "../evil", label: "x" }] }, "x").exists).toBe(false);
    expect(parseWikidataSearch({ search: [] }, "x").exists).toBe(false);
    expect(parseWikidataSearch(null, "x").exists).toBe(false);
  });
});

describe("name handling", () => {
  it("normalises case, accents and punctuation", () => {
    expect(normalizeName("Zoho, Inc.")).toBe("zoho inc");
    expect(normalizeName("Café  Coffee-Day")).toBe("cafe coffee day");
  });
  it("cleans and caps the search term", () => {
    expect(searchTerm("  Foo\nBar\u0000  ")).toBe("Foo Bar");
    expect(searchTerm("x")).toBeNull();
    expect(searchTerm("a".repeat(300))?.length).toBe(100);
  });
});

describe("cache freshness", () => {
  const now = Date.parse("2026-09-27T00:00:00Z");
  it("is fresh inside the 7 day window and stale outside it", () => {
    expect(isFresh(new Date(now - ENTITY_TTL_MS + 1000).toISOString(), now)).toBe(true);
    expect(isFresh(new Date(now - ENTITY_TTL_MS - 1000).toISOString(), now)).toBe(false);
  });
  it("treats missing, invalid and future dates as stale", () => {
    expect(isFresh(null, now)).toBe(false);
    expect(isFresh("not a date", now)).toBe(false);
    expect(isFresh(new Date(now + 60_000).toISOString(), now)).toBe(false);
  });
});

describe("lookups use fixed hosts and fail safe", () => {
  it("returns null when the fetch fails or the response is not ok, and never throws", async () => {
    const boom: typeof fetch = async () => {
      throw new Error("network");
    };
    const notOk: typeof fetch = async () => new Response("{}", { status: 500 });
    expect(await lookupWikipedia("Zoho", boom)).toBeNull();
    expect(await lookupWikidata("Zoho", notOk)).toBeNull();
    expect(await lookupWikipedia("x", boom)).toBeNull();
  });

  it("calls only the wikipedia and wikidata hosts, refusing redirects, with an identifying user agent", async () => {
    const seen: { url: string; redirect?: string; ua?: string }[] = [];
    const spy: typeof fetch = async (input, init) => {
      seen.push({ url: String(input), redirect: init?.redirect, ua: (init?.headers as Record<string, string>)["user-agent"] });
      return new Response(JSON.stringify({ query: { pages: [] }, search: [] }), { status: 200 });
    };
    const wp = await lookupWikipedia("Zoho", spy);
    const wd = await lookupWikidata("Zoho", spy);
    expect(wp).toMatchObject({ exists: false });
    expect(wd).toMatchObject({ exists: false });
    expect(new URL(seen[0].url).hostname).toBe("en.wikipedia.org");
    expect(new URL(seen[1].url).hostname).toBe("www.wikidata.org");
    for (const s of seen) {
      expect(s.redirect).toBe("error");
      expect(s.ua).toContain("Haylow");
    }
  });

  it("does not let a brand name change the host", async () => {
    let called = "";
    const spy: typeof fetch = async (input) => {
      called = String(input);
      return new Response("{}", { status: 200 });
    };
    await lookupWikipedia("evil.com/../@attacker.example", spy);
    expect(new URL(called).hostname).toBe("en.wikipedia.org");
  });
});

describe("logo helpers", () => {
  it("reduces a url or host to a bare domain", () => {
    expect(logoHost("https://www.Example.com/path?q=1")).toBe("www.example.com");
    expect(logoHost("example.co.in:8080/x")).toBe("example.co.in");
    expect(logoHost("user:pw@example.com")).toBe("example.com");
  });
  it("rejects values that are not a domain", () => {
    for (const bad of ["", null, undefined, "localhost", "not a domain", "javascript:alert(1)", "<script>"]) {
      expect(logoHost(bad as string | null | undefined)).toBeNull();
    }
  });
  it("builds a favicon url from the normalised host", () => {
    expect(faviconUrl("https://Example.com/a", 128)).toBe("https://www.google.com/s2/favicons?domain=example.com&sz=128");
  });
});

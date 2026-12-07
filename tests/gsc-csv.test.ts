import { describe, expect, it } from "vitest";
import { cleanQueryText, CSV_MAX_BYTES, CSV_MAX_ROWS, parseQueriesCsv, readCsv } from "@/lib/gsc/csv";
import { contentWords, overlaps, promptDemand, queryToPrompt } from "@/lib/gsc/demand";

describe("Search Console CSV import", () => {
  const good = 'Top queries,Clicks,Impressions,CTR,Position\n"best crm, india",12,"1,200",1%,3.4\ncrm pricing,3,300,1%,5.1\n';

  it("parses a normal export, quoted commas and thousands separators", () => {
    const r = parseQueriesCsv(good);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.queries[0]).toMatchObject({ query: "best crm, india", clicks: 12, impressions: 1200, position: 3.4 });
      expect(r.queries).toHaveLength(2);
      expect(r.skipped).toBe(0);
    }
  });

  it("handles a BOM, CRLF and semicolon delimiters", () => {
    const r = parseQueriesCsv("﻿Top queries;Clicks;Impressions;CTR;Position\r\ncrm software;1;10;1%;2\r\n");
    expect(r.ok && r.queries[0].query).toBe("crm software");
  });

  it("drops formula-leading text instead of storing it", () => {
    const r = parseQueriesCsv('Queries,Clicks,Impressions\n=HYPERLINK("http://evil"),1,50\n+cmd|x,1,50\n@SUM(1),1,50\n-2+3,1,50\nsafe query here,1,50\n');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.queries.map((q) => q.query)).toEqual(["safe query here"]);
      expect(r.skipped).toBe(4);
    }
  });

  it("skips malformed rows and reports them", () => {
    const r = parseQueriesCsv("Queries,Clicks,Impressions\nok one,1,10\nbad,x,y\n,1,5\nneg,1,-3\n");
    expect(r.ok && r.skipped).toBe(3);
  });

  it("rejects oversize files, too many rows and the wrong file", () => {
    expect(parseQueriesCsv("a", CSV_MAX_BYTES + 1).ok).toBe(false);
    const big = "Queries,Clicks,Impressions\n" + Array.from({ length: CSV_MAX_ROWS + 5 }, (_, i) => `q ${i} word,1,5`).join("\n");
    expect(parseQueriesCsv(big).ok).toBe(false);
    expect(parseQueriesCsv("Page,Clicks\nhttp://a,1\n").ok).toBe(false);
    expect(parseQueriesCsv("").ok).toBe(false);
    expect(parseQueriesCsv("Queries,Clicks,Impressions\n").ok).toBe(false);
  });

  it("reads quoted newlines and doubled quotes", () => {
    expect(readCsv('a,b\n"x ""y""\nz",2\n')).toEqual([["a", "b"], ['x "y"\nz', "2"]]);
  });

  it("cleans control characters and bounds the query length", () => {
    expect(cleanQueryText("  a\u0000b \n c ")).toBe("a b c");
    expect(cleanQueryText("x".repeat(500))).toHaveLength(200);
  });
});

describe("Search Console demand", () => {
  const queries = [
    { query: "best crm software india", clicks: 5, impressions: 600, position: 4 },
    { query: "crm software pricing", clicks: 2, impressions: 300, position: 6 },
    { query: "weather today", clicks: 0, impressions: 9000, position: 9 },
  ];

  it("sums monthly impressions of similar queries only", () => {
    const d = promptDemand("What is the best CRM software for a small business in India?", queries, 28);
    expect(d?.matches).toBe(2);
    expect(d?.impressions).toBe(Math.round((900 * 30) / 28));
  });

  it("scales other periods to 30 days and returns null when nothing matches", () => {
    expect(promptDemand("crm software pricing plans", queries, 90)?.impressions).toBe(300);
    expect(promptDemand("how to bake bread at home", queries, 28)).toBeNull();
  });

  it("needs at least two shared content words", () => {
    expect(overlaps(contentWords("crm"), contentWords("crm software"))).toBe(false);
    expect(overlaps(contentWords("crm software"), contentWords("crm software pricing"))).toBe(true);
  });

  it("turns a query into a readable question", () => {
    expect(queryToPrompt("best crm for startups")).toBe("What are the best crm for startups?");
    expect(queryToPrompt("how to choose a crm")).toBe("How to choose a crm?");
    expect(queryToPrompt("crm pricing india")).toBe("What should I know about crm pricing india?");
  });
});

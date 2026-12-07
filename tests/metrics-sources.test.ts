import { describe, expect, it } from "vitest";
import { buildDomainRows, buildGapRows, buildTypeBreakdown, buildUrlRows, domainTypeLabel, urlPath } from "@/lib/metrics/sources";

describe("sources helpers", () => {
  it("builds domain rows with citation rate and relative bar", () => {
    const rows = buildDomainRows([
      { domain: "reddit.com", domain_type: "ugc", retrievals: "16", answers_citing: "12", total_answers: "34", is_own: false },
      { domain: "acme.com", domain_type: "you", retrievals: 8, answers_citing: 8, total_answers: 34, is_own: true },
    ]);
    expect(rows[0]).toMatchObject({ type: "ugc", retrievals: 16, citationRatePct: 35.3, barPct: 100, isOwn: false });
    expect(rows[1]).toMatchObject({ barPct: 50, isOwn: true });
  });
  it("defaults a missing type to other", () => {
    expect(buildDomainRows([{ domain: "x.com", domain_type: null, retrievals: 1, answers_citing: 1, total_answers: 0, is_own: false }])[0]).toMatchObject({ type: "other", citationRatePct: 0 });
  });
  it("orders the type breakdown and sums shares", () => {
    const t = buildTypeBreakdown([
      { domain_type: "you", retrievals: 5, domains: 1 },
      { domain_type: "ugc", retrievals: 15, domains: 3 },
      { domain_type: "corporate", retrievals: 10, domains: 2 },
      { domain_type: "weird", retrievals: 20, domains: 1 },
    ]);
    expect(t.map((x) => x.type)).toEqual(["corporate", "ugc", "you", "weird"]);
    expect(t.reduce((s, x) => s + x.sharePct, 0)).toBeCloseTo(100, 0);
    expect(t[3].label).toBe("Weird");
  });
  it("labels types", () => {
    expect(domainTypeLabel("ugc")).toBe("UGC");
    expect(domainTypeLabel(null)).toBe("Other");
  });
  it("builds url rows and readable paths", () => {
    const [u] = buildUrlRows([{ url: "https://g2.com/a?x=1", title: null, domain: "g2.com", url_type: null, retrievals: 3, answers_citing: 2 }], 10);
    expect(u).toMatchObject({ title: "g2.com", urlType: "other", citationRatePct: 20 });
    expect(urlPath("https://g2.com/a?x=1")).toBe("/a?x=1");
    expect(urlPath("not a url")).toBe("not a url");
  });
  it("builds gap rows", () => {
    expect(buildGapRows([{ domain: "a.com", domain_type: null, gap_answers: "4", competitors: null }])).toEqual([{ domain: "a.com", type: "other", gapAnswers: 4, competitors: [] }]);
  });
});

import { describe, expect, it } from "vitest";
import { indexAccess, redactForAccess } from "@/lib/brand-index/access";
import type { NicheView } from "@/lib/brand-index/model";

const byAi = { ChatGPT: 91, Gemini: 82, Claude: 73, Perplexity: 64, Grok: 55 };
const niche: NicheView = {
  id: "crm-software-in",
  sector: "Software",
  industry: "Sales & marketing software",
  name: "CRM software",
  market: "India",
  status: "published",
  questionVersion: 1,
  month: "October 2026",
  answers: 300,
  previousMonth: "September 2026",
  rows: [
    { brand: "Zoho CRM", score: 97.7, change: 1.3, byAi },
    { brand: "Freshsales", score: 72.3, change: -2.1, byAi },
    { brand: "OnGrid", score: 12.4, change: 0.6, byAi },
  ],
  history: [
    { month: "Sep", leader: 96.4, middle: 27.1, you: 11.8 },
    { month: "Oct", leader: 97.7, middle: 26.4, you: 12.4 },
  ],
  citedSites: [{ domain: "zoho.com", share: 13 }],
  questions: [],
  brandList: [],
  flagged: [],
  runs: [],
  requestedBy: [],
};

// Every value a lower plan must not receive.
const SECRETS = ["Zoho CRM", "Freshsales", "zoho.com", "97.7", "72.3", "12.4", "96.4", "27.1", "11.8", "26.4", "\"Gemini\":82"];
const leaks = (value: unknown) => SECRETS.filter((s) => JSON.stringify(value).includes(s));

describe("redactForAccess", () => {
  it("gives Pro everything", () => {
    expect(redactForAccess(niche, "OnGrid", "full")).toEqual({ niche, rankedAs: "OnGrid" });
  });

  it("gives Trial only the number of brands, and not its own row", () => {
    const out = redactForAccess(niche, "OnGrid", "locked");
    expect(leaks(out)).toEqual([]);
    expect(out.rankedAs).toBeNull();
    expect(out.niche.rows).toHaveLength(3);
    expect(out.niche.history).toEqual([]);
  });

  it("gives Starter the ranking but none of the Pro panels", () => {
    const out = redactForAccess(niche, "OnGrid", "basic");
    expect(out.niche.rows.map((r) => [r.brand, r.score, r.change])).toEqual([
      ["Zoho CRM", 97.7, 1.3],
      ["Freshsales", 72.3, -2.1],
      ["OnGrid", 12.4, 0.6],
    ]);
    expect(out.rankedAs).toBe("OnGrid");
    expect(leaks({ byAi: out.niche.rows.map((r) => r.byAi), sites: out.niche.citedSites, history: out.niche.history })).toEqual([]);
  });

  it("maps plans to access", () => {
    expect([indexAccess("trial"), indexAccess(null), indexAccess("starter"), indexAccess("pro"), indexAccess("advanced")]).toEqual(["locked", "locked", "basic", "full", "full"]);
  });
});

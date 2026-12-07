import { describe, expect, it } from "vitest";
import { matchProjectBrand } from "@/lib/brand-index/link";

const brands = [
  { id: "zoho", name: "Zoho CRM", aliases: ["Zoho"], domain: "zoho.com" },
  { id: "bigin", name: "Bigin", aliases: ["Bigin by Zoho"], domain: "zoho.com" },
  { id: "kylas", name: "Kylas", aliases: ["Kylas CRM"], domain: "kylas.io" },
  { id: "lsq", name: "LeadSquared", aliases: [], domain: null },
];

describe("matchProjectBrand", () => {
  it("matches by website domain, including subdomains", () => {
    expect(matchProjectBrand({ brand_name: "Something else", domain: "https://www.app.kylas.io/login" }, brands)).toBe("kylas");
  });

  it("does not guess when two listed brands share the domain, and falls back to the name", () => {
    expect(matchProjectBrand({ brand_name: "Bigin by Zoho", domain: "zoho.com" }, brands)).toBe("bigin");
    expect(matchProjectBrand({ brand_name: "Acme", domain: "zoho.com" }, brands)).toBeNull();
  });

  it("matches the brand name against listed names and other names, ignoring case and legal suffixes", () => {
    expect(matchProjectBrand({ brand_name: "leadsquared pvt ltd", domain: null }, brands)).toBe("lsq");
    expect(matchProjectBrand({ brand_name: "KYLAS CRM", domain: "example.com" }, brands)).toBe("kylas");
  });

  it("returns null for a brand that isn't on the list", () => {
    expect(matchProjectBrand({ brand_name: "OnGrid", domain: "ongrid.work" }, brands)).toBeNull();
  });
});

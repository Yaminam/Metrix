import { describe, expect, it, vi } from "vitest";
import { buildSourceRows, classifyUnknownDomains, classifyUrl, ruleDomainType } from "@/server/analysis/sources";

const own = { names: ["Acme"], domain: "acme.com" };

describe("ruleDomainType", () => {
  it.each([
    ["reddit.com", "ugc"],
    ["old.reddit.com", "ugc"],
    ["quora.com", "ugc"],
    ["youtube.com", "ugc"],
    ["x.com", "ugc"],
    ["en.wikipedia.org", "reference"],
    ["clutch.co", "review"],
    ["g2.com", "review"],
    ["trustpilot.com", "review"],
    ["nih.gov", "institutional"],
    ["mit.edu", "institutional"],
    ["forbes.com", "editorial"],
    ["blog.acme.com", "you"],
    ["acme.com", "you"],
  ])("%s -> %s", (d, t) => expect(ruleDomainType(d, own)).toBe(t));
  it("returns null for unknown", () => expect(ruleDomainType("randomcompany.io", own)).toBeNull());
});

describe("classifyUrl", () => {
  it.each([
    ["https://x.com/", "homepage"],
    ["https://x.com/blog/best-seo-agencies-2025", "listicle"],
    ["https://x.com/a-vs-b", "comparison"],
    ["https://x.com/how-to-rank-in-chatgpt", "how_to_guide"],
    ["https://x.com/company/acme", "profile"],
    ["https://x.com/category/seo", "category_page"],
    ["https://x.com/pricing", "product_page"],
    ["https://x.com/blog/why-our-team-changed-the-plan", "article"],
    ["https://x.com/about", "other"],
  ])("%s -> %s", (u, t) => expect(classifyUrl(u)).toBe(t));
});

describe("buildSourceRows", () => {
  it("normalises domains, dedupes and keeps order", () => {
    const rows = buildSourceRows([{ url: "https://www.Reddit.com/r/seo/x", title: " T " }, { url: "https://www.Reddit.com/r/seo/x" }, { url: "https://nope.example.io/a" }], own);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ domain: "reddit.com", domainType: "ugc", position: 1, title: "T" });
    expect(rows[1].domainType).toBeNull();
  });
});

describe("classifyUnknownDomains", () => {
  const rows = buildSourceRows([{ url: "https://reddit.com/a" }, { url: "https://mystery.io/a" }], own);
  function fakeSb(cached: Record<string, string>) {
    const upsert = vi.fn().mockResolvedValue({ error: null });
    const sb = {
      from: () => ({
        select: () => ({ in: async () => ({ data: Object.entries(cached).map(([domain, type]) => ({ domain, type })) }) }),
        upsert,
      }),
    };
    return { sb: sb as never, upsert };
  }
  it("uses the cache and skips the model", async () => {
    const caller = vi.fn();
    const { sb } = fakeSb({ "mystery.io": "editorial" });
    const r = await classifyUnknownDomains(rows, { supabase: sb, caller });
    expect(caller).not.toHaveBeenCalled();
    expect(r.rows[1].domainType).toBe("editorial");
  });
  it("calls the model once for unknown domains and writes the cache", async () => {
    const caller = vi.fn().mockResolvedValue({ data: { domains: [{ domain: "mystery.io", type: "corporate" }] }, costUsd: 0.0002 });
    const { sb, upsert } = fakeSb({});
    const r = await classifyUnknownDomains(rows, { supabase: sb, caller });
    expect(caller).toHaveBeenCalledTimes(1);
    expect(upsert).toHaveBeenCalled();
    expect(r.costUsd).toBeCloseTo(0.0002);
  });
  it("never throws and defaults to corporate when the model fails", async () => {
    const caller = vi.fn().mockRejectedValue(new Error("boom"));
    const r = await classifyUnknownDomains(rows, { supabase: null, caller });
    expect(r.rows[1].domainType).toBe("corporate");
    expect(r.costUsd).toBe(0);
  });
});

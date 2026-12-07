import { describe, expect, it } from "vitest";
import { cleanDisplayName, compactName, detectOwnInText, normaliseBrands, normaliseDomain } from "@/lib/analysis/brands";

const own = { names: ["Techmagnate", "Tech Magnate Digital"], domain: "techmagnate.com" };

describe("normalisers", () => {
  it("normalises domains", () => {
    expect(normaliseDomain("https://www.Example.com/path?x=1")).toBe("example.com");
    expect(normaliseDomain("www.foo.co.uk")).toBe("foo.co.uk");
    expect(normaliseDomain("not a domain")).toBeNull();
  });
  it("strips legal suffixes and punctuation", () => {
    expect(cleanDisplayName("TechMagnate Ltd.")).toBe("TechMagnate");
    expect(compactName("Tech-Magnate, Inc")).toBe("techmagnate");
    expect(compactName("Acme & Sons LLC")).toBe("acmeandsons");
  });
});

describe("own brand detection", () => {
  it("detects by alias, case and punctuation insensitive", () => {
    const d = detectOwnInText("We like TECH MAGNATE DIGITAL's work.", [], own);
    expect(d.inText).toBe(true);
  });
  it("detects by domain in the text", () => {
    expect(detectOwnInText("See techmagnate.com/seo for details", [], { names: ["Zed"], domain: "techmagnate.com" }).inText).toBe(true);
  });
  it("detects domain in citation urls", () => {
    const d = detectOwnInText("Nothing here", ["https://www.techmagnate.com/blog/x"], own);
    expect(d.inText).toBe(false);
    expect(d.inCitations).toBe(true);
  });
});

describe("normaliseBrands", () => {
  const text = "Top picks: Techmagnate Ltd is strong. WebFX and Web FX Inc are big. ChatGPT says Clutch lists them. Ignite Visibility helps too.";
  const raw = [
    { name: "TechMagnate Ltd", mentions: 1 },
    { name: "WebFX", website: "https://www.webfx.com", mentions: 1 },
    { name: "Web FX Inc", mentions: 1 },
    { name: "ChatGPT" },
    { name: "Clutch" },
    { name: "Agency" },
    { name: "Ignite Visibility", mentions: 1, sentiment: "positive" as const },
  ];
  it("merges variants, drops AI products, directories and generic words, flags own", () => {
    const out = normaliseBrands({ raw, text, citationDomains: [], own });
    expect(out.map((b) => b.name)).toEqual(["Techmagnate", "WebFX", "Ignite Visibility"]);
    expect(out[0].isOwn).toBe(true);
    expect(out[0].domain).toBe("techmagnate.com");
    expect(out.filter((b) => b.isOwn)).toHaveLength(1);
    expect(out.map((b) => b.position)).toEqual([1, 2, 3]);
  });
  it("merges by domain when names differ", () => {
    const out = normaliseBrands({
      raw: [{ name: "Foo Digital", website: "foo.com" }, { name: "Foo", website: "https://foo.com/about" }],
      text: "Foo Digital and Foo",
      citationDomains: [],
      own: { names: ["Zed"], domain: null },
    });
    expect(out).toHaveLength(1);
    expect(out[0].mentions).toBeGreaterThanOrEqual(2);
  });
  it("takes a domain from a matching citation", () => {
    const out = normaliseBrands({ raw: [{ name: "Ignite Visibility" }], text: "Ignite Visibility", citationDomains: ["ignitevisibility.com"], own });
    expect(out[0].domain).toBe("ignitevisibility.com");
  });
  it("adds own brand found literally in text when the model missed it", () => {
    const out = normaliseBrands({ raw: [{ name: "WebFX" }], text: "WebFX and Techmagnate", citationDomains: [], own });
    expect(out.find((b) => b.isOwn)?.name).toBe("Techmagnate");
  });
  it("model brand matching own domain becomes own, no duplicate", () => {
    const out = normaliseBrands({ raw: [{ name: "TM Digital", website: "techmagnate.com" }], text: "TM Digital", citationDomains: [], own });
    expect(out).toHaveLength(1);
    expect(out[0].isOwn).toBe(true);
  });
  it("caps at 25 and keeps own", () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ name: `Brandname${String.fromCharCode(97 + (i % 26))}${i}` }));
    const t = many.map((m) => m.name).join(" ") + " Techmagnate";
    const out = normaliseBrands({ raw: [...many, { name: "Techmagnate" }], text: t, citationDomains: [], own });
    expect(out).toHaveLength(25);
    expect(out.some((b) => b.isOwn)).toBe(true);
  });
});

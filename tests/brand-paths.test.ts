import { describe, expect, it } from "vitest";
import { matchPathPrefix, normalizePathList, normalizePathPrefix, parseBrandUrl, pathUnderPrefix, urlHostAndPath } from "@/lib/brand-url";
import { detectOwnInText, isOwnDomain, isOwnUrl, ownPathOf } from "@/lib/analysis/brands";
import { buildSourceRows, ruleDomainType } from "@/server/analysis/sources";
import { ownCitationKeys } from "@/lib/metrics/own-keys";
import { brandInputKey, needsReanalysis } from "@/lib/onboarding/flow";

const caprese = { names: ["Caprese"], domain: "vipbags.com", paths: ["/caprese"] };
const whole = { names: ["Acme"], domain: "acme.com" };

describe("parseBrandUrl", () => {
  it("keeps the brand page of a sub-brand URL", () => {
    expect(parseBrandUrl("https://www.VIPBags.com/Caprese/?a=1#x")).toEqual({ host: "vipbags.com", path: "/caprese" });
    expect(parseBrandUrl("vipbags.com/caprese")).toEqual({ host: "vipbags.com", path: "/caprese" });
  });
  it("gives an empty path for a bare host or the root", () => {
    expect(parseBrandUrl("acme.com")).toEqual({ host: "acme.com", path: "" });
    expect(parseBrandUrl("https://acme.com/")).toEqual({ host: "acme.com", path: "" });
    expect(parseBrandUrl("acme.com?utm=1")).toEqual({ host: "acme.com", path: "" });
  });
  it("rejects what is not a domain", () => {
    expect(parseBrandUrl("")).toBeNull();
    expect(parseBrandUrl("not a domain")).toBeNull();
    expect(parseBrandUrl("localhost/x")).toBeNull();
  });
});

describe("path prefixes", () => {
  it("normalises one prefix", () => {
    expect(normalizePathPrefix("Caprese/")).toBe("/caprese");
    expect(normalizePathPrefix("https://vipbags.com/Caprese/bags?x=1")).toBe("/caprese/bags");
    expect(normalizePathPrefix("/")).toBe("");
    expect(normalizePathPrefix("/a b")).toBe("");
  });
  it("dedupes, drops root and drops prefixes a shorter one covers", () => {
    expect(normalizePathList(["/caprese", "caprese/", "/", "/caprese/bags", "/stores/caprese"])).toEqual(["/caprese", "/stores/caprese"]);
    expect(normalizePathList("/a, /b\n/c")).toEqual(["/a", "/b", "/c"]);
  });
  it("caps the list", () => {
    expect(normalizePathList(Array.from({ length: 30 }, (_, i) => `/p${i}`))).toHaveLength(10);
  });
  it("matches on a path boundary only", () => {
    expect(pathUnderPrefix("/caprese", "/caprese")).toBe(true);
    expect(pathUnderPrefix("/caprese/bags", "/caprese")).toBe(true);
    expect(pathUnderPrefix("/capresexyz", "/caprese")).toBe(false);
    expect(matchPathPrefix("/b/x", ["/a", "/b"])).toBe("/b");
    expect(matchPathPrefix("/c", ["/a", "/b"])).toBeNull();
  });
  it("reads host and path from a citation URL", () => {
    expect(urlHostAndPath("https://www.vipbags.com/Caprese/Bags/?x=1")).toEqual({ host: "vipbags.com", path: "/caprese/bags" });
    expect(urlHostAndPath("vipbags.com")).toEqual({ host: "vipbags.com", path: "" });
  });
});

describe("ownership for a path-scoped brand", () => {
  it("owns its pages, not the rest of the parent site", () => {
    expect(isOwnUrl("https://www.vipbags.com/caprese", caprese)).toBe(true);
    expect(isOwnUrl("https://vipbags.com/caprese/handbags/x", caprese)).toBe(true);
    expect(isOwnUrl("https://vipbags.com/skybags", caprese)).toBe(false);
    expect(isOwnUrl("https://vipbags.com/", caprese)).toBe(false);
    expect(isOwnUrl("https://vipbags.com/capresexyz", caprese)).toBe(false);
  });
  it("does not own the bare host", () => {
    expect(isOwnDomain("vipbags.com", caprese)).toBe(false);
    expect(ownPathOf("https://vipbags.com/caprese/a", caprese)).toBe("/caprese");
    expect(ownPathOf("https://vipbags.com/other", caprese)).toBeNull();
  });
  it("still owns an alias domain whole, for example the old site", () => {
    const withOld = { ...caprese, aliasesDomains: ["capresebags.com"] };
    expect(isOwnUrl("https://capresebags.com/anything", withOld)).toBe(true);
    expect(isOwnDomain("shop.capresebags.com", withOld)).toBe(true);
  });
  it("a whole-site brand is unchanged", () => {
    expect(isOwnUrl("https://blog.acme.com/x", whole)).toBe(true);
    expect(isOwnDomain("acme.com", whole)).toBe(true);
    expect(isOwnUrl("https://other.com/acme", whole)).toBe(false);
  });
  it("detects the page, not the parent host, in answer text", () => {
    expect(detectOwnInText("Visit vipbags.com/caprese/bags today", [], { names: ["Zed"], domain: "vipbags.com", paths: ["/caprese"] }).inText).toBe(true);
    expect(detectOwnInText("Visit vipbags.com for Skybags", [], { names: ["Zed"], domain: "vipbags.com", paths: ["/caprese"] }).inText).toBe(false);
    expect(detectOwnInText("Nothing", ["https://vipbags.com/skybags"], caprese).inCitations).toBe(false);
    expect(detectOwnInText("Nothing", ["https://vipbags.com/caprese/x"], caprese).inCitations).toBe(true);
  });
});

describe("source rows", () => {
  it("marks only the brand's pages as you", () => {
    const rows = buildSourceRows(
      [{ url: "https://vipbags.com/caprese/bags" }, { url: "https://vipbags.com/skybags" }, { url: "https://forbes.com/a" }],
      caprese,
    );
    expect(rows.map((r) => r.domainType)).toEqual(["you", null, "editorial"]);
  });
  it("falls back to the host when no url is given", () => {
    expect(ruleDomainType("acme.com", whole)).toBe("you");
    expect(ruleDomainType("vipbags.com", caprese)).toBeNull();
  });
});

describe("citation keys for metrics", () => {
  it("whole-site brand: host and aliases", () => {
    expect([...ownCitationKeys("acme.com", ["acme.co.uk"], [])].sort()).toEqual(["acme.co.uk", "acme.com"]);
  });
  it("scoped brand: its pages and aliases, never the bare host", () => {
    const keys = ownCitationKeys("https://www.vipbags.com", ["capresebags.com"], ["/caprese", "/stores/caprese"]);
    expect([...keys].sort()).toEqual(["capresebags.com", "vipbags.com/caprese", "vipbags.com/stores/caprese"]);
    expect(keys.has("vipbags.com")).toBe(false);
  });
});

describe("onboarding re-analysis", () => {
  it("reads a sub-brand URL as host plus path", () => {
    expect(brandInputKey("https://www.vipbags.com/Caprese/")).toBe("vipbags.com/caprese");
    expect(brandInputKey("Acme.com")).toBe("acme.com");
  });
  it("re-reads when only the path changes, not when the same page is retyped", () => {
    expect(needsReanalysis("vipbags.com/caprese", "vipbags.com/caprese", true)).toBe(false);
    expect(needsReanalysis("https://vipbags.com/caprese/", "vipbags.com/caprese", true)).toBe(false);
    expect(needsReanalysis("vipbags.com/skybags", "vipbags.com/caprese", true)).toBe(true);
    expect(needsReanalysis("vipbags.com", "vipbags.com/caprese", true)).toBe(true);
  });
});

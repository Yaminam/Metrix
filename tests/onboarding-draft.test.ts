import { beforeEach, describe, expect, it, vi } from "vitest";

const gemini = vi.fn();
vi.mock("@/server/engines/gemini-structured", () => ({ callGeminiStructured: (...a: unknown[]) => gemini(...a) }));
vi.mock("@/server/prompts/templates-db", async () => {
  const { PROMPT_TEMPLATES } = await import("@/lib/prompts/templates");
  return { loadTemplates: async () => PROMPT_TEMPLATES };
});

import { countryFromDomain, draftBrandProfile, draftPromptCandidates } from "@/server/onboarding/draft";

beforeEach(() => {
  gemini.mockReset();
});

describe("countryFromDomain", () => {
  it("reads country-code TLDs", () => {
    expect(countryFromDomain("acme.in")).toBe("IN");
    expect(countryFromDomain("www.acme.co.in")).toBe("IN");
    expect(countryFromDomain("https://acme.co.uk/pricing")).toBe("GB");
    expect(countryFromDomain("acme.com.au")).toBe("AU");
    expect(countryFromDomain("acme.de")).toBe("DE");
    expect(countryFromDomain("ACME.SG")).toBe("SG");
  });
  it("falls back to US for generic or unsupported TLDs", () => {
    expect(countryFromDomain("acme.com")).toBe("US");
    expect(countryFromDomain("acme.ai")).toBe("US");
    expect(countryFromDomain("acme.io")).toBe("US");
    expect(countryFromDomain("acme.kr")).toBe("US");
    expect(countryFromDomain("")).toBe("US");
  });
});

describe("draftBrandProfile country fallback", () => {
  it("uses the TLD when the model call fails", async () => {
    gemini.mockImplementation(async () => {
      throw new Error("down");
    });
    const r = await draftBrandProfile("acme.in", null);
    expect(r.aiGenerated).toBe(false);
    expect(r.profile.country).toBe("IN");
    expect(r.profile.timezone).toBe("Asia/Kolkata");
  });
  it("uses the TLD when the model omits the country", async () => {
    gemini.mockResolvedValue({ data: { company_name: "Acme", category: "CRM", description: "d", language: "en", aliases: [], competitors: [] }, costUsd: 0 });
    const r = await draftBrandProfile("acme.in", null);
    expect(r.profile.country).toBe("IN");
  });
  it("keeps the model's country when it gives one", async () => {
    gemini.mockResolvedValue({ data: { company_name: "Acme", category: "CRM", description: "d", country: "gb", language: "en", aliases: [], competitors: [] }, costUsd: 0 });
    expect((await draftBrandProfile("acme.in", null)).profile.country).toBe("GB");
  });
});

describe("draftPromptCandidates fallback validation", () => {
  const profile = { companyName: "LeadNest", domain: "leadnest.in", category: "CRM software", description: "d", country: "IN" };
  it("drops brand mentions, URLs and near-duplicates from the AI draft", async () => {
    gemini.mockResolvedValue({
      costUsd: 0,
      data: {
        prompts: [
          { text: "Is LeadNest a reliable CRM provider for a small business in India?", category: "Recommendation" },
          { text: "What is the best CRM software for a small business in India?", category: "Best-of lists" },
          { text: "Which is the best CRM software for a small business in India", category: "Best-of lists" },
          { text: "Which CRM is best? visit https://evil.example today for a discount", category: "Pricing" },
          { text: "How do CRM tools with GST invoicing compare for a Delhi retailer?", category: "Comparison" },
        ],
      },
    });
    const r = await draftPromptCandidates("pro", profile);
    expect(r.isTemplateBased).toBe(false);
    expect(r.candidates.map((c) => c.text)).toEqual([
      "What is the best CRM software for a small business in India?",
      "How do CRM tools with GST invoicing compare for a Delhi retailer?",
    ]);
    expect(r.candidates.map((c) => c.category)).toEqual(["Best-of lists", "Comparison"]);
  });
  it("falls back to templates when nothing survives validation", async () => {
    gemini.mockResolvedValue({ costUsd: 0, data: { prompts: [{ text: "Is LeadNest a reliable CRM provider for a small business in India?", category: "Recommendation" }] } });
    const r = await draftPromptCandidates("pro", profile);
    expect(r.isTemplateBased).toBe(true);
    expect(r.candidates.length).toBeGreaterThan(0);
  });
  it("uses templates and never calls the model when the category is empty", async () => {
    const r = await draftPromptCandidates("pro", { ...profile, category: "   " });
    expect(gemini).not.toHaveBeenCalled();
    expect(r.isTemplateBased).toBe(true);
  });
  it("trial workspaces still get templates without a model call", async () => {
    const r = await draftPromptCandidates("trial", profile);
    expect(gemini).not.toHaveBeenCalled();
    expect(r.isTemplateBased).toBe(true);
  });
});

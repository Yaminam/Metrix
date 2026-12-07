import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { methodologyNotes } from "@/server/brand-index/methodology";

const niche = { name: "CRM software", market: "India" };

describe("methodologyNotes", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("says which assistants search the web when search mode is off", () => {
    vi.stubEnv("WEB_SEARCH_MODE", "");
    const notes = methodologyNotes(niche, 300).join("\n");
    expect(notes).toContain("ChatGPT (gpt-4o-mini)");
    expect(notes).toContain("300 answers this month");
    expect(notes).toContain("Perplexity searches the web while it answers.");
    expect(notes).toContain("ChatGPT, Gemini, Claude, Grok answer from what they learned in training");
    expect(notes).toContain("under 1 point shows as steady");
  });

  it("says every assistant searches when search mode is on", () => {
    vi.stubEnv("WEB_SEARCH_MODE", "on");
    const notes = methodologyNotes(niche, 150).join("\n");
    expect(notes).toContain("Every assistant searches the web");
    expect(notes).toContain("Grok (grok-4.3)");
  });
});

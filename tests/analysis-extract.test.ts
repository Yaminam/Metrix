import { describe, expect, it, vi } from "vitest";
import { analyseAnswer } from "@/server/analysis";
import { callWithFallback, parseJsonLoose, primaryProvider, tokenCost } from "@/server/analysis/llm";
import { extractAnswerSignals, parseRawSignals } from "@/server/engines/extract";

const good = {
  mentioned: true,
  position: 2,
  sentiment: "positive",
  competitor_mentions: [{ name: "WebFX", mentioned: true, sentiment: "neutral" }],
  brands: [{ name: "WebFX", website: null, mentions: 1, snippet: "big", sentiment: "neutral" }],
};

describe("parseRawSignals / parseJsonLoose", () => {
  it("accepts objects, JSON strings, fenced JSON and trailing prose", () => {
    expect(parseRawSignals(good).brands).toHaveLength(1);
    expect(parseRawSignals(JSON.stringify(good)).mentioned).toBe(true);
    expect(parseRawSignals("Here you go:\n```json\n" + JSON.stringify(good) + "\n```").position).toBe(2);
    expect(parseRawSignals(JSON.stringify(good).slice(0, -1) + ",}\nthanks").mentioned).toBe(true);
  });
  it("coerces sloppy values and drops junk", () => {
    const r = parseRawSignals({ mentioned: "true", position: "3", sentiment: "POSITIVE", competitor_mentions: [{ name: 1 }, { name: "A", mentioned: "false" }], brands: [null, { name: " " }, { name: "X", mentions: "4", sentiment: "meh" }] });
    expect(r).toMatchObject({ mentioned: true, position: 3, sentiment: "positive" });
    expect(r.competitor_mentions).toEqual([{ name: "A", mentioned: false, sentiment: null }]);
    expect(r.brands).toEqual([{ name: "X", website: null, mentions: 4, snippet: null, sentiment: null }]);
  });
  it("tolerates missing arrays and rejects non-JSON", () => {
    expect(parseRawSignals({ mentioned: false }).brands).toEqual([]);
    expect(() => parseRawSignals("nothing useful")).toThrow();
    expect(parseJsonLoose(42)).toBeNull();
  });
});

describe("provider choice and fallback", () => {
  it("defaults to claude, honours gemini", () => {
    expect(primaryProvider(undefined)).toBe("claude");
    expect(primaryProvider("Gemini")).toBe("gemini");
    expect(primaryProvider("junk")).toBe("claude");
  });
  const req = { toolName: "t", toolDescription: "", system: "", user: "", claudeSchema: {}, geminiSchema: {} };
  it("falls back to the other provider on error", async () => {
    const caller = vi.fn().mockRejectedValueOnce(new Error("429 quota")).mockResolvedValueOnce({ data: { ok: 1 }, costUsd: 0.01 });
    const r = await callWithFallback(req, { caller, primary: "gemini" });
    expect(caller.mock.calls.map((c) => c[0])).toEqual(["gemini", "claude"]);
    expect(r).toMatchObject({ provider: "claude", fellBack: true });
  });
  it("throws when both fail", async () => {
    const caller = vi.fn().mockRejectedValue(new Error("503"));
    await expect(callWithFallback(req, { caller })).rejects.toThrow("503");
  });
  it("computes list-price cost from tokens", () => {
    expect(tokenCost(1_000_000, 1_000_000, "claude")).toBeCloseTo(6);
    expect(tokenCost(1_000_000, 1_000_000, "gemini")).toBeCloseTo(0.5);
  });
});

describe("analyseAnswer", () => {
  const input = {
    engineId: "chatgpt" as const,
    rawText: "Top agencies: WebFX, then Tech Magnate. Visit techmagnate.com. See Reddit.",
    citations: [{ url: "https://www.techmagnate.com/x" }, { url: "https://reddit.com/r/a" }, { url: "https://mystery.io/p" }],
    own: { names: ["Techmagnate"], domain: "techmagnate.com" },
    trackedCompetitors: ["WebFX"],
    related: [],
  };
  it("makes ONE extraction call plus one batched classification, and sums cost", async () => {
    const caller = vi.fn(async (_p: string, req: { toolName: string }) =>
      req.toolName === "record_check_signals"
        ? { data: { ...good, mentioned: false, position: null, brands: [{ name: "WebFX", website: null, mentions: 1, snippet: null, sentiment: "positive" }, { name: "Tech Magnate", website: "techmagnate.com", mentions: 1, snippet: "x", sentiment: "positive" }] }, costUsd: 0.003 }
        : { data: { domains: [{ domain: "mystery.io", type: "editorial" }] }, costUsd: 0.0005 },
    );
    const out = await analyseAnswer(input, { caller: caller as never, supabase: null });
    expect(caller).toHaveBeenCalledTimes(2);
    expect(out.costUsd).toBeCloseTo(0.0035);
    // Deterministic own detection (domain in text) overrides a model "not mentioned".
    expect(out.mentioned).toBe(true);
    expect(out.position).toBe(2);
    expect(out.brands.map((b) => [b.name, b.isOwn])).toEqual([["WebFX", false], ["Techmagnate", true]]);
    expect(out.sources.map((s) => s.domainType)).toEqual(["you", "ugc", "editorial"]);
  });
  it("keeps the existing signal semantics when the model is right", async () => {
    const caller = vi.fn(async () => ({ data: { ...good, brands: [] }, costUsd: 0.001 }));
    const out = await analyseAnswer({ ...input, citations: [] }, { caller: caller as never, supabase: null });
    expect(caller).toHaveBeenCalledTimes(1);
    expect(out.sentiment).toBe("positive");
    expect(out.competitorMentions).toEqual({ WebFX: { mentioned: true, sentiment: "neutral" } });
    expect(out.visibilityScore).toBeGreaterThan(0);
  });
  it("extractAnswerSignals reports the provider used", async () => {
    const caller = vi.fn().mockRejectedValueOnce(new Error("500")).mockResolvedValueOnce({ data: good, costUsd: 0 });
    const r = await extractAnswerSignals({ rawText: "WebFX", brandNames: ["X"], competitorNames: ["WebFX"], caller });
    expect(r.provider).toBe("gemini");
  });
});

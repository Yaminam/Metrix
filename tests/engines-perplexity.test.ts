import { describe, it, expect } from "vitest";
import { parsePerplexityResponse } from "@/server/engines/perplexity";
import { ENGINE_MODELS } from "@/lib/engines/model-tiers";

const info = ENGINE_MODELS.perplexity.cheap;

const fixture = {
  output: [
    {
      type: "search_results",
      queries: ["q one", "q two", "q one"],
      results: [
        { id: 1, url: "https://www.one.com/a", title: "T1" },
        { id: 2, url: "https://two.com/b", title: "T2" },
      ],
    },
    { type: "message", role: "assistant", content: [{ type: "output_text", text: "Answer", annotations: [] }] },
  ],
  usage: {
    input_tokens: 3956,
    output_tokens: 225,
    cost: { total_cost: 0.00405, tool_calls_cost: 0.0025 },
    tool_calls_details: { search_web: { invocation: 1, cost_usd: 0.0025 } },
  },
};

describe("parsePerplexityResponse (Agent API)", () => {
  it("parses search answer", () => {
    const r = parsePerplexityResponse(fixture, info, true);
    expect(r.rawText).toBe("Answer");
    expect(r.citations[0]).toEqual({ url: "https://www.one.com/a", title: "T1", domain: "one.com" });
    expect(r.searchQueries).toEqual(["q one", "q two"]);
    expect(r.webSearchUsed).toBe(true);
    expect(r.tokensIn).toBe(3956);
    expect(r.tokensOut).toBe(225);
    expect(r.searchCostUsd).toBeCloseTo(0.0025);
    expect(r.costUsd).toBeCloseTo(0.00405);
    expect(r.model).toBe("perplexity/sonar");
  });
  it("estimates cost when the API reports none", () => {
    const r = parsePerplexityResponse(
      { output: fixture.output, usage: { input_tokens: 1_000_000, output_tokens: 1_000_000, tool_calls_details: { search_web: { invocation: 2 } } } },
      info,
      true,
    );
    expect(r.searchCostUsd).toBeCloseTo(0.005);
    expect(r.costUsd).toBeCloseTo(0.25 + 2.5 + 0.005);
  });
  it("falls back to annotations for citations", () => {
    const r = parsePerplexityResponse(
      { output: [{ type: "message", content: [{ type: "output_text", text: "a", annotations: [{ type: "url_citation", url: "https://x.com/p" }] }] }] },
      info,
      false,
    );
    expect(r.citations).toEqual([{ url: "https://x.com/p", domain: "x.com" }]);
    expect(r.webSearchUsed).toBe(false);
    expect(r.searchCostUsd).toBe(0);
  });
  it("survives junk", () => {
    const r = parsePerplexityResponse(null, info);
    expect(r).toMatchObject({ rawText: "", citations: [], costUsd: 0, webSearchUsed: false });
  });
});

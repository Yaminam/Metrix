import { describe, it, expect, afterEach, vi } from "vitest";
import { parseOpenAIResponse } from "@/server/engines/openai";
import { parseClaudeResponse } from "@/server/engines/claude";
import { parseGeminiResponse } from "@/server/engines/gemini";
import { parseGrokResponse } from "@/server/engines/grok";
import { normalizeCitations, searchEnabled } from "@/server/engines/search-mode";
import { tierForPlan, ENGINE_MODELS, searchModelForTier } from "@/lib/engines/model-tiers";

const info = { model: "m", inputPerM: 1, outputPerM: 2 };

describe("search mode + tiers", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("defaults off, only 'on' enables", () => {
    expect(searchEnabled()).toBe(false);
    vi.stubEnv("WEB_SEARCH_MODE", "true");
    expect(searchEnabled()).toBe(false);
    vi.stubEnv("WEB_SEARCH_MODE", "on");
    expect(searchEnabled()).toBe(true);
  });
  it("the plan picks the model tier", () => {
    for (const p of ["trial", "starter", "x"]) expect(tierForPlan(p)).toBe("cheap");
    expect(tierForPlan("pro")).toBe("upgraded");
    expect(tierForPlan("advanced")).toBe("latest");
    expect(tierForPlan("agency")).toBe("latest");
  });
  it("Advanced runs the latest models", () => {
    expect(ENGINE_MODELS.chatgpt.latest.model).toBe("gpt-6.1-sol");
    expect(ENGINE_MODELS.claude.latest.model).toBe("claude-opus-5-5");
    expect(ENGINE_MODELS.gemini.latest.model).toBe("gemini-3.8-flash");
    expect(searchModelForTier("grok", "latest").model).toBe("grok-4.7");
    expect(ENGINE_MODELS.perplexity.latest.model).toBe("perplexity/sonar");
  });
  it("search model falls back to ENGINE_MODELS", () => {
    expect(searchModelForTier("chatgpt", "cheap")).toBe(ENGINE_MODELS.chatgpt.cheap);
    expect(searchModelForTier("grok", "cheap").model).toBe("grok-4.3");
  });
});

describe("normalizeCitations", () => {
  it("dedupes, lowercases domain, strips www, caps, ignores junk", () => {
    const r = normalizeCitations([
      { url: "https://www.Example.com/a", title: " A " },
      { url: "https://www.Example.com/a" },
      { uri: "https://b.org/x" },
      { url: "javascript:alert(1)" },
      null,
      42,
      { title: "no url" },
    ]);
    expect(r).toEqual([
      { url: "https://www.Example.com/a", title: "A", domain: "example.com" },
      { url: "https://b.org/x", domain: "b.org" },
    ]);
    expect(normalizeCitations("nope")).toEqual([]);
    const many = Array.from({ length: 50 }, (_, i) => `https://s${i}.com`);
    expect(normalizeCitations(many)).toHaveLength(30);
  });
});

describe("parseOpenAIResponse", () => {
  const fixture = {
    output: [
      { type: "web_search_call", status: "completed", action: { type: "search", queries: ["best crm india"], sources: [{ url: "https://s.com/1" }] } },
      { type: "web_search_call", status: "completed", action: { type: "search", queries: ["crm pricing"] } },
      { type: "web_search_call", status: "completed", action: { type: "open_page" } },
      {
        type: "message",
        content: [
          {
            type: "output_text",
            text: "Try Acme CRM.",
            annotations: [
              { type: "url_citation", url: "https://www.acme.com/crm", title: "Acme", start_index: 0, end_index: 4 },
              { type: "url_citation", url: "https://www.acme.com/crm", title: "Acme" },
            ],
          },
        ],
      },
    ],
    usage: { input_tokens: 1000, output_tokens: 500 },
  };
  it("parses text, citations, queries, cost", () => {
    const r = parseOpenAIResponse(fixture, info);
    expect(r.rawText).toBe("Try Acme CRM.");
    expect(r.citations).toEqual([{ url: "https://www.acme.com/crm", title: "Acme", domain: "acme.com" }]);
    expect(r.searchQueries).toEqual(["best crm india", "crm pricing"]);
    expect(r.searchCostUsd).toBeCloseTo(0.02);
    expect(r.costUsd).toBeCloseTo(0.001 + 0.001 + 0.02);
    expect(r.webSearchUsed).toBe(true);
    expect(r.tokensIn).toBe(1000);
  });
  it("falls back to sources and survives garbage", () => {
    const r = parseOpenAIResponse({ output: [fixture.output[0]] }, info);
    expect(r.citations[0].url).toBe("https://s.com/1");
    const g = parseOpenAIResponse(null, info);
    expect(g).toMatchObject({ rawText: "", citations: [], costUsd: 0, webSearchUsed: false });
  });
});

describe("parseClaudeResponse", () => {
  const fixture = {
    content: [
      { type: "text", text: "I'll search." },
      { type: "server_tool_use", id: "s1", name: "web_search", input: { query: "claude shannon birth" } },
      { type: "web_search_tool_result", tool_use_id: "s1", content: [{ type: "web_search_result", url: "https://en.wikipedia.org/wiki/Claude_Shannon", title: "Shannon" }] },
      {
        type: "text",
        text: " Born 1916.",
        citations: [{ type: "web_search_result_location", url: "https://en.wikipedia.org/wiki/Claude_Shannon", title: "Shannon", cited_text: "..." }],
      },
    ],
    usage: { input_tokens: 6000, output_tokens: 900, server_tool_use: { web_search_requests: 2 } },
  };
  it("parses", () => {
    const r = parseClaudeResponse(fixture, { model: "h", inputPerM: 1, outputPerM: 5 });
    expect(r.rawText).toBe("I'll search. Born 1916.");
    expect(r.citations).toEqual([{ url: "https://en.wikipedia.org/wiki/Claude_Shannon", title: "Shannon", domain: "en.wikipedia.org" }]);
    expect(r.searchQueries).toEqual(["claude shannon birth"]);
    expect(r.searchCostUsd).toBeCloseTo(0.02);
    expect(r.costUsd).toBeCloseTo(0.006 + 0.0045 + 0.02);
  });
  it("search error result does not throw", () => {
    const r = parseClaudeResponse({ content: [{ type: "web_search_tool_result", content: { type: "web_search_tool_result_error", error_code: "unavailable" } }], usage: {} }, info);
    expect(r.citations).toEqual([]);
    expect(r.webSearchUsed).toBe(false);
  });
});

describe("parseGeminiResponse", () => {
  const fixture = {
    candidates: [
      {
        content: { parts: [{ text: "Answer " }, { text: "here." }] },
        groundingMetadata: {
          webSearchQueries: ["q one", "q two"],
          groundingChunks: [
            { web: { uri: "https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc", title: "Example.com" } },
            { web: { uri: "https://direct.org/p", title: "Direct" } },
          ],
        },
      },
    ],
    usageMetadata: { promptTokenCount: 200, candidatesTokenCount: 100, thoughtsTokenCount: 50, toolUsePromptTokenCount: 300 },
  };
  it("parses", () => {
    const r = parseGeminiResponse(fixture, info);
    expect(r.rawText).toBe("Answer here.");
    expect(r.citations.map((c) => c.domain)).toEqual(["example.com", "direct.org"]);
    expect(r.searchQueries).toEqual(["q one", "q two"]);
    expect(r.tokensIn).toBe(500);
    expect(r.tokensOut).toBe(150);
    expect(r.searchCostUsd).toBeCloseTo(0.028);
  });
  it("no grounding means no search fee", () => {
    const r = parseGeminiResponse({ candidates: [{ content: { parts: [{ text: "x" }] } }], usageMetadata: { promptTokenCount: 1 } }, info);
    expect(r.searchCostUsd).toBe(0);
    expect(r.webSearchUsed).toBe(false);
  });
});

describe("parseGrokResponse", () => {
  const fixture = {
    output: [
      { type: "web_search_call", action: { type: "search", query: "what is xai" } },
      {
        type: "message",
        content: [
          {
            type: "output_text",
            text: "xAI is a company.",
            annotations: [
              { type: "url_citation", url: "https://x.ai/a", title: "xAI" },
              { type: "url_citation", url: "https://b.com/b" },
              { type: "url_citation", url: "https://c.com/c" },
            ],
          },
        ],
      },
    ],
    usage: { input_tokens: 2000, output_tokens: 300, server_side_tool_usage: { SERVER_SIDE_TOOL_WEB_SEARCH: 2 } },
  };
  it("caps sources at 2 and bills calls", () => {
    const r = parseGrokResponse(fixture, { model: "grok-4.3", inputPerM: 1.25, outputPerM: 2.5 });
    expect(r.citations).toHaveLength(2);
    expect(r.searchQueries).toEqual(["what is xai"]);
    expect(r.searchCostUsd).toBeCloseTo(0.01);
    expect(r.costUsd).toBeCloseTo(0.0025 + 0.00075 + 0.01);
  });
  it("uses citations array fallback", () => {
    const r = parseGrokResponse({ output: [], citations: ["https://a.com", "https://b.com", "https://c.com"] }, info);
    expect(r.citations).toHaveLength(2);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const claudeCreate = vi.fn();
vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = { create: claudeCreate };
  },
}));
const geminiFetch = vi.fn();
vi.mock("@/server/engines/gemini-client", () => ({ fetchGeminiWithRetry: (...a: unknown[]) => geminiFetch(...a) }));

import { callWithFallback, defaultCaller, type StructuredRequest } from "@/server/analysis/llm";
import { callGeminiStructured } from "@/server/engines/gemini-structured";

const req: StructuredRequest = {
  toolName: "return_prompts",
  toolDescription: "d",
  system: "s",
  user: "u",
  claudeSchema: { type: "object" },
  geminiSchema: {},
  maxTokens: 40,
};
const geminiOk = (text: string, finishReason = "STOP") => ({
  ok: true,
  json: async () => ({ candidates: [{ content: { parts: [{ text }] }, finishReason }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 } }),
  text: async () => "",
});

beforeEach(() => {
  process.env.ANTHROPIC_API_KEY = "test-key";
  process.env.GOOGLE_API_KEY = "test-key";
  claudeCreate.mockReset();
  geminiFetch.mockReset();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("truncated model output is a failure, not an empty success", () => {
  it("Claude stop_reason max_tokens throws so the fallback provider runs", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    claudeCreate.mockResolvedValue({
      stop_reason: "max_tokens",
      content: [{ type: "tool_use", name: "return_prompts", input: {} }],
      usage: { input_tokens: 10, output_tokens: 40 },
    });
    await expect(defaultCaller("claude", req)).rejects.toThrow(/truncated/i);

    geminiFetch.mockResolvedValue(geminiOk(JSON.stringify({ prompts: [{ text: "ok", topic: "t" }] })));
    const res = await callWithFallback(req, { primary: "claude" });
    expect(res.provider).toBe("gemini");
    expect(res.fellBack).toBe(true);
    expect(res.data).toEqual({ prompts: [{ text: "ok", topic: "t" }] });
  });
  it("Claude end_turn / tool_use stop reasons still work", async () => {
    claudeCreate.mockResolvedValue({
      stop_reason: "tool_use",
      content: [{ type: "tool_use", name: "return_prompts", input: { prompts: [] } }],
      usage: { input_tokens: 10, output_tokens: 5 },
    });
    const res = await defaultCaller("claude", req);
    expect(res.data).toEqual({ prompts: [] });
  });
  it("Gemini finishReason MAX_TOKENS throws even when the visible part parses", async () => {
    geminiFetch.mockResolvedValue(geminiOk(JSON.stringify({ prompts: [] }), "MAX_TOKENS"));
    await expect(callGeminiStructured("s", "u", {})).rejects.toThrow(/truncated/i);
  });
  it("Gemini STOP is accepted", async () => {
    geminiFetch.mockResolvedValue(geminiOk(JSON.stringify({ prompts: [1] })));
    await expect(callGeminiStructured("s", "u", {})).resolves.toMatchObject({ data: { prompts: [1] } });
  });
  it("both providers truncated: the error reaches the caller instead of a silent empty list", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    claudeCreate.mockResolvedValue({ stop_reason: "max_tokens", content: [], usage: { input_tokens: 1, output_tokens: 1 } });
    geminiFetch.mockResolvedValue(geminiOk("{}", "MAX_TOKENS"));
    await expect(callWithFallback(req, { primary: "claude" })).rejects.toThrow();
  });
});

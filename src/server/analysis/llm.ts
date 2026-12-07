import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { EngineApiError, EngineConfigError } from "@/lib/engines/types";
import { callGeminiStructured } from "@/server/engines/gemini-structured";

// Claude Haiku 4.5 list price per million tokens (same as engines/claude.ts).
export const CLAUDE_INPUT_PER_M = 1.0;
export const CLAUDE_OUTPUT_PER_M = 5.0;
export const CLAUDE_ANALYSIS_MODEL = "claude-haiku-4-5";

export type Provider = "claude" | "gemini";

export type StructuredRequest = {
  toolName: string;
  toolDescription: string;
  system: string;
  user: string;
  /** JSON Schema for Claude's strict tool input. */
  claudeSchema: Record<string, unknown>;
  /** Gemini responseSchema (upper-case types). */
  geminiSchema: object;
  maxTokens?: number;
};

export type StructuredCallResult = { data: unknown; costUsd: number };

/** One model call against one provider. Injectable so tests never touch the network. */
export type StructuredCaller = (provider: Provider, req: StructuredRequest) => Promise<StructuredCallResult>;

/**
 * ANALYSIS_PRIMARY = "claude" (default) or "gemini". The other provider is the
 * automatic fallback.
 */
export function primaryProvider(env: string | undefined = process.env.ANALYSIS_PRIMARY): Provider {
  return env?.trim().toLowerCase() === "gemini" ? "gemini" : "claude";
}

async function callClaude(req: StructuredRequest): Promise<StructuredCallResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new EngineConfigError("ANTHROPIC_API_KEY is not set");
  const client = new Anthropic({ apiKey });

  let response;
  try {
    response = await client.messages.create({
      model: CLAUDE_ANALYSIS_MODEL,
      max_tokens: req.maxTokens ?? 4096,
      system: req.system,
      tools: [
        {
          name: req.toolName,
          description: req.toolDescription,
          strict: true,
          input_schema: req.claudeSchema as Anthropic.Tool["input_schema"],
        },
      ],
      tool_choice: { type: "tool", name: req.toolName },
      messages: [{ role: "user", content: req.user }],
    });
  } catch (err) {
    throw new EngineApiError(err instanceof Error ? err.message : "Claude request failed");
  }

  // A cut-off answer comes back as a tool call with missing or empty input and no error. Treat it as a
  // failure so the other provider gets a turn instead of the caller reading it as "nothing to suggest".
  if (response.stop_reason === "max_tokens") throw new EngineApiError("Claude output was truncated");

  const toolUse = response.content.find(
    (block): block is Anthropic.ToolUseBlock => block.type === "tool_use" && block.name === req.toolName,
  );
  if (!toolUse) throw new EngineApiError("Claude did not return the expected tool call");
  return { data: toolUse.input, costUsd: tokenCost(response.usage.input_tokens, response.usage.output_tokens, "claude") };
}

/**
 * Cost at list price from token counts. Gemini's free tier may bill nothing in
 * reality, but we always compute from tokens at list price so spend reporting
 * stays a safe upper bound.
 */
export function tokenCost(inputTokens: number, outputTokens: number, provider: Provider): number {
  const inRate = provider === "claude" ? CLAUDE_INPUT_PER_M : 0.1;
  const outRate = provider === "claude" ? CLAUDE_OUTPUT_PER_M : 0.4;
  return (inputTokens / 1_000_000) * inRate + (outputTokens / 1_000_000) * outRate;
}

export const defaultCaller: StructuredCaller = async (provider, req) => {
  if (provider === "claude") return callClaude(req);
  return callGeminiStructured(req.system, req.user, req.geminiSchema);
};

export type FallbackResult = StructuredCallResult & { provider: Provider; fellBack: boolean };

/**
 * Primary provider first, the other on ANY failure (quota, rate limit, 5xx,
 * missing key, unparseable output). Throws only when both fail.
 */
export async function callWithFallback(
  req: StructuredRequest,
  opts: { caller?: StructuredCaller; primary?: Provider } = {},
): Promise<FallbackResult> {
  const caller = opts.caller ?? defaultCaller;
  const first = opts.primary ?? primaryProvider();
  const second: Provider = first === "claude" ? "gemini" : "claude";
  try {
    const r = await caller(first, req);
    return { ...r, provider: first, fellBack: false };
  } catch (firstErr) {
    console.error(`analysis: ${first} call failed, trying ${second}:`, firstErr instanceof Error ? firstErr.message : firstErr);
    try {
      const r = await caller(second, req);
      return { ...r, provider: second, fellBack: true };
    } catch (secondErr) {
      console.error(`analysis: ${second} fallback failed:`, secondErr instanceof Error ? secondErr.message : secondErr);
      throw firstErr instanceof Error ? firstErr : new Error("Analysis model call failed");
    }
  }
}

/** Parses model JSON that may be wrapped in code fences, prose, or trailing commas. Returns null on failure. */
export function parseJsonLoose(input: unknown): unknown {
  if (input && typeof input === "object") return input;
  if (typeof input !== "string") return null;
  let s = input.trim();
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  try {
    return JSON.parse(s);
  } catch {
    // fall through
  }
  const start = s.search(/[{[]/);
  if (start === -1) return null;
  const open = s[start];
  const close = open === "{" ? "}" : "]";
  const end = s.lastIndexOf(close);
  if (end <= start) return null;
  const slice = s.slice(start, end + 1).replace(/,\s*([}\]])/g, "$1");
  try {
    return JSON.parse(slice);
  } catch {
    return null;
  }
}

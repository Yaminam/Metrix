import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { EngineConfigError, EngineApiError, type CheckLocale } from "@/lib/engines/types";
import { buildLocaleInstruction } from "@/lib/engines/localize";
import { callGeminiStructured } from "./gemini-structured";
import type { EngineId } from "@/config/engines";

const BASE_INSTRUCTION =
  "You simulate how a search-grounded AI assistant decomposes a user question into the internal search queries it would run before answering. Produce 4-8 realistic, distinct search-engine-style queries - not paraphrases of the prompt itself.";

// Reuses the same market/language steering every engine connector already
// gets (src/lib/engines/localize.ts) instead of a second, drift-prone copy -
// a real searcher in this market types queries in their own language, not
// English, so the simulated sub-queries should too (e.g. an India-market
// brand's queries should include Hindi phrasing, not English translations).
function buildSystemInstruction(locale: CheckLocale): string {
  return `${BASE_INSTRUCTION} ${buildLocaleInstruction(locale)}`;
}

const CLAUDE_TOOL: Anthropic.Tool = {
  name: "record_fanout_queries",
  description:
    "Record the sub-queries a search-grounded AI assistant (e.g. a ChatGPT web-search pass or Perplexity) would internally issue while researching the user's prompt before composing its answer.",
  strict: true,
  input_schema: {
    type: "object",
    properties: {
      sub_queries: {
        type: "array",
        items: { type: "string" },
        minItems: 4,
        maxItems: 8,
        description:
          "4-8 realistic, distinct search-engine-style queries a research assistant would run to answer the prompt - not paraphrases of the prompt itself.",
      },
    },
    required: ["sub_queries"],
    additionalProperties: false,
  },
};

async function fanOutWithClaude(promptText: string, locale: CheckLocale): Promise<string[]> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new EngineConfigError("ANTHROPIC_API_KEY is not set");

  const client = new Anthropic({ apiKey });

  let response;
  try {
    response = await client.messages.create({
      model: "claude-haiku-4-5",
      max_tokens: 1024,
      system: "Call record_fanout_queries exactly once. " + buildSystemInstruction(locale),
      tools: [CLAUDE_TOOL],
      tool_choice: { type: "tool", name: "record_fanout_queries" },
      messages: [{ role: "user", content: promptText }],
    });
  } catch (err) {
    throw new EngineApiError(err instanceof Error ? err.message : "Claude request failed");
  }

  const toolUse = response.content.find(
    (block): block is Anthropic.ToolUseBlock => block.type === "tool_use" && block.name === "record_fanout_queries",
  );
  if (!toolUse) throw new EngineApiError("Claude did not return the expected tool call");

  const { sub_queries } = toolUse.input as { sub_queries: string[] };
  return sub_queries;
}

const GEMINI_SCHEMA = {
  type: "OBJECT",
  properties: {
    sub_queries: {
      type: "ARRAY",
      items: { type: "STRING" },
      description:
        "4-8 realistic, distinct search-engine-style queries a research assistant would run to answer the prompt.",
    },
  },
  required: ["sub_queries"],
};

async function fanOutWithGemini(promptText: string, locale: CheckLocale): Promise<string[]> {
  const { data } = await callGeminiStructured(buildSystemInstruction(locale), promptText, GEMINI_SCHEMA);
  const { sub_queries } = data as { sub_queries: string[] };
  return sub_queries;
}

export async function generateFanOutQueries(engineId: EngineId, promptText: string, locale: CheckLocale): Promise<string[]> {
  if (engineId === "gemini") return fanOutWithGemini(promptText, locale);
  if (engineId === "claude") return fanOutWithClaude(promptText, locale);
  return fanOutWithClaude(promptText, locale);
}

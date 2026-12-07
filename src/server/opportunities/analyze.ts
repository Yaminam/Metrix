import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { EngineConfigError, EngineApiError } from "@/lib/engines/types";
import { callGeminiStructured } from "@/server/engines/gemini-structured";
import type { OpportunityEvidence } from "@/lib/opportunities/evidence";

// Claude Haiku 4.5 rates - see src/server/engines/claude.ts.
const CLAUDE_INPUT_PER_M = 1.0;
const CLAUDE_OUTPUT_PER_M = 5.0;

export type OpportunityAnalysis = {
  summary: string;
  likelyReason: string;
  recommendedAction: string;
};

export type ImprovementPlan = {
  summary: string;
  actions: string[];
};

function evidenceBlock(evidence: OpportunityEvidence): string {
  const snippetBlock = evidence.competitorSnippets.length
    ? evidence.competitorSnippets.map((s, i) => `[Response ${i + 1}, ${s.engineId}]\n${s.text}`).join("\n\n")
    : "(no response snippets mentioning the competitor were found in the checked window)";

  const domainBlock = evidence.citedDomains.length
    ? evidence.citedDomains.map((d) => `${d.domain} - cited ${d.count}x (${d.owner})`).join("\n")
    : "(no citations recorded for this prompt in the checked window)";

  return `Prompt: "${evidence.promptText}"
Tracked brand: ${evidence.brandName} (mentioned in ${evidence.brandMentionRate}% of recent checks on this prompt)
Competitor: ${evidence.competitorName} (mentioned in ${evidence.competitorMentionRate}% of recent checks on this prompt)

Real AI response snippets that mentioned the competitor:
${snippetBlock}

Real cited domains across recent checks on this prompt (owner: brand / competitor / other):
${domainBlock}`;
}

const ANALYSIS_TOOL: Anthropic.Tool = {
  name: "record_opportunity_analysis",
  description: "Record a grounded analysis of why a competitor outperforms the tracked brand on a specific prompt.",
  strict: true,
  input_schema: {
    type: "object",
    properties: {
      summary: { type: "string", description: "One plain sentence stating the gap, under 160 characters." },
      likely_reason: {
        type: "string",
        description:
          "1-2 sentences on why the competitor likely wins this prompt, grounded ONLY in the evidence given (response snippets, cited domains). If the evidence doesn't clearly explain it, say so honestly instead of guessing.",
      },
      recommended_action: {
        type: "string",
        description: "1-2 sentences of a concrete, specific next step the brand could take, grounded in the evidence given.",
      },
    },
    required: ["summary", "likely_reason", "recommended_action"],
    additionalProperties: false,
  },
};

const ANALYSIS_SYSTEM =
  "You are a GEO (AI-search visibility) analyst. You'll be given a real gap between a tracked brand and a competitor on one prompt, plus real evidence: actual AI response snippets that mentioned the competitor, and real cited domains from those responses. Write a short, honest, specific analysis using ONLY this evidence. Never invent facts, statistics, or reasons not supported by what's given. If the evidence is thin or doesn't clearly explain the gap, say plainly that there isn't enough signal yet rather than guessing.";

export async function generateOpportunityAnalysis(
  evidence: OpportunityEvidence,
): Promise<{ analysis: OpportunityAnalysis; costUsd: number }> {
  return process.env.ANTHROPIC_API_KEY
    ? analyzeWithClaude(evidence)
    : analyzeWithGemini(evidence);
}

async function analyzeWithClaude(
  evidence: OpportunityEvidence,
): Promise<{ analysis: OpportunityAnalysis; costUsd: number }> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new EngineConfigError("ANTHROPIC_API_KEY is not set");

  const client = new Anthropic({ apiKey });

  let response;
  try {
    response = await client.messages.create({
      model: "claude-haiku-4-5",
      max_tokens: 500,
      system: ANALYSIS_SYSTEM,
      tools: [ANALYSIS_TOOL],
      tool_choice: { type: "tool", name: "record_opportunity_analysis" },
      messages: [{ role: "user", content: evidenceBlock(evidence) }],
    });
  } catch (err) {
    throw new EngineApiError(err instanceof Error ? err.message : "Claude request failed");
  }

  const toolUse = response.content.find(
    (block): block is Anthropic.ToolUseBlock => block.type === "tool_use" && block.name === "record_opportunity_analysis",
  );
  if (!toolUse) throw new EngineApiError("Claude did not return the expected tool call");

  const input = toolUse.input as { summary: string; likely_reason: string; recommended_action: string };
  const costUsd =
    (response.usage.input_tokens / 1_000_000) * CLAUDE_INPUT_PER_M +
    (response.usage.output_tokens / 1_000_000) * CLAUDE_OUTPUT_PER_M;

  return {
    analysis: { summary: input.summary, likelyReason: input.likely_reason, recommendedAction: input.recommended_action },
    costUsd,
  };
}

const GEMINI_ANALYSIS_SCHEMA = {
  type: "OBJECT",
  properties: {
    summary: { type: "STRING", description: "One plain sentence stating the gap, under 160 characters." },
    likely_reason: {
      type: "STRING",
      description:
        "1-2 sentences on why the competitor likely wins this prompt, grounded ONLY in the evidence given (response snippets, cited domains). If the evidence doesn't clearly explain it, say so honestly instead of guessing.",
    },
    recommended_action: {
      type: "STRING",
      description: "1-2 sentences of a concrete, specific next step the brand could take, grounded in the evidence given.",
    },
  },
  required: ["summary", "likely_reason", "recommended_action"],
};

async function analyzeWithGemini(
  evidence: OpportunityEvidence,
): Promise<{ analysis: OpportunityAnalysis; costUsd: number }> {
  const { data, costUsd } = await callGeminiStructured(ANALYSIS_SYSTEM, evidenceBlock(evidence), GEMINI_ANALYSIS_SCHEMA);
  const input = data as { summary: string; likely_reason: string; recommended_action: string };
  return {
    analysis: { summary: input.summary, likelyReason: input.likely_reason, recommendedAction: input.recommended_action },
    costUsd,
  };
}

const PLAN_TOOL: Anthropic.Tool = {
  name: "record_improvement_plan",
  description: "Record a prioritized plan to improve AI-search visibility, grounded only in the given opportunity data.",
  strict: true,
  input_schema: {
    type: "object",
    properties: {
      summary: { type: "string", description: "One sentence framing the overall situation, under 200 characters." },
      actions: {
        type: "array",
        minItems: 1,
        maxItems: 5,
        items: {
          type: "string",
          description: "One concrete, specific action grounded in the evidence given, under 220 characters.",
        },
      },
    },
    required: ["summary", "actions"],
    additionalProperties: false,
  },
};

const PLAN_SYSTEM =
  "You are a GEO (AI-search visibility) analyst writing a prioritized action plan for one brand across several real visibility gaps. You'll be given real evidence per gap: actual AI response snippets that mentioned each competitor, and real cited domains. Write a short overall summary and up to 5 concrete, prioritized actions using ONLY this evidence - never invent facts, statistics, or reasons not supported by what's given. If the evidence across these gaps points to one recurring pattern (e.g. a domain that keeps getting cited over the brand's own site), call that out explicitly rather than listing generic advice.";

export async function generateImprovementPlan(
  evidenceList: OpportunityEvidence[],
): Promise<{ plan: ImprovementPlan; costUsd: number }> {
  return process.env.ANTHROPIC_API_KEY
    ? planWithClaude(evidenceList)
    : planWithGemini(evidenceList);
}

async function planWithClaude(
  evidenceList: OpportunityEvidence[],
): Promise<{ plan: ImprovementPlan; costUsd: number }> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new EngineConfigError("ANTHROPIC_API_KEY is not set");

  const client = new Anthropic({ apiKey });

  const userMessage = evidenceList
    .map((e, i) => `=== Gap ${i + 1} of ${evidenceList.length} ===\n${evidenceBlock(e)}`)
    .join("\n\n");

  let response;
  try {
    response = await client.messages.create({
      model: "claude-haiku-4-5",
      max_tokens: 800,
      system: PLAN_SYSTEM,
      tools: [PLAN_TOOL],
      tool_choice: { type: "tool", name: "record_improvement_plan" },
      messages: [{ role: "user", content: userMessage }],
    });
  } catch (err) {
    throw new EngineApiError(err instanceof Error ? err.message : "Claude request failed");
  }

  const toolUse = response.content.find(
    (block): block is Anthropic.ToolUseBlock => block.type === "tool_use" && block.name === "record_improvement_plan",
  );
  if (!toolUse) throw new EngineApiError("Claude did not return the expected tool call");

  const input = toolUse.input as { summary: string; actions: string[] };
  const costUsd =
    (response.usage.input_tokens / 1_000_000) * CLAUDE_INPUT_PER_M +
    (response.usage.output_tokens / 1_000_000) * CLAUDE_OUTPUT_PER_M;

  return { plan: { summary: input.summary, actions: input.actions }, costUsd };
}

const GEMINI_PLAN_SCHEMA = {
  type: "OBJECT",
  properties: {
    summary: { type: "STRING", description: "One sentence framing the overall situation, under 200 characters." },
    actions: {
      type: "ARRAY",
      items: {
        type: "STRING",
        description: "One concrete, specific action grounded in the evidence given, under 220 characters.",
      },
    },
  },
  required: ["summary", "actions"],
};

async function planWithGemini(
  evidenceList: OpportunityEvidence[],
): Promise<{ plan: ImprovementPlan; costUsd: number }> {
  const userMessage = evidenceList
    .map((e, i) => `=== Gap ${i + 1} of ${evidenceList.length} ===\n${evidenceBlock(e)}`)
    .join("\n\n");
  const { data, costUsd } = await callGeminiStructured(PLAN_SYSTEM, userMessage, GEMINI_PLAN_SCHEMA);
  const input = data as { summary: string; actions: string[] };
  return { plan: { summary: input.summary, actions: input.actions.slice(0, 5) }, costUsd };
}

import { describe, expect, it } from "vitest";
import { buildTopicMatrix, parseMatrixMode, NO_TOPIC_LABEL, UNTAGGED_LABEL, type PromptVisibilityRaw } from "@/lib/metrics/topic-matrix";

const topics = [
  { id: "t1", name: "CRM software" },
  { id: "t2", name: "Pricing" },
];
const prompts = [
  { id: "p1", topicId: "t1", persona: "Founder", intent: "commercial" },
  { id: "p2", topicId: "t1", persona: "founder ", intent: "comparison" },
  { id: "p3", topicId: "t2", persona: null, intent: null },
  { id: "p4", topicId: null, persona: "Developer", intent: "informational" },
];
const vis: PromptVisibilityRaw[] = [
  { prompt_id: "p1", engine_id: "chatgpt", total_answers: 4, answers_mentioned: 2 },
  { prompt_id: "p1", engine_id: "gemini", total_answers: "2", answers_mentioned: "2" },
  { prompt_id: "p2", engine_id: "chatgpt", total_answers: 4, answers_mentioned: 0 },
  { prompt_id: "p3", engine_id: "perplexity", total_answers: 3, answers_mentioned: 1 },
  { prompt_id: "p4", engine_id: "chatgpt", total_answers: 2, answers_mentioned: 1 },
  { prompt_id: "ghost", engine_id: "chatgpt", total_answers: 9, answers_mentioned: 9 },
];

describe("buildTopicMatrix by engine", () => {
  const m = buildTopicMatrix({ visibility: vis, prompts, topics, mode: "engine" });

  it("orders engine columns in product order and skips engines with no answers", () => {
    expect(m.columns.map((c) => c.key)).toEqual(["chatgpt", "gemini", "perplexity"]);
  });

  it("sums answers per cell and rounds the percentage", () => {
    const crm = m.rows.find((r) => r.topicId === "t1")!;
    expect(crm.cells.chatgpt).toEqual({ total: 8, mentioned: 2, pct: 25 });
    expect(crm.cells.gemini).toEqual({ total: 2, mentioned: 2, pct: 100 });
    expect(crm.cells.perplexity).toBeNull();
    expect(crm.overall).toEqual({ total: 10, mentioned: 4, pct: 40 });
  });

  it("puts prompts without a topic in their own last row and ignores unknown prompts", () => {
    expect(m.rows[m.rows.length - 1].name).toBe(NO_TOPIC_LABEL);
    expect(m.overall).toEqual({ total: 15, mentioned: 6, pct: 40 });
  });

  it("orders topics weakest first", () => {
    const named = m.rows.filter((r) => r.topicId !== null).map((r) => r.name);
    expect(named).toEqual(["Pricing", "CRM software"]);
  });
});

describe("buildTopicMatrix by persona and intent", () => {
  it("merges persona spellings and adds an untagged column", () => {
    const m = buildTopicMatrix({ visibility: vis, prompts, topics, mode: "persona" });
    expect(m.columns.map((c) => c.label)).toEqual(["Founder", "Developer", UNTAGGED_LABEL]);
    const crm = m.rows.find((r) => r.topicId === "t1")!;
    expect(crm.cells.founder).toEqual({ total: 10, mentioned: 4, pct: 40 });
  });

  it("uses a fixed intent order", () => {
    const m = buildTopicMatrix({ visibility: vis, prompts, topics, mode: "intent" });
    expect(m.columns.map((c) => c.key)).toEqual(["informational", "comparison", "commercial", ""]);
  });
});

describe("edge cases", () => {
  it("returns an empty matrix when there are no answers", () => {
    const m = buildTopicMatrix({ visibility: [], prompts, topics, mode: "engine" });
    expect(m.rows).toEqual([]);
    expect(m.columns).toEqual([]);
    expect(m.overall).toBeNull();
  });

  it("clamps mentioned to the total", () => {
    const m = buildTopicMatrix({
      visibility: [{ prompt_id: "p1", engine_id: "chatgpt", total_answers: 2, answers_mentioned: 5 }],
      prompts,
      topics,
      mode: "engine",
    });
    expect(m.overall?.pct).toBe(100);
  });

  it("parses the mode with an engine fallback", () => {
    expect(parseMatrixMode("persona")).toBe("persona");
    expect(parseMatrixMode("nope")).toBe("engine");
    expect(parseMatrixMode(undefined)).toBe("engine");
  });
});

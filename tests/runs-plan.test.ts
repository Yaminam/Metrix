import { describe, expect, it } from "vitest";
import { planRun } from "@/lib/runs/plan";

const prompts = [
  { id: "p1", isPriority: true },
  { id: "p2", isPriority: true },
  { id: "p3", isPriority: false },
  { id: "p4", isPriority: false },
];
const all = ["chatgpt", "perplexity", "claude", "gemini", "grok"] as const;

describe("planRun", () => {
  it("quick runs priority prompts on every engine", () => {
    const r = planRun({ kind: "quick", prompts, engines: [...all] });
    expect(r.jobs).toHaveLength(2 * 5);
    expect(r.jobs.every((j) => ["p1", "p2"].includes(j.promptId))).toBe(true);
  });
  it("standard runs every prompt on ChatGPT and Perplexity only", () => {
    const r = planRun({ kind: "standard", prompts, engines: [...all] });
    expect(r.jobs).toHaveLength(4 * 2);
    expect(new Set(r.jobs.map((j) => j.engineId))).toEqual(new Set(["chatgpt", "perplexity"]));
  });
  it("full is standard plus priority on the other engines, without duplicates", () => {
    const r = planRun({ kind: "full", prompts, engines: [...all] });
    expect(r.jobs).toHaveLength(4 * 2 + 2 * 3);
    expect(new Set(r.jobs.map((j) => `${j.promptId}:${j.engineId}`)).size).toBe(r.jobs.length);
  });
  it("small caps at 10 prompts and uses only the chosen ones", () => {
    const many = Array.from({ length: 15 }, (_, i) => ({ id: `q${i}`, isPriority: false }));
    const r = planRun({ kind: "small", prompts: many, engines: [...all], selectedPromptIds: many.map((p) => p.id) });
    expect(r.promptCount).toBe(10);
    expect(r.jobs).toHaveLength(20);
    expect(planRun({ kind: "small", prompts: many, engines: [...all], selectedPromptIds: ["q3"] }).jobs).toHaveLength(2);
  });
  it("respects the engines the brand has enabled (trial: ChatGPT only)", () => {
    const r = planRun({ kind: "full", prompts, engines: ["chatgpt"] });
    expect(r.jobs).toHaveLength(4 + 0); // priority prompts already covered by standard on the only engine
    expect(r.jobs.every((j) => j.engineId === "chatgpt")).toBe(true);
  });
  it("estimates credits from per-engine costs", () => {
    const r = planRun({ kind: "standard", prompts: [{ id: "a", isPriority: false }], engines: ["chatgpt", "perplexity"] });
    expect(r.estCredits).toBe(3.2);
  });
});

import type { EngineId } from "@/config/engines";
import { creditsPerAnswer } from "@/lib/billing/credits";
import type { ModelTier } from "@/lib/engines/model-tiers";

/**
 * Pure planning for a customer-started run. No I/O here so it is easy to test
 * and to reuse for the cost preview in the UI.
 *
 *  quick    priority prompts on ALL enabled engines
 *  standard every active prompt on ChatGPT + Perplexity
 *  full     standard + quick (deduplicated)
 *  small    up to SMALL_RUN_MAX_PROMPTS chosen prompts on ChatGPT + Perplexity
 *
 * `allEngines` (a brand's very first run) makes standard and small ask every enabled engine instead of
 * only ChatGPT + Perplexity, so the first picture covers everything the customer chose.
 */
export type RunKind = "quick" | "standard" | "full" | "small";
/** The run types a person picks in the Run dialog. */
export const RUN_KINDS: RunKind[] = ["quick", "standard", "full", "small"];
export const BASE_ENGINES: EngineId[] = ["chatgpt", "perplexity"];
export const SMALL_RUN_MAX_PROMPTS = 10;

export type PlanPrompt = { id: string; isPriority: boolean };
export type PlannedJob = { promptId: string; engineId: EngineId };
export type RunPlan = { jobs: PlannedJob[]; estCredits: number; engines: EngineId[]; promptCount: number };

export function planRun(input: {
  kind: RunKind;
  prompts: PlanPrompt[];
  /** Engines enabled for the brand AND allowed by the plan. */
  engines: EngineId[];
  /** For "small": which prompts the customer picked. */
  selectedPromptIds?: string[];
  allEngines?: boolean;
  /** The plan's model tier, for the credit estimate. Defaults to the cheap tier. */
  tier?: ModelTier;
}): RunPlan {
  const { kind, prompts, engines } = input;
  const base = input.allEngines ? engines : BASE_ENGINES.filter((e) => engines.includes(e));
  const seen = new Set<string>();
  const jobs: PlannedJob[] = [];
  const add = (promptId: string, engineId: EngineId) => {
    const key = `${promptId}:${engineId}`;
    if (seen.has(key)) return;
    seen.add(key);
    jobs.push({ promptId, engineId });
  };

  if (kind === "quick" || kind === "full") {
    for (const p of prompts) if (p.isPriority) for (const e of engines) add(p.id, e);
  }
  if (kind === "standard" || kind === "full") {
    for (const p of prompts) for (const e of base) add(p.id, e);
  }
  if (kind === "small") {
    const chosen = new Set(input.selectedPromptIds ?? []);
    const picked = prompts.filter((p) => chosen.has(p.id)).slice(0, SMALL_RUN_MAX_PROMPTS);
    for (const p of picked) for (const e of base) add(p.id, e);
  }

  const estCredits = Math.round(jobs.reduce((sum, j) => sum + creditsPerAnswer(j.engineId, input.tier), 0) * 100) / 100;
  return { jobs, estCredits, engines: [...new Set(jobs.map((j) => j.engineId))], promptCount: new Set(jobs.map((j) => j.promptId)).size };
}

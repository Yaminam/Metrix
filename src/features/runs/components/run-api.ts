// The one place the run UI touches the run engine's server actions. If their
// signatures or result shapes change, only this file needs to follow.
import { startRun, previewRunAction, runProgress, cancelRunAction } from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/run-actions";
import { normalizeProgress, type RunKind, type RunPreviewResult, type RunProgressView, type StartRunOutcome } from "@/features/runs/components/run-types";

const FALLBACK_ERROR = "We couldn't start this run. Please try again in a few minutes.";

function asNumber(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

export async function previewRun(orgId: string, projectId: string, kind: RunKind, selectedPromptIds?: string[]): Promise<RunPreviewResult> {
  try {
    const raw = (await previewRunAction(orgId, projectId, kind, selectedPromptIds)) as unknown as Record<string, unknown>;
    if (raw.ok === false) {
      return { ok: false, code: String(raw.code ?? "error"), error: String(raw.error ?? FALLBACK_ERROR) };
    }
    return {
      ok: true,
      estCredits: asNumber(raw.estCredits) ?? 0,
      balance: asNumber(raw.balance ?? raw.creditsLeft),
      answers: asNumber(raw.jobs ?? raw.jobCount ?? raw.answers) ?? 0,
      engines: Array.isArray(raw.engines) ? raw.engines.filter((e): e is string => typeof e === "string") : [],
    };
  } catch (e) {
    console.error("run preview failed:", e);
    return { ok: false, code: "error", error: "We couldn't work out the cost right now. Please try again in a moment." };
  }
}

export async function beginRun(orgId: string, projectId: string, kind: RunKind, selectedPromptIds?: string[]): Promise<StartRunOutcome> {
  try {
    const raw = (await startRun(orgId, projectId, kind, selectedPromptIds)) as unknown as Record<string, unknown>;
    if (raw.ok === true && typeof raw.runId === "string") return { ok: true, runId: raw.runId };
    return { ok: false, code: String(raw.code ?? "error"), error: String(raw.error ?? FALLBACK_ERROR) };
  } catch (e) {
    console.error("start run failed:", e);
    return { ok: false, code: "error", error: FALLBACK_ERROR };
  }
}

export async function fetchProgress(orgId: string, projectId: string, runId: string): Promise<RunProgressView | null> {
  try {
    return normalizeProgress(await runProgress(orgId, projectId, runId));
  } catch (e) {
    console.error("run progress failed:", e);
    return null;
  }
}

export async function stopRun(orgId: string, projectId: string, runId: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const raw = (await cancelRunAction(orgId, projectId, runId)) as unknown as Record<string, unknown> | undefined;
    if (raw && raw.ok === false) return { ok: false, error: String(raw.error ?? "We couldn't stop this run. Please try again.") };
    return { ok: true };
  } catch (e) {
    console.error("cancel run failed:", e);
    return { ok: false, error: "We couldn't stop this run. Please try again." };
  }
}

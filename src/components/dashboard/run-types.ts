// Shared types and pure helpers for the run UI (dialog, progress, meter).
// Kept free of React and server imports so it is safe on both sides.

export type RunKind = "quick" | "standard" | "full" | "small";
export const SMALL_RUN_LIMIT = 10;
export const STALE_AFTER_DAYS = 7;

export type RunPromptOption = { id: string; text: string; isPriority: boolean; isActive: boolean };

/** What the run dialog and progress panel need to know about a brand, read on demand. */
export type RunPanelState = {
  activeRun: { id: string; kind: RunKind; status: string } | null;
  lastRunAt: string | null;
  plan: string;
  isTrial: boolean;
  trialExpired: boolean;
  trialDaysLeft: number | null;
  priorityCount: number;
  priorityLimit: number;
  prompts: RunPromptOption[];
};

export type RunPreviewResult =
  | { ok: true; estCredits: number; balance: number | null; answers: number; engines: string[] }
  | { ok: false; code: string; error: string };

export type StartRunOutcome =
  | { ok: true; runId: string }
  | { ok: false; code: string; error: string };

export type RunEngineView = { engineId: string; total: number; done: number; failed: number };

export type RunProgressView = {
  status: "queued" | "running" | "done" | "failed" | "cancelled";
  total: number;
  done: number;
  failed: number;
  creditsUsed: number;
  creditsReserved: number;
  error: string | null;
  /** Which assistants this run asks, with how far each one has got. */
  engines: RunEngineView[];
};

export type CreditsMeterData = {
  used: number;
  allowance: number;
  balance: number;
  isTrial: boolean;
  trialDaysLeft: number | null;
  resetsAt: string | null;
  /** Add-on credits still usable (they expire 12 months after purchase), and when the soonest batch expires. */
  addonRemaining?: number;
  addonExpiresAt?: string | null;
  /** False once a paid term has ended: no new allowance is issued until it is renewed. */
  termActive?: boolean | null;
};

export const RUN_EVENT_OPEN = "visibility-os:run-dialog";
export const RUN_EVENT_STARTED = "visibility-os:run-started";
export const RUN_EVENT_FINISHED = "visibility-os:run-finished";

function num(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

function pick(o: Record<string, unknown>, ...keys: string[]): unknown {
  for (const k of keys) if (o[k] !== undefined && o[k] !== null) return o[k];
  return undefined;
}

const STATUSES = ["queued", "running", "done", "failed", "cancelled"] as const;

/** Accepts camelCase or snake_case, nested under `progress` or not, so a small change in the engine's shape cannot break the panel. */
export function normalizeProgress(raw: unknown): RunProgressView | null {
  if (!raw || typeof raw !== "object") return null;
  const outer = raw as Record<string, unknown>;
  if (outer.ok === false) return null;
  const o = (typeof outer.progress === "object" && outer.progress ? outer.progress : typeof outer.run === "object" && outer.run ? outer.run : outer) as Record<string, unknown>;
  const status = String(pick(o, "status") ?? "");
  if (!(STATUSES as readonly string[]).includes(status)) return null;
  return {
    status: status as RunProgressView["status"],
    total: num(pick(o, "total", "totalJobs", "total_jobs", "jobs")) ?? 0,
    done: num(pick(o, "done", "doneJobs", "done_jobs", "completed")) ?? 0,
    failed: num(pick(o, "failed", "failedJobs", "failed_jobs")) ?? 0,
    creditsUsed: num(pick(o, "creditsUsed", "credits_used", "credits")) ?? 0,
    creditsReserved: num(pick(o, "creditsReserved", "credits_reserved", "estCredits")) ?? 0,
    error: typeof o.error === "string" ? o.error : null,
    engines: Array.isArray(o.engines)
      ? (o.engines as Record<string, unknown>[]).flatMap((e) =>
          e && typeof e.engineId === "string" ? [{ engineId: e.engineId, total: num(e.total) ?? 0, done: num(e.done) ?? 0, failed: num(e.failed) ?? 0 }] : [],
        )
      : [],
  };
}

export function isFinishedStatus(status: RunProgressView["status"]) {
  return status === "done" || status === "failed" || status === "cancelled";
}

export function formatCredits(n: number) {
  const r = Math.round(n * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

export function daysSince(iso: string | null, now = Date.now()): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.floor((now - t) / 86_400_000));
}

export function isStale(iso: string | null, now = Date.now()) {
  const d = daysSince(iso, now);
  return d === null || d > STALE_AFTER_DAYS;
}

export function relativeTime(iso: string | null, now = Date.now()): string {
  if (!iso) return "never";
  const ms = now - new Date(iso).getTime();
  if (!Number.isFinite(ms)) return "never";
  const min = Math.floor(ms / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} minute${min === 1 ? "" : "s"} ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d} day${d === 1 ? "" : "s"} ago`;
  const mo = Math.floor(d / 30);
  return `${mo} month${mo === 1 ? "" : "s"} ago`;
}

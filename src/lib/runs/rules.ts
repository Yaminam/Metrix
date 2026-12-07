import type { RunKind } from "./plan";

/** Pure run-start rules, kept free of I/O so they are easy to test. */
export const RUN_COOLDOWN_SECONDS = 60;
/** Credits an org may use per UTC day, as a share of its monthly grant. */
export const DAILY_CREDIT_SHARE = 0.4;

/**
 * Runtime cost ceiling. Credits are held up front from an estimate; if the real cost of the
 * answers received passes this many times the hold, the run stops handing out new jobs.
 * The customer is never charged more than what was held, so an overrun is our cost, not theirs.
 */
export const RUN_OVERRUN_FACTOR = 1.25;

const asNum = (v: unknown) => Number(v) || 0;

/** True once the real credits of a run pass the overrun ceiling. A run with nothing held has no ceiling. */
export function exceedsRunCeiling(actualCredits: unknown, reservedCredits: unknown): boolean {
  const reserved = asNum(reservedCredits);
  if (reserved <= 0) return false;
  return asNum(actualCredits) > reserved * RUN_OVERRUN_FACTOR + 1e-9;
}

/**
 * What a run is charged: the real credits (successful answers plus failed attempts that still cost us
 * provider money, see run_totals in 0084), but never more than what was held for it.
 */
export function chargeableCredits(actualCredits: unknown, reservedCredits: unknown): number {
  const actual = asNum(actualCredits);
  const reserved = asNum(reservedCredits);
  const charged = reserved > 0 ? Math.min(actual, reserved) : actual;
  return Math.round(charged * 100) / 100;
}

/** An active run with no sign of life for this long is treated as crashed, so it cannot lock the brand. */
export const STUCK_RUN_MINUTES = 45;

/**
 * Early stop on a run whose answers keep failing (a provider outage, or prompts an engine refuses).
 * Each failed attempt can still cost provider money, so after FAILURE_STOP_MIN_ATTEMPTS failed answers
 * the run stops if at least FAILURE_STOP_RATE of its attempted answers failed.
 */
export const FAILURE_STOP_MIN_ATTEMPTS = 6;
export const FAILURE_STOP_RATE = 0.6;

export function failureRateTooHigh(okAnswers: number, failedAnswers: number): boolean {
  const ok = Math.max(Number(okAnswers) || 0, 0);
  const failed = Math.max(Number(failedAnswers) || 0, 0);
  if (failed < FAILURE_STOP_MIN_ATTEMPTS) return false;
  return failed / (ok + failed) >= FAILURE_STOP_RATE - 1e-9;
}

/**
 * The plan's prompt limit is account-wide (0076: every brand on the billing account). After a downgrade
 * an account may hold more prompts than its plan covers; only the oldest active ones, up to the limit,
 * may run. Returns the ids allowed to run, or null when there is no limit.
 */
export function promptIdsWithinAccountLimit(rows: { id: string; created_at: string | null }[], maxPrompts: number | null | undefined): Set<string> | null {
  if (maxPrompts == null || maxPrompts < 0) return null;
  const oldestFirst = [...rows].sort((a, b) => String(a.created_at ?? "").localeCompare(String(b.created_at ?? "")) || String(a.id).localeCompare(String(b.id)));
  return new Set(oldestFirst.slice(0, maxPrompts).map((r) => r.id));
}

export function isRunStuck(run: { status: string; created_at: string; started_at?: string | null }, lastActivityAt: string | null | undefined, now = Date.now()): boolean {
  if (run.status !== "queued" && run.status !== "running") return false;
  const since = lastActivityAt ?? run.started_at ?? run.created_at;
  return now - new Date(since).getTime() >= STUCK_RUN_MINUTES * 60_000;
}

export type RunErrorCode =
  | "not_allowed"
  | "trial_expired"
  | "no_prompts"
  | "no_engines"
  | "insufficient_credits"
  | "run_in_progress"
  | "spend_paused"
  | "cooldown"
  | "engine_unavailable"
  | "daily_limit"
  | "suspended"
  | "over_plan_limit"
  | "billing_hold"
  | "failed";

export function isTrialExpired(plan: string, trialEndsAt: string | null | undefined, now = Date.now()): boolean {
  if (plan !== "trial" || !trialEndsAt) return false;
  return new Date(trialEndsAt).getTime() <= now;
}

/** Seconds still to wait after the brand's latest run, or 0 when a new run may start. */
export function cooldownRemainingSeconds(lastRunCreatedAt: string | null | undefined, now = Date.now()): number {
  if (!lastRunCreatedAt) return 0;
  const elapsed = (now - new Date(lastRunCreatedAt).getTime()) / 1000;
  return elapsed >= RUN_COOLDOWN_SECONDS ? 0 : Math.ceil(RUN_COOLDOWN_SECONDS - elapsed);
}

export function dailyCreditLimit(monthlyGrant: number): number {
  return Math.round(monthlyGrant * DAILY_CREDIT_SHARE * 100) / 100;
}

/**
 * True when starting a run that needs `estCredits` would push today's use past the daily limit.
 * The day's first run is always allowed (the balance still bounds it): on Pro and Advanced one Standard
 * run over every prompt costs more than 40% of the month. An allowance of 0 (Agency, credits granted per
 * deal by staff) has no daily limit.
 */
export function exceedsDailyLimit(usedToday: number, estCredits: number, monthlyGrant: number): boolean {
  if (monthlyGrant <= 0 || usedToday <= 0) return false;
  return usedToday + estCredits > dailyCreditLimit(monthlyGrant) + 1e-9;
}

/**
 * An org's first run is exempt from the daily limit (the balance still bounds it). Without this a
 * trial's default first run (5 prompts on ChatGPT, 9.5 credits) is refused by a daily limit of 8.
 * First = nothing active and nothing ever charged; runs that failed without a charge don't count.
 */
export function isFirstRun(rows: { status: string; credits_used: number | string | null }[]): boolean {
  return !rows.some((r) => r.status === "queued" || r.status === "running" || (Number(r.credits_used) || 0) > 0);
}

export function startOfUtcDay(now = new Date()): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
}

export type RunCreditRow = { status: string; credits_reserved: number | string | null; credits_used: number | string | null };
/** Credits a run counts for today: what is held while it is active, what was charged once it ended. */
export function creditsCountedToday(rows: RunCreditRow[]): number {
  const total = rows.reduce((sum, r) => {
    const active = r.status === "queued" || r.status === "running";
    return sum + (Number(active ? r.credits_reserved : r.credits_used) || 0);
  }, 0);
  return Math.round(total * 100) / 100;
}

export function isRunKind(v: unknown): v is RunKind {
  return v === "quick" || v === "standard" || v === "full" || v === "small";
}

/** Limits how many tasks run at once overall and per key (engine). Tasks not started by the deadline are returned. */
export async function runLimited<T>(
  items: T[],
  opts: { total: number; perKey: number; key: (item: T) => string; deadline?: number; now?: () => number },
  worker: (item: T) => Promise<void>,
): Promise<{ skipped: T[] }> {
  const queue = [...items];
  const skipped: T[] = [];
  const perKey = new Map<string, number>();
  let active = 0;
  const now = opts.now ?? Date.now;

  return new Promise((resolve) => {
    const pump = () => {
      while (active < opts.total && queue.length > 0) {
        if (opts.deadline !== undefined && now() >= opts.deadline) {
          skipped.push(...queue.splice(0));
          break;
        }
        const idx = queue.findIndex((it) => (perKey.get(opts.key(it)) ?? 0) < opts.perKey);
        if (idx === -1) break;
        const [item] = queue.splice(idx, 1);
        const k = opts.key(item);
        perKey.set(k, (perKey.get(k) ?? 0) + 1);
        active++;
        worker(item)
          .catch((err) => console.error("run task crashed:", err))
          .finally(() => {
            perKey.set(k, (perKey.get(k) ?? 1) - 1);
            active--;
            pump();
          });
      }
      if (active === 0 && queue.length === 0) resolve({ skipped });
    };
    pump();
  });
}

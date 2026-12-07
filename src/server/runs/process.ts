import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/server/supabase/service";
import { runCheck as defaultRunCheck, EngineConfigError, EngineApiError, type CheckLocale, type ModelTier } from "@/server/engines/run-check";
import { effectiveTier } from "@/lib/engines/model-tiers";
import { analyseAnswer as defaultAnalyse, persistAnalysis as defaultPersist } from "@/server/analysis";
import type { AnswerAnalysis } from "@/server/analysis";
import { costToCredits } from "@/lib/billing/credits";
import { evaluateSpend, readSpendState } from "@/lib/spend/guard";
import { maybeSendSpendAlerts } from "@/server/spend/alerts";
import { blockedEngineIds, ENGINE_UNAVAILABLE_MESSAGE, readBlockedProviders } from "@/server/spend/provider-budget";
import type { EngineId } from "@/config/engines";
import { kickWorker } from "./kick";
import { chargeableCredits, exceedsRunCeiling, failureRateTooHigh, runLimited } from "@/lib/runs/rules";
import { bumpUsage } from "@/lib/runs/usage";
import { recordRunChanges } from "./changes";
import { completeMeasurementsForRun } from "@/server/action-items/measure";

/** Jobs claimed per round, run at most TOTAL_CONCURRENCY at once and PER_ENGINE_CONCURRENCY per engine. */
export const CLAIM_BATCH = 10;
export const TOTAL_CONCURRENCY = 5;
export const PER_ENGINE_CONCURRENCY = 2;
/** A job that fails is tried once more before it is marked failed. */
export const MAX_JOB_ATTEMPTS = 2;

const ANSWER_FAILED = "We couldn't get an answer from this engine.";
/** Added to a failed answer whose cost includes an estimate (a provider call that failed after it was sent). */
const ESTIMATED_COST_NOTE = "The engine stopped responding after the question was sent. Its cost is estimated and you were not charged for it.";
const CEILING_MESSAGE = "This run reached its cost limit, so it was stopped early. You were charged no more than the credits held for it.";
const FAILURES_MESSAGE = "Too many answers in this run failed, so it was stopped early. You were charged no more than the credits held for it.";

/** A failed answer the provider still billed us for (for example an empty answer). */
class PaidFailure extends Error {
  constructor(
    message: string,
    readonly costUsd: number,
  ) {
    super(message);
  }
}

export type ProcessDeps = {
  db?: SupabaseClient;
  runCheck?: typeof defaultRunCheck;
  analyseAnswer?: typeof defaultAnalyse;
  persistAnalysis?: typeof defaultPersist;
  kick?: (runId: string) => Promise<boolean>;
  now?: () => number;
};

export type ProcessResult = {
  runId: string;
  status: "missing" | "queued" | "running" | "done" | "failed" | "cancelled";
  /** Jobs handled in this call (finished or failed). */
  processed: number;
  /** Jobs still waiting or in flight. */
  remaining: number;
  /** True when this call handed the rest of the run to a new worker request. */
  continued: boolean;
};

type ClaimedJob = { id: string; run_id: string; project_id: string; prompt_id: string; engine_id: EngineId; attempts: number; seq: number; failed_cost_usd?: number | string | null; failed_cost_estimated_usd?: number | string | null };
type RunRow = { id: string; project_id: string; org_id: string; status: string; created_at: string; kind: string; credits_reserved?: number | string | null };
type Totals = { pending: number; running: number; done: number; failed: number; ok_checks: number; credits: number; cost_usd: number; estimated_credits: number };

const isActive = (status: string) => status === "queued" || status === "running";

export async function readTotals(db: SupabaseClient, runId: string): Promise<Totals> {
  const { data, error } = await db.rpc("run_totals", { p_run: runId });
  if (error) throw new Error(`run_totals failed: ${error.message}`);
  const row = (Array.isArray(data) ? data[0] : data) ?? {};
  return {
    pending: Number(row.pending) || 0,
    running: Number(row.running) || 0,
    done: Number(row.done) || 0,
    failed: Number(row.failed) || 0,
    ok_checks: Number(row.ok_checks) || 0,
    credits: Number(row.credits) || 0,
    cost_usd: Number(row.cost_usd) || 0,
    estimated_credits: Number(row.estimated_credits) || 0,
  };
}

/**
 * Ends a run once nothing is pending or in flight: charges the real credits of the
 * successful answers plus what failed attempts really cost (never more than the hold). Estimated costs of
 * calls that failed on the provider's side (timeouts, 5xx) count toward the ceiling and spend cap but are
 * not charged to the customer,
 * releases the rest of the hold and sets the final status. Safe to call repeatedly and from several workers.
 */
export async function finalizeRun(db: SupabaseClient, runId: string, opts: { error?: string } = {}): Promise<boolean> {
  const totals = await readTotals(db, runId);
  if (totals.pending > 0 || totals.running > 0) return false;
  const { data: run } = await db.from("runs").select("id, org_id, status, error, credits_reserved").eq("id", runId).maybeSingle();
  if (!run) return false;

  const { error: settleErr } = await db.rpc("credits_settle", { p_org: run.org_id, p_run: runId, p_actual: chargeableCredits(Math.max(0, totals.credits - totals.estimated_credits), run.credits_reserved) });
  if (settleErr) {
    console.error("credits_settle failed:", settleErr.message);
    return false; // stays active so a later call retries the settlement
  }
  // Best effort, never blocks or fails a run: tell staff when spend crosses 50%, 80% or 100% of the cap.
  void maybeSendSpendAlerts(db).catch(() => null);

  const allFailed = totals.done === 0 && totals.failed > 0;
  const allFailedMessage =
    totals.credits > 0
      ? "We couldn't get answers from the engines. You were only charged for what the failed attempts cost."
      : "We couldn't get answers from the engines. Nothing was used from your credits.";
  const error = opts.error ?? (run.error as string | null) ?? (allFailed ? allFailedMessage : null);
  await db
    .from("runs")
    .update({ done_jobs: totals.done, failed_jobs: totals.failed, cost_usd: totals.cost_usd, finished_at: new Date().toISOString(), ...(error ? { error } : {}) })
    .eq("id", runId);
  if (isActive(run.status as string)) {
    const status = allFailed || (opts.error && totals.done === 0) ? "failed" : "done";
    await db.from("runs").update({ status }).eq("id", runId).in("status", ["queued", "running"]);
    // Best effort, never blocks or fails a run: compare with the previous run and alert on a big change.
    if (status === "done") void recordRunChanges(db, runId);
    // Re-measures for shipped actions wait on their run; completes them (or marks them skipped) now.
    void completeMeasurementsForRun(db, runId);
  }
  return true;
}

/** Stops a run early (suspension, spend guard): pending jobs are dropped, the rest of the run settles as usual. */
export async function abortRun(db: SupabaseClient, runId: string, message: string) {
  await db
    .from("check_jobs")
    .update({ status: "failed", error: message, finished_at: new Date().toISOString() })
    .eq("run_id", runId)
    .eq("status", "pending");
  await finalizeRun(db, runId, { error: message });
}

type Ctx = {
  orgId: string;
  plan: string;
  locale: CheckLocale;
  tierOverrides: Map<EngineId, ModelTier | null>;
  brandNames: string[];
  ownDomain: string | null;
  ownPaths: string[];
  aliasDomains: string[];
  competitors: string[];
  related: { name: string; relationship: string }[];
};

async function loadContext(db: SupabaseClient, run: RunRow): Promise<Ctx | null> {
  const [{ data: project }, { data: org }, { data: engines }, { data: competitors }, { data: related }, { data: aliases }] = await Promise.all([
    db.from("projects").select("brand_name, brand_aliases, domain, brand_paths, country, language, timezone").eq("id", run.project_id).maybeSingle(),
    db.from("orgs").select("plan, suspended_at").eq("id", run.org_id).maybeSingle(),
    db.from("project_engines").select("engine_id, model_tier").eq("project_id", run.project_id),
    db.from("competitors").select("name").eq("project_id", run.project_id),
    db.from("brand_related_entities").select("name, relationship").eq("project_id", run.project_id),
    db.from("project_domain_aliases").select("domain").eq("project_id", run.project_id),
  ]);
  if (!project || !org) return null;
  if (org.suspended_at) return null;
  return {
    orgId: run.org_id,
    plan: (org.plan as string) ?? "trial",
    locale: { country: project.country ?? "US", language: project.language ?? "en", timezone: project.timezone ?? "UTC" },
    tierOverrides: new Map((engines ?? []).map((e) => [e.engine_id as EngineId, (e.model_tier as ModelTier | null) ?? null])),
    brandNames: [project.brand_name, ...((project.brand_aliases as string[] | null) ?? [])].filter((n): n is string => Boolean(n && n.trim())),
    ownDomain: (project.domain as string | null) ?? null,
    ownPaths: (project.brand_paths as string[] | null) ?? [],
    aliasDomains: (aliases ?? []).map((a) => a.domain as string),
    competitors: (competitors ?? []).map((c) => c.name as string),
    related: (related ?? []).map((r) => ({ name: r.name as string, relationship: r.relationship as string })),
  };
}

type JobOutcome = { finished: boolean; requeued: boolean };
const DROPPED: JobOutcome = { finished: false, requeued: false };

/**
 * True while this worker still owns the job: the run is active and the job was not requeued, failed or
 * re-claimed by someone else (a stuck run is ended by force after its jobs are requeued). An answer that
 * arrives after that is not saved: the run may already be settled, so it would be an answer nobody paid for.
 */
async function stillClaimed(db: SupabaseClient, run: RunRow, job: ClaimedJob): Promise<boolean> {
  const [{ data: runNow }, { data: jobNow }] = await Promise.all([
    db.from("runs").select("status").eq("id", run.id).maybeSingle(),
    db.from("check_jobs").select("status, attempts").eq("id", job.id).maybeSingle(),
  ]);
  return Boolean(runNow && isActive(runNow.status as string) && jobNow && jobNow.status === "running" && Number(jobNow.attempts) === Number(job.attempts));
}

async function handleFailure(db: SupabaseClient, job: ClaimedJob, run: RunRow, ctx: Ctx, err: unknown): Promise<JobOutcome> {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`run ${run.id}: ${job.engine_id} answer failed (attempt ${job.attempts}):`, message);
  if (!(await stillClaimed(db, run, job))) return DROPPED;
  // What the failed attempts of this job really cost. It counts toward the run's charge (capped by the hold),
  // its cost ceiling and the day's use, so failing answers on purpose is not a way to use engines for free.
  // A call that failed before the provider reported usage (timeout, 5xx, dropped connection) carries an
  // estimate instead (see engines/failure-cost.ts). The estimate counts toward the ceiling and spend cap
  // only: an outage on the provider's side is not charged to the customer (finalizeRun subtracts it).
  const estimatedCost = !(err instanceof PaidFailure) && err instanceof EngineApiError ? err.estimatedCostUsd : 0;
  const attemptCost = err instanceof PaidFailure ? Math.max(Number(err.costUsd) || 0, 0) : estimatedCost;
  const failedCost = (Number(job.failed_cost_usd) || 0) + attemptCost;
  const failedEstimated = (Number(job.failed_cost_estimated_usd) || 0) + estimatedCost;
  const errorText = failedEstimated > 0 ? `${ANSWER_FAILED} ${ESTIMATED_COST_NOTE}` : ANSWER_FAILED;
  const costPatch = attemptCost > 0 ? { failed_cost_usd: failedCost, ...(estimatedCost > 0 ? { failed_cost_estimated_usd: failedEstimated } : {}) } : {};
  const permanent = err instanceof EngineConfigError || job.attempts >= MAX_JOB_ATTEMPTS;
  if (!permanent) {
    await db
      .from("check_jobs")
      .update({ status: "pending", locked_at: null, error: errorText, ...costPatch })
      .eq("id", job.id)
      .eq("status", "running");
    return { finished: false, requeued: true };
  }
  await db.from("checks").insert({
    prompt_id: job.prompt_id,
    engine_id: job.engine_id,
    status: "error",
    error_message: errorText,
    web_search: false,
    credits: costToCredits(Math.max(0, failedCost - failedEstimated)),
    cost_usd: failedCost,
    locale_country: ctx.locale.country,
    run_id: run.id,
    run_at: run.created_at,
    run_batch_id: run.id,
    completed_at: new Date().toISOString(),
  });
  await db
    .from("check_jobs")
    .update({ status: "failed", error: errorText, finished_at: new Date().toISOString(), ...costPatch })
    .eq("id", job.id)
    .eq("status", "running");
  return { finished: true, requeued: false };
}

async function processJob(db: SupabaseClient, deps: Required<Pick<ProcessDeps, "runCheck" | "analyseAnswer" | "persistAnalysis">>, run: RunRow, ctx: Ctx, job: ClaimedJob, promptText: string | undefined): Promise<JobOutcome> {
  if (!promptText) {
    await db.from("check_jobs").update({ status: "failed", error: "Prompt no longer exists.", finished_at: new Date().toISOString() }).eq("id", job.id);
    return { finished: true, requeued: false };
  }

  let result: Awaited<ReturnType<typeof defaultRunCheck>>;
  try {
    // A stored "upgraded" choice only applies while the current plan still allows it.
    const tier = effectiveTier(ctx.plan, ctx.tierOverrides.get(job.engine_id));
    result = await deps.runCheck(job.engine_id, promptText, tier, ctx.locale);
    if (!result.rawText || !result.rawText.trim()) throw new PaidFailure("empty answer", Number(result.costUsd) || 0);
  } catch (err) {
    return handleFailure(db, job, run, ctx, err);
  }

  // Analysis must never lose a paid answer: if it fails the check is still saved.
  let analysis: AnswerAnalysis | null = null;
  try {
    analysis = await deps.analyseAnswer({
      engineId: job.engine_id,
      rawText: result.rawText,
      citations: result.citations,
      own: { names: ctx.brandNames, domain: ctx.ownDomain, aliasesDomains: ctx.aliasDomains, paths: ctx.ownPaths },
      trackedCompetitors: ctx.competitors,
      related: ctx.related,
    });
  } catch (err) {
    console.error(`run ${run.id}: analysis failed for ${job.engine_id}:`, err instanceof Error ? err.message : err);
  }

  const engineCost = Number(result.costUsd) || 0;
  const analysisCost = analysis ? Number(analysis.costUsd) || 0 : 0;
  const totalCost = engineCost + analysisCost;

  if (!(await stillClaimed(db, run, job))) {
    console.error(`run ${run.id}: ${job.engine_id} answer arrived after the job was taken back; not saved.`);
    return DROPPED;
  }

  const { data: check, error: insertErr } = await db
    .from("checks")
    .insert({
      prompt_id: job.prompt_id,
      engine_id: job.engine_id,
      status: "success",
      cost_usd: totalCost,
      raw_response: { text: result.rawText, citations: result.citations },
      locale_country: ctx.locale.country,
      run_id: run.id,
      run_at: run.created_at,
      run_batch_id: run.id,
      completed_at: new Date().toISOString(),
      web_search: result.webSearchUsed ?? false,
      model: result.model ?? null,
      search_queries: result.searchQueries ?? [],
      tokens_in: result.tokensIn ?? null,
      tokens_out: result.tokensOut ?? null,
      search_cost_usd: result.searchCostUsd ?? 0,
      analysis_cost_usd: analysisCost,
      credits: costToCredits(totalCost),
    })
    .select("id")
    .single();
  if (insertErr || !check) return handleFailure(db, job, run, ctx, new PaidFailure(`saving answer failed: ${insertErr?.message}`, totalCost));

  if (analysis) {
    try {
      await deps.persistAnalysis({ supabase: db, checkId: check.id as string, projectId: run.project_id, analysis, citations: result.citations });
    } catch (err) {
      console.error(`run ${run.id}: saving analysis failed for check ${check.id}:`, err instanceof Error ? err.message : err);
    }
  }

  await db.from("check_jobs").update({ status: "done", check_id: check.id, error: null, finished_at: new Date().toISOString() }).eq("id", job.id).eq("status", "running");
  return { finished: true, requeued: false };
}

/**
 * Works through a run's pending jobs until none are left or `budgetMs` is used up.
 * If work remains it hands over to a new /api/runs/worker request (no timers involved).
 */
export async function processRun(runId: string, opts: { budgetMs: number }, deps: ProcessDeps = {}): Promise<ProcessResult> {
  const db = deps.db ?? createServiceClient();
  const now = deps.now ?? Date.now;
  const deadline = now() + opts.budgetMs;
  const kick = deps.kick ?? kickWorker;
  const fns = { runCheck: deps.runCheck ?? defaultRunCheck, analyseAnswer: deps.analyseAnswer ?? defaultAnalyse, persistAnalysis: deps.persistAnalysis ?? defaultPersist };

  const { data: run } = await db.from("runs").select("id, project_id, org_id, status, created_at, kind, credits_reserved").eq("id", runId).maybeSingle();
  if (!run) return { runId, status: "missing", processed: 0, remaining: 0, continued: false };
  const runRow = run as RunRow;

  if (!isActive(runRow.status)) {
    if (runRow.status === "cancelled") await finalizeRun(db, runId);
    const t = await readTotals(db, runId);
    return { runId, status: runRow.status as ProcessResult["status"], processed: 0, remaining: t.pending + t.running, continued: false };
  }

  const ctx = await loadContext(db, runRow);
  if (!ctx) {
    await abortRun(db, runId, "This organisation is suspended, so the run was stopped. Nothing further was used from your credits.");
    return { runId, status: "failed", processed: 0, remaining: 0, continued: false };
  }

  await db.from("runs").update({ status: "running", started_at: new Date().toISOString() }).eq("id", runId).eq("status", "queued");

  const promptText = new Map<string, string>();
  let processed = 0;
  const stopMessage = "Runs are temporarily paused on our side, so this run was stopped. You were only charged for the answers already received.";

  while (now() < deadline) {
    const { data: fresh } = await db.from("runs").select("status").eq("id", runId).maybeSingle();
    if (!fresh || !isActive(fresh.status as string)) break;

    const spend = evaluateSpend(await readSpendState(db));
    if (!spend.ok) {
      await abortRun(db, runId, stopMessage);
      break;
    }

    // A provider whose prepaid budget is used up: drop that engine's pending jobs (no charge), keep the rest running.
    const blockedEngines = blockedEngineIds(await readBlockedProviders(db, now()));
    if (blockedEngines.length > 0) {
      await db
        .from("check_jobs")
        .update({ status: "failed", error: ENGINE_UNAVAILABLE_MESSAGE, finished_at: new Date().toISOString() })
        .eq("run_id", runId)
        .eq("status", "pending")
        .in("engine_id", blockedEngines);
    }

    const { data: claimedRaw, error: claimErr } = await db.rpc("claim_check_jobs", { p_run: runId, p_limit: CLAIM_BATCH });
    if (claimErr) {
      console.error(`run ${runId}: claim failed:`, claimErr.message);
      break;
    }
    const claimed = ((claimedRaw ?? []) as ClaimedJob[]).sort((a, b) => a.seq - b.seq);
    if (claimed.length === 0) break;

    const missing = [...new Set(claimed.map((j) => j.prompt_id).filter((id) => !promptText.has(id)))];
    if (missing.length > 0) {
      const { data: rows } = await db.from("prompts").select("id, text").in("id", missing);
      for (const r of rows ?? []) promptText.set(r.id as string, r.text as string);
    }

    let billable = 0;
    // Set once the run's real cost passes its ceiling: jobs not started yet are handed back, not run.
    let halted = false;
    const notStarted: ClaimedJob[] = [];
    const { skipped } = await runLimited(
      claimed,
      { total: TOTAL_CONCURRENCY, perKey: PER_ENGINE_CONCURRENCY, key: (j) => j.engine_id, deadline, now },
      async (job) => {
        if (halted) {
          notStarted.push(job);
          return;
        }
        const outcome = await processJob(db, fns, runRow, ctx, job, promptText.get(job.prompt_id));
        if (outcome.finished) {
          processed++;
          billable++;
        }
        // Ceiling per answer, not only per batch: one oversized answer must not let the rest of the batch run on.
        if ((outcome.finished || outcome.requeued) && !halted) {
          const t = await readTotals(db, runId);
          if (exceedsRunCeiling(t.credits, runRow.credits_reserved)) halted = true;
        }
      },
    );
    // Claimed but never started because the budget ran out or the ceiling was hit: give them back untouched.
    for (const job of [...skipped, ...notStarted]) {
      await db.from("check_jobs").update({ status: "pending", locked_at: null, attempts: Math.max(job.attempts - 1, 0) }).eq("id", job.id);
    }

    await bumpUsage(db, ctx.orgId, billable);
    const t = await readTotals(db, runId);
    await db.from("runs").update({ done_jobs: t.done, failed_jobs: t.failed, cost_usd: t.cost_usd }).eq("id", runId);

    // Runtime cost ceiling: real cost has run well past what was held, so stop handing out work.
    if (halted || exceedsRunCeiling(t.credits, runRow.credits_reserved)) {
      await abortRun(db, runId, CEILING_MESSAGE);
      break;
    }
    // Most answers failing (outage, or prompts an engine refuses): stop rather than keep paying for failures.
    const { data: failedChecks } = await db.from("checks").select("id").eq("run_id", runId).eq("status", "error");
    if (failureRateTooHigh(t.ok_checks, (failedChecks ?? []).length)) {
      await abortRun(db, runId, FAILURES_MESSAGE);
      break;
    }
  }

  const totals = await readTotals(db, runId);
  const { data: after } = await db.from("runs").select("status").eq("id", runId).maybeSingle();
  let status = (after?.status ?? runRow.status) as ProcessResult["status"];

  if (totals.pending === 0 && totals.running === 0) {
    await finalizeRun(db, runId);
    const { data: final } = await db.from("runs").select("status").eq("id", runId).maybeSingle();
    status = (final?.status ?? status) as ProcessResult["status"];
    return { runId, status, processed, remaining: 0, continued: false };
  }

  let continued = false;
  if (totals.pending > 0 && isActive(status)) continued = await kick(runId);
  return { runId, status, processed, remaining: totals.pending + totals.running, continued };
}

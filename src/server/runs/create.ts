import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/server/supabase/server";
import { createServiceClient } from "@/server/supabase/service";
import { TRIAL_ENGINE_IDS, type EngineId } from "@/config/engines";
import { effectiveTier } from "@/lib/engines/model-tiers";
import { evaluateSpend, readSpendState } from "@/lib/spend/guard";
import { PROVIDER_ENV_KEY, allowedEngines, providerForEngine, readBlockedProviders, unconfiguredProviders } from "@/server/spend/provider-budget";
import { TRIAL_LIMITED_MESSAGE } from "@/server/billing/trial-guard";
import { planRun, type RunKind, type RunPlan } from "@/lib/runs/plan";
import { abortRun } from "./process";
import { billingAccountOrgIds } from "@/lib/runs/pool";
import {
  cooldownRemainingSeconds,
  creditsCountedToday,
  dailyCreditLimit,
  exceedsDailyLimit,
  isRunKind,
  isFirstRun,
  isRunStuck,
  isTrialExpired,
  promptIdsWithinAccountLimit,
  startOfUtcDay,
  type RunErrorCode,
} from "@/lib/runs/rules";

export type RunFailure = { ok: false; code: RunErrorCode; error: string };
export type RunTrigger = "manual" | "remeasure";
/** `userId` is null for runs no person started (re-measures). */
export type CreateRunInput = PreviewRunInput & { userId: string | null; trigger?: RunTrigger };
export type CreateRunResult =
  | { ok: true; runId: string; estCredits: number; jobs: number; promptCount: number; engines: EngineId[] }
  | RunFailure;
export type PreviewRunInput = { projectId: string; kind: RunKind; selectedPromptIds?: string[]; onlyPromptIds?: string[]; onlyEngineIds?: string[] };
export type PreviewRunResult =
  | { ok: true; estCredits: number; balance: number; jobs: number; promptCount: number; engines: EngineId[] }
  | (RunFailure & { estCredits?: number; balance?: number; jobs?: number });

/** Injectable for tests. `rls` is the caller's session client, `db` the service-role client, `env` defaults to process.env. */
export type RunDeps = { rls?: SupabaseClient; db?: SupabaseClient; env?: Record<string, string | undefined> };

const TRY_AGAIN = "Please try again in a few minutes.";
const fail = (code: RunErrorCode, error: string): RunFailure => ({ ok: false, code, error });
const num = (v: unknown) => Number(v) || 0;

type Prepared = {
  orgId: string;
  plan: RunPlan;
  balance: number;
  db: SupabaseClient;
  /** Credits the account may use today, enforced again by credits_reserve under its lock. Null: no daily limit. */
  dailyLimit: number | null;
};

const BILLING_HOLD_MESSAGE = "Billing for this account is on hold, so new runs are paused. Please contact support.";
const dailyLimitMessage = (limit: number) => `You've reached today's run limit for your plan (${limit} credits a day). Try again tomorrow, or start a smaller run.`;

type ActiveRun = { id: string; status: string; created_at: string; started_at?: string | null };

/** Ends active runs that have been silent for STUCK_RUN_MINUTES. Returns how many were freed. */
async function releaseStuckRuns(db: SupabaseClient, runs: ActiveRun[]): Promise<number> {
  let freed = 0;
  for (const run of runs) {
    try {
      const { data: jobs } = await db.from("check_jobs").select("finished_at, locked_at").eq("run_id", run.id).order("finished_at", { ascending: false, nullsFirst: false }).limit(50);
      const times = (jobs ?? []).flatMap((j) => [j.finished_at as string | null, j.locked_at as string | null]).filter((t): t is string => Boolean(t));
      const last = times.length ? times.reduce((a, b) => (new Date(a) > new Date(b) ? a : b)) : null;
      if (!isRunStuck({ status: run.status, created_at: run.created_at, started_at: run.started_at }, last)) continue;
      await db.rpc("requeue_stale_check_jobs", { p_minutes: 10 });
      await abortRun(db, run.id, "This run stopped responding, so it was ended. You were only charged for the answers already received.");
      const { data: after } = await db.from("runs").select("status").eq("id", run.id).maybeSingle();
      if (after && after.status !== "queued" && after.status !== "running") freed++;
    } catch (err) {
      console.error("releaseStuckRuns failed:", err instanceof Error ? err.message : err);
    }
  }
  return freed;
}

/** Every rule that must hold before a run may start. No writes. */
async function prepare(input: PreviewRunInput, deps: RunDeps, opts: { checkCooldown: boolean }): Promise<Prepared | RunFailure> {
  if (!isRunKind(input.kind)) return fail("failed", "That run type is not available.");
  const rls = deps.rls ?? (await createClient());
  const db = deps.db ?? createServiceClient();

  // RLS decides membership: a project the caller cannot see simply is not returned.
  const { data: project } = await rls.from("projects").select("id, org_id").eq("id", input.projectId).maybeSingle();
  if (!project) return fail("not_allowed", "You don't have access to this brand.");
  const orgId = project.org_id as string;

  const { data: org } = await db.from("orgs").select("plan, suspended_at, trial_ends_at, trial_credits_blocked, billing_account_id").eq("id", orgId).maybeSingle();
  if (!org) return fail("not_allowed", "You don't have access to this brand.");
  if (org.suspended_at) return fail("suspended", "This organisation is suspended. Contact support to resume runs.");
  const plan = (org.plan as string) ?? "trial";
  if (isTrialExpired(plan, org.trial_ends_at as string | null)) {
    return fail("trial_expired", "Your free trial has ended. Choose a plan to keep running checks.");
  }
  // A payment problem (chargeback, failed renewal) puts the account on hold. credits_reserve refuses it
  // too, so this is only the early, friendly answer.
  if (org.billing_account_id) {
    const { data: account } = await db.from("billing_accounts").select("billing_hold").eq("id", org.billing_account_id).maybeSingle();
    if (account?.billing_hold === true) return fail("billing_hold", BILLING_HOLD_MESSAGE);
  }

  const [{ data: limits }, { data: promptRows }, { data: engineRows }] = await Promise.all([
    db.from("plan_limits").select("max_projects, max_prompts, max_engines_per_project, allowed_engines, credits_per_month").eq("plan", plan).maybeSingle(),
    db.from("prompts").select("id, is_priority").eq("project_id", input.projectId).eq("is_active", true).order("created_at", { ascending: true }),
    db.from("project_engines").select("engine_id, enabled_at").eq("project_id", input.projectId).order("enabled_at", { ascending: true }),
  ]);

  // After a downgrade the account may still hold more brands than its plan covers. Only the oldest ones,
  // up to the plan's brand limit (counted across every workspace on the billing account), may run.
  const maxBrands = limits?.max_projects as number | null | undefined;
  if (maxBrands != null && maxBrands > 0 && org.billing_account_id) {
    const { data: accountOrgs } = await db.from("orgs").select("id").eq("billing_account_id", org.billing_account_id);
    const orgIds = (accountOrgs ?? []).map((o) => o.id as string);
    const { data: accountBrands } = orgIds.length
      ? await db.from("projects").select("id, created_at").in("org_id", orgIds)
      : { data: [] as { id: string; created_at: string }[] };
    const oldestFirst = [...(accountBrands ?? [])].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)) || String(a.id).localeCompare(String(b.id)));
    const position = oldestFirst.findIndex((b) => b.id === input.projectId);
    if (position >= maxBrands) {
      return fail(
        "over_plan_limit",
        `Your plan covers ${maxBrands} brand${maxBrands === 1 ? "" : "s"}, and this one is over the limit. Upgrade your plan, or delete a brand you no longer track, to run checks here.`,
      );
    }
  }

  const poolOrgs = await billingAccountOrgIds(db, orgId, org.billing_account_id as string | null | undefined);
  const narrowed = input.onlyPromptIds ? (promptRows ?? []).filter((p) => input.onlyPromptIds!.includes(p.id as string)) : promptRows ?? [];
  // The prompt limit covers every brand on the account, not each brand: after a downgrade only the oldest
  // active prompts across the account, up to the limit, may run (the same rule as brands above).
  const maxPrompts = limits?.max_prompts as number | null | undefined;
  let withinLimit: Set<string> | null = null;
  if (maxPrompts != null) {
    const { data: accountProjects } = await db.from("projects").select("id").in("org_id", poolOrgs);
    const projectIds = [...new Set([input.projectId, ...(accountProjects ?? []).map((p) => p.id as string)])];
    const { data: accountPrompts } = await db.from("prompts").select("id, created_at").in("project_id", projectIds).eq("is_active", true);
    withinLimit = promptIdsWithinAccountLimit((accountPrompts ?? []) as { id: string; created_at: string | null }[], maxPrompts);
  }
  const prompts = (withinLimit ? narrowed.filter((p) => withinLimit.has(p.id as string)) : narrowed).slice(0, maxPrompts ?? undefined);
  if (prompts.length === 0) return fail("no_prompts", "This brand has no active prompts yet. Add one from the Prompts page.");

  const allowed = limits?.allowed_engines as string[] | null | undefined;
  const enabledEngines = (engineRows ?? [])
    .filter((e) => !allowed || allowed.includes(e.engine_id as string))
    // A free trial only ever asks ChatGPT, whatever the plan row or an older engine selection says.
    .filter((e) => plan !== "trial" || TRIAL_ENGINE_IDS.includes(e.engine_id as EngineId))
    .filter((e) => !input.onlyEngineIds || input.onlyEngineIds.includes(e.engine_id as string))
    .slice(0, (limits?.max_engines_per_project as number | null) ?? undefined)
    .map((e) => e.engine_id as EngineId);
  if (enabledEngines.length === 0) {
    return fail("no_engines", plan === "trial" ? "ChatGPT isn't enabled for this brand yet. Enable it from the LLMs page." : "No engines are enabled for this brand yet. Enable one from the LLMs page.");
  }
  // An engine whose API key is not set on this server would fail every answer, so it is left out up front.
  // The customer gets a neutral message; the missing variable is only logged for whoever runs the server.
  const missing = unconfiguredProviders(deps.env ?? process.env);
  const configured = allowedEngines(enabledEngines, missing);
  if (configured.length < enabledEngines.length) {
    const vars = enabledEngines.filter((e) => !configured.includes(e)).map((e) => PROVIDER_ENV_KEY[providerForEngine(e)!]);
    console.error(`run preflight: engine API key not set (${vars.join(", ")}); those engines are skipped.`);
  }
  if (configured.length === 0) {
    return fail("engine_unavailable", "The AI engines for this brand aren't set up on this server yet. Nothing was run and no credits were used.");
  }
  // An engine whose provider budget is used up is left out of the run instead of failing it.
  const engines = allowedEngines(configured, await readBlockedProviders(db));
  if (engines.length === 0) return fail("engine_unavailable", "The engines enabled for this brand are temporarily unavailable. Nothing was used from your credits. Please try again later.");

  // One active run per brand, and a short pause between runs.
  const { data: recent } = await db
    .from("runs")
    .select("id, status, created_at, started_at")
    .eq("project_id", input.projectId)
    .order("created_at", { ascending: false })
    .limit(5);
  const activeRuns = (recent ?? []).filter((r) => r.status === "queued" || r.status === "running");
  if (activeRuns.length > 0) {
    // A crashed run must not lock the brand forever: end it if it has shown no sign of life.
    const freed = await releaseStuckRuns(db, activeRuns as ActiveRun[]);
    if (freed < activeRuns.length) {
      return fail("run_in_progress", "A run is already in progress for this brand. Wait for it to finish or cancel it first.");
    }
  }
  if (opts.checkCooldown) {
    const wait = cooldownRemainingSeconds(recent?.[0]?.created_at as string | undefined);
    if (wait > 0) return fail("cooldown", `Please wait ${wait} second${wait === 1 ? "" : "s"} before starting another run for this brand.`);
  }

  const spend = evaluateSpend(await readSpendState(db), input.kind);
  if (!spend.ok) {
    return fail(
      "spend_paused",
      spend.reason === "soft_cap"
        ? "Full runs are temporarily unavailable. You can still start a quick, standard or small run."
        : "New runs are temporarily paused on our side. Nothing was used from your credits. Please try again later.",
    );
  }

  const runPlan = planRun({
    kind: input.kind,
    prompts: prompts.map((p) => ({ id: p.id as string, isPriority: Boolean(p.is_priority) })),
    engines,
    selectedPromptIds: input.selectedPromptIds,
    // A brand's first run asks every engine it has enabled; later runs follow the run type.
    allEngines: (recent ?? []).length === 0,
    tier: effectiveTier(plan),
  });
  if (runPlan.jobs.length === 0) {
    if (input.kind === "quick") return fail("no_prompts", "Mark at least one prompt as a priority prompt to use a quick run.");
    if (input.kind === "small") return fail("no_prompts", "Choose at least one prompt for this run.");
    return fail("engine_unavailable", "This run type needs ChatGPT or Perplexity enabled for the brand. Enable one from the LLMs page.");
  }

  const { data: balanceRaw } = await db.rpc("credits_ensure_grant", { p_org: orgId });
  const balance = num(balanceRaw);

  // A trial that was refused its free credits (one per person) gets a clear, neutral message.
  if (plan === "trial" && org.trial_credits_blocked === true && balance < runPlan.estCredits) {
    return fail("insufficient_credits", TRIAL_LIMITED_MESSAGE);
  }

  // Daily guard: today's use may not exceed 40% of the monthly grant. The account's first run is exempt.
  // Trials are exempt too: their grant is a one-off 20 credits (already the cap), and 40% of it is
  // less than one Standard run, the only run a trial can start.
  // The grant is shared by every workspace on the billing account (0076), so the day's use is too.
  const monthly = num(limits?.credits_per_month);
  const [{ data: todayRuns }, { data: pastRuns }] = await Promise.all([
    db.from("runs").select("status, credits_reserved, credits_used").in("org_id", poolOrgs).gte("created_at", startOfUtcDay()),
    db.from("runs").select("status, credits_used").in("org_id", poolOrgs).limit(50),
  ]);
  const usedToday = creditsCountedToday((todayRuns ?? []) as never);
  if (plan !== "trial" && !isFirstRun((pastRuns ?? []) as never) && exceedsDailyLimit(usedToday, runPlan.estCredits, monthly)) {
    return {
      ...fail("daily_limit", dailyLimitMessage(dailyCreditLimit(monthly))),
    };
  }

  return { orgId, plan: runPlan, balance, db, dailyLimit: plan === "trial" ? null : dailyCreditLimit(monthly) };
}

const isFailure = (v: Prepared | RunFailure): v is RunFailure => "ok" in v;

/** Side-effect-free estimate for the "Run" dialog. */
export async function previewRun(input: PreviewRunInput, deps: RunDeps = {}): Promise<PreviewRunResult> {
  try {
    const p = await prepare(input, deps, { checkCooldown: false });
    if (isFailure(p)) return p;
    const base = { estCredits: p.plan.estCredits, balance: p.balance, jobs: p.plan.jobs.length, promptCount: p.plan.promptCount, engines: p.plan.engines };
    if (p.balance < p.plan.estCredits) {
      return { ...fail("insufficient_credits", `This run needs about ${p.plan.estCredits} credits and you have ${p.balance}.`), ...base };
    }
    return { ok: true, ...base };
  } catch (err) {
    console.error("previewRun failed:", err);
    return fail("failed", `We couldn't work out the cost of this run. ${TRY_AGAIN}`);
  }
}

/** Validates, records the run and its jobs, and holds the credits. Processing is started separately. */
export async function createRun(input: CreateRunInput, deps: RunDeps = {}): Promise<CreateRunResult> {
  try {
    const p = await prepare(input, deps, { checkCooldown: true });
    if (isFailure(p)) return p;
    const { db, orgId, plan } = p;

    const { data: run, error: runErr } = await db
      .from("runs")
      .insert({ project_id: input.projectId, org_id: orgId, created_by: input.userId, kind: input.kind, status: "queued", total_jobs: plan.jobs.length, trigger: input.trigger ?? "manual" })
      .select("id")
      .single();
    if (runErr || !run) {
      // The partial unique index turns a double click into "already running".
      if (runErr?.code === "23505") return fail("run_in_progress", "A run is already in progress for this brand. Wait for it to finish or cancel it first.");
      console.error("createRun: insert run failed:", runErr?.message);
      return fail("failed", `We couldn't start this run. ${TRY_AGAIN}`);
    }
    const runId = run.id as string;

    const rows = plan.jobs.map((j) => ({ run_id: runId, project_id: input.projectId, prompt_id: j.promptId, engine_id: j.engineId }));
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await db.from("check_jobs").insert(rows.slice(i, i + 500));
      if (error) {
        console.error("createRun: insert jobs failed:", error.message);
        await db.from("runs").delete().eq("id", runId);
        return fail("failed", `We couldn't start this run. ${TRY_AGAIN}`);
      }
    }

    // The daily limit (and its first-run exemption) is checked again inside credits_reserve, under the
    // account's credit lock, so two runs started at once on different brands cannot both slip past it.
    const { data: reserved, error: reserveErr } = await db.rpc("credits_reserve", { p_org: orgId, p_run: runId, p_credits: plan.estCredits, p_daily_limit: p.dailyLimit });
    if (reserveErr || reserved !== true) {
      await db.from("runs").delete().eq("id", runId);
      if (reserveErr) {
        if (/daily_limit/.test(reserveErr.message ?? "")) return fail("daily_limit", dailyLimitMessage(p.dailyLimit ?? 0));
        if (/billing_hold/.test(reserveErr.message ?? "")) return fail("billing_hold", BILLING_HOLD_MESSAGE);
        console.error("createRun: credits_reserve failed:", reserveErr.message);
        return fail("failed", `We couldn't start this run. ${TRY_AGAIN}`);
      }
      return fail("insufficient_credits", `This run needs about ${plan.estCredits} credits and you have ${p.balance}. Add credits or choose a smaller run.`);
    }

    return { ok: true, runId, estCredits: plan.estCredits, jobs: plan.jobs.length, promptCount: plan.promptCount, engines: plan.engines };
  } catch (err) {
    console.error("createRun failed:", err);
    return fail("failed", `We couldn't start this run. ${TRY_AGAIN}`);
  }
}

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { processRun } from "@/server/runs/process";
import { createRun } from "@/server/runs/create";
import { failureRateTooHigh, promptIdsWithinAccountLimit, FAILURE_STOP_MIN_ATTEMPTS } from "@/lib/runs/rules";
import { effectiveTier } from "@/lib/engines/model-tiers";
import { clampPromptText, MAX_CHECK_PROMPT_CHARS } from "@/server/engines/run-check";
import { llmBlockReason } from "@/server/auth/action-guards";
import { isFreemailDomain } from "@/config/disposable-domains";
import { costToCredits } from "@/lib/billing/credits";
import { makeWorld, standardRpcs, type Row } from "./runs-fake-db";

describe("pure rules", () => {
  it("caps prompt text sent to an engine", () => {
    expect(clampPromptText("  short  ")).toBe("short");
    expect(clampPromptText("x".repeat(5000))).toHaveLength(MAX_CHECK_PROMPT_CHARS);
  });

  it("runs the fast models on every plan while plan models are off", () => {
    for (const plan of ["trial", "starter", "pro", "advanced", "agency"]) expect(effectiveTier(plan, "upgraded")).toBe("cheap");
  });

  it("with plan models on, runs the plan's tier and ignores any stored per-brand override", () => {
    process.env.PLAN_MODEL_TIERS = "on";
    expect(effectiveTier("pro", "upgraded")).toBe("upgraded");
    expect(effectiveTier("advanced", "upgraded")).toBe("latest");
    expect(effectiveTier("starter", "upgraded")).toBe("cheap");
    expect(effectiveTier("trial", "upgraded")).toBe("cheap");
    expect(effectiveTier("pro", "cheap")).toBe("upgraded");
    expect(effectiveTier("pro", null)).toBe("upgraded");
    expect(effectiveTier("agency", null)).toBe("latest");
    delete process.env.PLAN_MODEL_TIERS;
  });

  it("stops a run only once enough answers failed, at a high rate", () => {
    expect(failureRateTooHigh(0, FAILURE_STOP_MIN_ATTEMPTS - 1)).toBe(false);
    expect(failureRateTooHigh(0, FAILURE_STOP_MIN_ATTEMPTS)).toBe(true);
    expect(failureRateTooHigh(10, 6)).toBe(false);
    expect(failureRateTooHigh(4, 6)).toBe(true);
  });

  it("keeps the oldest prompts across the account up to the plan's limit", () => {
    const rows = [
      { id: "c", created_at: "2026-03-01" },
      { id: "a", created_at: "2026-01-01" },
      { id: "b", created_at: "2026-02-01" },
    ];
    expect([...promptIdsWithinAccountLimit(rows, 2)!]).toEqual(["a", "b"]);
    expect(promptIdsWithinAccountLimit(rows, null)).toBeNull();
  });

  it("refuses AI features for ended, refused, held or suspended orgs", () => {
    const now = Date.parse("2026-10-01T00:00:00Z");
    expect(llmBlockReason({ plan: "starter" }, now)).toBeNull();
    expect(llmBlockReason({ plan: "trial", trial_ends_at: "2026-10-05T00:00:00Z", trial_credits_blocked: false }, now)).toBeNull();
    expect(llmBlockReason({ plan: "trial", trial_ends_at: "2026-09-30T00:00:00Z" }, now)).toBe("trial_expired");
    expect(llmBlockReason({ plan: "trial", trial_credits_blocked: true }, now)).toBe("trial_blocked");
    // A paid workspace that started as a blocked trial is not held back by the old flag.
    expect(llmBlockReason({ plan: "pro", trial_credits_blocked: true }, now)).toBeNull();
    expect(llmBlockReason({ plan: "pro", billing_hold: true }, now)).toBe("billing_hold");
    expect(llmBlockReason({ plan: "pro", suspended_at: "2026-09-01" }, now)).toBe("suspended");
  });

  it("knows public mailbox providers", () => {
    expect(isFreemailDomain("Gmail.com")).toBe(true);
    expect(isFreemailDomain("acme.in")).toBe(false);
  });
});

const RUN = "run-1";
const P = "proj-1";
const ORG = "org-1";

function runWorld(jobs: { prompt: string; engine: string }[], over: { org?: Row; engines?: Row[] } = {}) {
  const { rpcs, ledger } = standardRpcs({ balance: 50 });
  ledger.reserved.set(RUN, 50);
  const { world, db } = makeWorld(
    {
      runs: [{ id: RUN, project_id: P, org_id: ORG, status: "queued", kind: "standard", created_at: "2026-09-26T10:00:00Z", credits_reserved: 50, credits_used: 0, total_jobs: jobs.length }],
      check_jobs: jobs.map((j, i) => ({ id: `j${i}`, run_id: RUN, project_id: P, prompt_id: j.prompt, engine_id: j.engine, status: "pending", attempts: 0, seq: i + 1 })),
      prompts: [...new Set(jobs.map((j) => j.prompt))].map((id) => ({ id, text: `text ${id}` })),
      projects: [{ id: P, brand_name: "Acme", brand_aliases: [], domain: "acme.com", country: "US", language: "en", timezone: "UTC" }],
      orgs: [{ id: ORG, plan: "starter", suspended_at: null, ...over.org }],
      project_engines: over.engines ?? [],
      competitors: [],
      brand_related_entities: [],
      project_domain_aliases: [],
      checks: [],
      usage_counters: [],
      app_settings: [{ key: "spend", value: { monthly_cap_usd: 150, paused: false } }],
    },
    rpcs,
  );
  return { world, db, ledger };
}
const okResult = (cost = 0.016) => ({ rawText: "answer", citations: [], costUsd: cost, searchCostUsd: 0, searchQueries: [], webSearchUsed: true, model: "m", tokensIn: 10, tokensOut: 20 });
const noAnalysis = async () => {
  throw new Error("skip");
};
const quiet = () => vi.spyOn(console, "error").mockImplementation(() => {});

describe("processRun hardening", () => {
  afterEach(() => vi.restoreAllMocks());

  it("charges what an empty (but billed) answer cost, on every attempt", async () => {
    const t = runWorld([{ prompt: "a", engine: "chatgpt" }]);
    quiet();
    const runCheck = vi.fn(async () => ({ ...okResult(0.05), rawText: "  " }));
    await processRun(RUN, { budgetMs: 60_000 }, { db: t.db, runCheck: runCheck as never, analyseAnswer: noAnalysis, persistAnalysis: vi.fn(), kick: async () => true });
    expect(runCheck).toHaveBeenCalledTimes(2);
    const failed = t.world.tables.checks.find((c) => c.status === "error");
    expect(failed).toMatchObject({ cost_usd: 0.1, credits: costToCredits(0.1) });
    expect(t.world.tables.check_jobs[0]).toMatchObject({ status: "failed", failed_cost_usd: 0.1 });
    expect(t.world.calls.find((c) => c.rpc === "credits_settle")?.args.p_actual).toBeCloseTo(10);
    expect(t.world.tables.runs[0].error).not.toMatch(/nothing was used/i);
  });

  it("runs a downgraded brand's stored upgraded tier on the cheap model", async () => {
    const t = runWorld([{ prompt: "a", engine: "chatgpt" }], { engines: [{ project_id: P, engine_id: "chatgpt", model_tier: "upgraded" }] });
    const runCheck = vi.fn(async () => okResult());
    await processRun(RUN, { budgetMs: 60_000 }, { db: t.db, runCheck: runCheck as never, analyseAnswer: noAnalysis, persistAnalysis: vi.fn(), kick: async () => true });
    expect((runCheck.mock.calls[0] as unknown[])[2]).toBe("cheap");

    // Pro runs the fast models too while plan models are off; with them on it runs its own tier.
    const pro = runWorld([{ prompt: "a", engine: "chatgpt" }], { org: { plan: "pro" }, engines: [{ project_id: P, engine_id: "chatgpt", model_tier: "upgraded" }] });
    const proCheck = vi.fn(async () => okResult());
    await processRun(RUN, { budgetMs: 60_000 }, { db: pro.db, runCheck: proCheck as never, analyseAnswer: noAnalysis, persistAnalysis: vi.fn(), kick: async () => true });
    expect((proCheck.mock.calls[0] as unknown[])[2]).toBe("cheap");

    process.env.PLAN_MODEL_TIERS = "on";
    try {
      const proOn = runWorld([{ prompt: "a", engine: "chatgpt" }], { org: { plan: "pro" }, engines: [{ project_id: P, engine_id: "chatgpt", model_tier: "upgraded" }] });
      const proOnCheck = vi.fn(async () => okResult());
      await processRun(RUN, { budgetMs: 60_000 }, { db: proOn.db, runCheck: proOnCheck as never, analyseAnswer: noAnalysis, persistAnalysis: vi.fn(), kick: async () => true });
      expect((proOnCheck.mock.calls[0] as unknown[])[2]).toBe("upgraded");
    } finally {
      delete process.env.PLAN_MODEL_TIERS;
    }
  });

  it("does not save an answer that arrives after the run was ended and settled", async () => {
    const t = runWorld([{ prompt: "a", engine: "chatgpt" }]);
    quiet();
    const runCheck = vi.fn(async () => {
      // Meanwhile the run is ended by force (stuck-run release): the job is failed and the run settled.
      Object.assign(t.world.tables.check_jobs[0], { status: "failed" });
      Object.assign(t.world.tables.runs[0], { status: "failed" });
      return okResult(0.5);
    });
    await processRun(RUN, { budgetMs: 60_000 }, { db: t.db, runCheck: runCheck as never, analyseAnswer: noAnalysis, persistAnalysis: vi.fn(), kick: async () => true });
    expect(t.world.tables.checks).toHaveLength(0);
    expect(t.world.tables.check_jobs[0].status).toBe("failed");
  });

  it("stops a run early when most answers fail", async () => {
    const jobs = Array.from({ length: 30 }, (_, i) => ({ prompt: `p${i}`, engine: ["chatgpt", "perplexity", "claude", "gemini", "grok"][i % 5] }));
    const t = runWorld(jobs);
    quiet();
    const runCheck = vi.fn(async () => {
      throw new Error("provider down");
    });
    const r = await processRun(RUN, { budgetMs: 60_000 }, { db: t.db, runCheck: runCheck as never, analyseAnswer: noAnalysis, persistAnalysis: vi.fn(), kick: async () => true });
    expect(r.status).toBe("failed");
    expect(t.world.tables.runs[0].error).toMatch(/too many answers/i);
    // Far fewer than 30 jobs x 2 attempts were tried.
    expect(runCheck.mock.calls.length).toBeLessThan(40);
  });
});

describe("createRun hardening", () => {
  beforeEach(() => {
    for (const k of ["OPENAI_API_KEY", "ANTHROPIC_API_KEY", "GOOGLE_API_KEY", "PERPLEXITY_API_KEY", "XAI_API_KEY"]) vi.stubEnv(k, "test-key");
  });
  afterEach(() => vi.unstubAllEnvs());

  function setup(over: { limits?: Row; extraPrompts?: Row[]; account?: Row } = {}) {
    const { rpcs, ledger } = standardRpcs({ balance: 490 });
    const { world, db } = makeWorld(
      {
        projects: [
          { id: P, org_id: ORG, created_at: "2026-02-01" },
          { id: "proj-old", org_id: ORG, created_at: "2026-01-01" },
        ],
        orgs: [{ id: ORG, plan: "starter", suspended_at: null, trial_ends_at: null, billing_account_id: "acc-1" }],
        billing_accounts: [{ id: "acc-1", plan: "starter", billing_hold: false, ...over.account }],
        plan_limits: [{ plan: "starter", max_prompts: 50, max_projects: 5, max_engines_per_project: 5, allowed_engines: null, credits_per_month: 490, ...over.limits }],
        prompts: [
          ...Array.from({ length: 3 }, (_, i) => ({ id: `pr${i}`, project_id: P, is_active: true, is_priority: false, created_at: `2026-02-0${i + 1}` })),
          ...(over.extraPrompts ?? []),
        ],
        project_engines: [{ project_id: P, engine_id: "chatgpt", enabled_at: "2026-01-01" }],
        runs: [],
        check_jobs: [],
        app_settings: [{ key: "spend", value: { monthly_cap_usd: 150, paused: false } }],
      },
      rpcs,
    );
    const rls = makeWorld({ projects: [{ id: P, org_id: ORG }] }).db;
    return { world, db, rls, ledger };
  }
  const input = { projectId: P, userId: "u1", kind: "standard" as const };

  it("applies the prompt limit across the account, not per brand", async () => {
    // Plan allows 4 prompts; an older brand on the account already holds 3 of them.
    const older = Array.from({ length: 3 }, (_, i) => ({ id: `old${i}`, project_id: "proj-old", is_active: true, is_priority: false, created_at: `2026-01-0${i + 1}` }));
    const t = setup({ limits: { max_prompts: 4 }, extraPrompts: older });
    expect(await createRun(input, { db: t.db, rls: t.rls })).toMatchObject({ ok: true, jobs: 1, promptCount: 1 });
  });

  it("refuses an account on a billing hold", async () => {
    const t = setup({ account: { billing_hold: true } });
    expect(await createRun(input, { db: t.db, rls: t.rls })).toMatchObject({ ok: false, code: "billing_hold" });
    expect(t.world.tables.runs).toHaveLength(0);
  });

  it("passes the daily limit to credits_reserve and maps its refusal", async () => {
    const t = setup();
    t.world.rpcs.credits_reserve = () => {
      throw new Error("daily_limit: today's run limit for this plan is 196 credits");
    };
    const r = await createRun(input, { db: t.db, rls: t.rls });
    expect(r).toMatchObject({ ok: false, code: "daily_limit" });
    expect(t.world.calls.find((c) => c.rpc === "credits_reserve")?.args.p_daily_limit).toBe(196);
    expect(t.world.tables.runs).toHaveLength(0);
  });
});

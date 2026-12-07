import { describe, expect, it, vi } from "vitest";
import { processRun } from "@/server/runs/process";
import { cancelRun, getRunProgress } from "@/server/runs/progress";
import { sweepStaleRuns } from "@/server/runs/sweep";
import { costToCredits } from "@/lib/billing/credits";
import { makeWorld, standardRpcs, type Row } from "./runs-fake-db";

const RUN = "run-1";
const P = "proj-1";
const ORG = "org-1";

function setup(jobs: { prompt: string; engine: string }[], over: { org?: Row; spend?: Row } = {}) {
  const { rpcs, ledger } = standardRpcs({ balance: 50 });
  ledger.reserved.set(RUN, 50);
  const { world, db } = makeWorld(
    {
      runs: [{ id: RUN, project_id: P, org_id: ORG, status: "queued", kind: "standard", created_at: "2026-09-26T10:00:00Z", credits_reserved: 50, credits_used: 0, total_jobs: jobs.length }],
      check_jobs: jobs.map((j, i) => ({ id: `j${i}`, run_id: RUN, project_id: P, prompt_id: j.prompt, engine_id: j.engine, status: "pending", attempts: 0, seq: i + 1 })),
      prompts: [...new Set(jobs.map((j) => j.prompt))].map((id) => ({ id, text: `text ${id}` })),
      projects: [{ id: P, brand_name: "Acme", brand_aliases: ["Acme Inc"], domain: "acme.com", country: "US", language: "en", timezone: "UTC" }],
      orgs: [{ id: ORG, plan: "starter", suspended_at: null, ...over.org }],
      project_engines: [],
      competitors: [],
      brand_related_entities: [],
      project_domain_aliases: [],
      checks: [],
      usage_counters: [],
      app_settings: [{ key: "spend", value: over.spend ?? { monthly_cap_usd: 150, paused: false } }],
    },
    rpcs,
  );
  return { world, db, ledger };
}
const okResult = (cost = 0.016) => ({ rawText: "answer", citations: [], costUsd: cost, searchCostUsd: 0.01, searchQueries: ["q"], webSearchUsed: true, model: "m", tokensIn: 10, tokensOut: 20 });
const noAnalysis = async () => {
  throw new Error("analyseAnswer is not implemented yet");
};

describe("processRun", () => {
  it("claims in order, saves a check per job even if analysis throws, and settles real credits", async () => {
    const t = setup([
      { prompt: "a", engine: "chatgpt" },
      { prompt: "a", engine: "perplexity" },
      { prompt: "b", engine: "chatgpt" },
    ]);
    const order: string[] = [];
    const runCheck = vi.fn(async (engine: string, prompt: string) => {
      order.push(`${engine}:${prompt}`);
      return okResult(0.016);
    });
    const kick = vi.fn(async () => true);
    const r = await processRun(RUN, { budgetMs: 60_000 }, { db: t.db, runCheck: runCheck as never, analyseAnswer: noAnalysis, persistAnalysis: vi.fn(), kick });

    expect(order).toEqual(["chatgpt:text a", "perplexity:text a", "chatgpt:text b"]);
    expect(r).toMatchObject({ status: "done", processed: 3, remaining: 0, continued: false });
    expect(kick).not.toHaveBeenCalled();
    const checks = t.world.tables.checks;
    expect(checks).toHaveLength(3);
    expect(checks[0]).toMatchObject({ run_id: RUN, status: "success", web_search: true, model: "m", search_queries: ["q"], tokens_in: 10, tokens_out: 20, search_cost_usd: 0.01, analysis_cost_usd: 0, cost_usd: 0.016, credits: costToCredits(0.016), run_batch_id: RUN });
    const settle = t.world.calls.find((c) => c.rpc === "credits_settle");
    expect(settle?.args.p_actual).toBeCloseTo(3 * costToCredits(0.016));
    expect(t.world.tables.runs[0]).toMatchObject({ status: "done", done_jobs: 3, failed_jobs: 0 });
    expect(t.ledger.balance).toBeCloseTo(100 - 3 * 1.6);
    expect(t.world.tables.usage_counters[0]).toMatchObject({ org_id: ORG, checks_used: 3 });
  });

  it("adds analysis cost to the check and the credits, and persists the analysis", async () => {
    const t = setup([{ prompt: "a", engine: "chatgpt" }]);
    const persist = vi.fn(async () => {});
    await processRun(RUN, { budgetMs: 60_000 }, {
      db: t.db,
      runCheck: (async () => okResult(0.016)) as never,
      analyseAnswer: (async () => ({ costUsd: 0.004, brands: [], sources: [] })) as never,
      persistAnalysis: persist as never,
      kick: async () => true,
    });
    expect(t.world.tables.checks[0]).toMatchObject({ analysis_cost_usd: 0.004, credits: 2 });
    expect(persist).toHaveBeenCalledTimes(1);
    expect(t.world.calls.find((c) => c.rpc === "credits_settle")?.args.p_actual).toBe(2);
  });

  it("failed answers cost nothing: retried once, then failed with a customer-safe message", async () => {
    const t = setup([
      { prompt: "a", engine: "chatgpt" },
      { prompt: "b", engine: "chatgpt" },
    ]);
    const runCheck = vi.fn(async (_e: string, prompt: string) => {
      if (prompt === "text b") throw new Error("OpenAI 500 secret sk-123");
      return okResult(0.02);
    });
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await processRun(RUN, { budgetMs: 60_000 }, { db: t.db, runCheck: runCheck as never, analyseAnswer: noAnalysis, persistAnalysis: vi.fn(), kick: async () => true });
    spy.mockRestore();

    expect(runCheck.mock.calls.filter((c) => c[1] === "text b")).toHaveLength(2);
    expect(r.status).toBe("done");
    const failed = t.world.tables.checks.find((c) => c.status === "error");
    expect(failed).toMatchObject({ credits: 0, cost_usd: 0 });
    expect(failed?.error_message).not.toMatch(/openai|sk-|500/i);
    expect(t.world.calls.find((c) => c.rpc === "credits_settle")?.args.p_actual).toBe(2);
    expect(t.world.tables.runs[0]).toMatchObject({ done_jobs: 1, failed_jobs: 1 });
  });

  it("a run where every answer fails is failed and settles zero credits", async () => {
    const t = setup([{ prompt: "a", engine: "chatgpt" }]);
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await processRun(RUN, { budgetMs: 60_000 }, { db: t.db, runCheck: (async () => { throw new Error("down"); }) as never, analyseAnswer: noAnalysis, persistAnalysis: vi.fn(), kick: async () => true });
    spy.mockRestore();
    expect(r.status).toBe("failed");
    expect(t.world.calls.find((c) => c.rpc === "credits_settle")?.args.p_actual).toBe(0);
    expect(t.ledger.balance).toBe(100);
  });

  it("runs at most 5 jobs at once and 2 per engine", async () => {
    const engines = ["chatgpt", "perplexity", "claude", "gemini", "grok"];
    const jobs = Array.from({ length: 30 }, (_, i) => ({ prompt: `p${i}`, engine: engines[i % engines.length] }));
    const t = setup(jobs);
    let active = 0;
    let maxActive = 0;
    const per: Record<string, number> = {};
    const maxPer: Record<string, number> = {};
    const runCheck = async (engine: string) => {
      active++;
      per[engine] = (per[engine] ?? 0) + 1;
      maxActive = Math.max(maxActive, active);
      maxPer[engine] = Math.max(maxPer[engine] ?? 0, per[engine]);
      await new Promise((r) => setTimeout(r, 4));
      active--;
      per[engine]--;
      return okResult();
    };
    const r = await processRun(RUN, { budgetMs: 60_000 }, { db: t.db, runCheck: runCheck as never, analyseAnswer: noAnalysis, persistAnalysis: vi.fn(), kick: async () => true });
    expect(r.processed).toBe(30);
    expect(maxActive).toBeLessThanOrEqual(5);
    expect(maxActive).toBeGreaterThan(1);
    for (const e of engines) expect(maxPer[e]).toBeLessThanOrEqual(2);
  });

  it("stops at the budget, leaves the rest pending and re-invokes the worker", async () => {
    const jobs = Array.from({ length: 25 }, (_, i) => ({ prompt: `p${i}`, engine: "chatgpt" }));
    const t = setup(jobs);
    let clock = 0;
    const kick = vi.fn(async () => true);
    const r = await processRun(RUN, { budgetMs: 10 }, {
      db: t.db,
      now: () => clock,
      runCheck: (async () => {
        clock += 4;
        return okResult();
      }) as never,
      analyseAnswer: noAnalysis,
      persistAnalysis: vi.fn(),
      kick,
    });
    expect(r.continued).toBe(true);
    expect(kick).toHaveBeenCalledWith(RUN);
    expect(r.remaining).toBeGreaterThan(0);
    expect(r.status).toBe("running");
    expect(t.world.calls.some((c) => c.rpc === "credits_settle")).toBe(false);
    // Nothing is left stuck in "running": unstarted claims went back to pending.
    expect(t.world.tables.check_jobs.filter((j) => j.status === "running")).toHaveLength(0);
    expect(t.world.tables.check_jobs.filter((j) => j.status === "done").length + t.world.tables.check_jobs.filter((j) => j.status === "pending").length).toBe(25);
  });

  it("does not run for suspended orgs and spends nothing", async () => {
    const t = setup([{ prompt: "a", engine: "chatgpt" }], { org: { suspended_at: "2026-09-01" } });
    const runCheck = vi.fn();
    const r = await processRun(RUN, { budgetMs: 60_000 }, { db: t.db, runCheck: runCheck as never, analyseAnswer: noAnalysis, persistAnalysis: vi.fn(), kick: async () => true });
    expect(runCheck).not.toHaveBeenCalled();
    expect(r.status).toBe("failed");
    expect(t.ledger.balance).toBe(100);
  });

  it("stops mid-run when spend gets paused", async () => {
    const t = setup([{ prompt: "a", engine: "chatgpt" }], { spend: { monthly_cap_usd: 150, paused: true } });
    const runCheck = vi.fn();
    const r = await processRun(RUN, { budgetMs: 60_000 }, { db: t.db, runCheck: runCheck as never, analyseAnswer: noAnalysis, persistAnalysis: vi.fn(), kick: async () => true });
    expect(runCheck).not.toHaveBeenCalled();
    expect(r.status).toBe("failed");
    expect(t.world.tables.runs[0].error).toMatch(/paused/i);
  });
});

describe("cancel, progress and sweep", () => {
  it("cancelling drops waiting jobs and settles what was already answered", async () => {
    const t = setup([
      { prompt: "a", engine: "chatgpt" },
      { prompt: "b", engine: "chatgpt" },
    ]);
    // First job already answered.
    Object.assign(t.world.tables.check_jobs[0], { status: "done" });
    t.world.tables.checks.push({ id: "c1", run_id: RUN, status: "success", credits: 1.6, cost_usd: 0.016 });
    expect(await cancelRun(RUN, { db: t.db })).toEqual({ ok: true });
    expect(t.world.tables.runs[0].status).toBe("cancelled");
    expect(t.world.tables.check_jobs[1].status).toBe("failed");
    expect(t.world.calls.find((c) => c.rpc === "credits_settle")?.args.p_actual).toBe(1.6);
    expect(await cancelRun(RUN, { db: t.db })).toMatchObject({ ok: false });
    // A worker arriving late does nothing.
    const runCheck = vi.fn();
    await processRun(RUN, { budgetMs: 1000 }, { db: t.db, runCheck: runCheck as never, kick: async () => true });
    expect(runCheck).not.toHaveBeenCalled();
  });

  it("reports progress and flags a stalled run", async () => {
    const t = setup([
      { prompt: "a", engine: "chatgpt" },
      { prompt: "b", engine: "chatgpt" },
    ]);
    Object.assign(t.world.tables.check_jobs[0], { status: "done", finished_at: "2026-09-26T10:00:05Z" });
    const p = await getRunProgress(RUN, { db: t.db, now: () => Date.parse("2026-09-26T10:05:00Z") });
    expect(p).toMatchObject({ totalJobs: 2, doneJobs: 1, pendingJobs: 1, percent: 50, stalled: true });
    const fresh = await getRunProgress(RUN, { db: t.db, now: () => Date.parse("2026-09-26T10:00:10Z") });
    expect(fresh?.stalled).toBe(false);
  });

  it("progress reports each engine's share of the run", async () => {
    const t = setup([
      { prompt: "a", engine: "chatgpt" },
      { prompt: "b", engine: "chatgpt" },
      { prompt: "a", engine: "perplexity" },
    ]);
    Object.assign(t.world.tables.check_jobs[0], { status: "done" });
    Object.assign(t.world.tables.check_jobs[2], { status: "failed" });
    const p = await getRunProgress(RUN, { db: t.db });
    expect(p?.engines).toEqual(
      expect.arrayContaining([
        { engineId: "chatgpt", total: 2, done: 1, failed: 0 },
        { engineId: "perplexity", total: 1, done: 0, failed: 1 },
      ]),
    );
  });

  it("the sweeper asks the database to requeue stale jobs and lists runs without a worker", async () => {
    const t = setup([{ prompt: "a", engine: "chatgpt" }]);
    t.world.rpcs.requeue_stale_check_jobs = () => 2;
    const r = await sweepStaleRuns({ db: t.db });
    expect(t.world.calls.find((c) => c.rpc === "requeue_stale_check_jobs")?.args.p_minutes).toBe(10);
    expect(r.requeued).toBe(2);
    expect(r.resume).toEqual([RUN]);
  });
});

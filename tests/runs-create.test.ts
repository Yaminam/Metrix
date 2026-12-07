import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRun, previewRun } from "@/server/runs/create";
import { makeWorld, standardRpcs, type Row } from "./runs-fake-db";

// Engines are left out of a run when their API key is not set, so these tests run with every key present.
beforeEach(() => {
  for (const k of ["OPENAI_API_KEY", "ANTHROPIC_API_KEY", "GOOGLE_API_KEY", "PERPLEXITY_API_KEY", "XAI_API_KEY"]) vi.stubEnv(k, "test-key");
});
afterEach(() => {
  vi.unstubAllEnvs();
});

const P = "proj-1";
const ORG = "org-1";

function setup(over: { later?: boolean; plan?: string; org?: Row; prompts?: number; engines?: string[]; runs?: Row[]; spend?: Row; balance?: number; limits?: Row; visible?: boolean } = {}) {
  const plan = over.plan ?? "starter";
  const { rpcs, ledger } = standardRpcs({ balance: over.balance ?? 490 });
  const spentRows: Row[] = [];
  rpcs.provider_spend = () => spentRows;
  const { world, db } = makeWorld(
    {
      projects: [{ id: P, org_id: ORG }],
      orgs: [{ id: ORG, plan, suspended_at: null, trial_ends_at: null, ...over.org }],
      plan_limits: [{ plan, max_prompts: 50, max_engines_per_project: 5, allowed_engines: null, credits_per_month: 490, ...over.limits }],
      prompts: Array.from({ length: over.prompts ?? 3 }, (_, i) => ({ id: `pr${i}`, project_id: P, is_active: true, is_priority: i === 0, created_at: `2026-01-0${i + 1}` })),
      project_engines: (over.engines ?? ["chatgpt", "perplexity", "claude"]).map((e, i) => ({ project_id: P, engine_id: e, enabled_at: `2026-01-0${i + 1}` })),
      // `later` adds an earlier run on this brand: a brand's very first run asks every engine, later runs follow the run type.
      runs: [...(over.later ? [{ id: "prev", project_id: P, org_id: ORG, status: "done", created_at: new Date(Date.now() - 2 * 3600_000).toISOString(), credits_reserved: 0, credits_used: 0 }] : []), ...(over.runs ?? [])],
      check_jobs: [],
      app_settings: [{ key: "spend", value: over.spend ?? { monthly_cap_usd: 150, paused: false } }],
    },
    rpcs,
  );
  const rls = makeWorld({ projects: over.visible === false ? [] : [{ id: P, org_id: ORG }] }).db;
  return { world, db, rls, ledger, spentRows };
}
const input = { projectId: P, userId: "u1", kind: "standard" as const };
const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

describe("createRun", () => {
  it("creates a run, its jobs and reserves the estimate", async () => {
    const t = setup({ later: true });
    const r = await createRun(input, { db: t.db, rls: t.rls });
    expect(r).toMatchObject({ ok: true, jobs: 6, estCredits: 9.6 });
    expect(t.world.tables.runs).toHaveLength(2);
    expect(t.world.tables.runs[1]).toMatchObject({ status: "queued", total_jobs: 6, created_by: "u1", credits_reserved: 9.6 });
    expect(t.world.tables.check_jobs).toHaveLength(6);
    expect(t.ledger.balance).toBeCloseTo(490 - 9.6);
  });

  it("refuses callers who are not members (RLS returns no project)", async () => {
    const t = setup({ visible: false });
    expect(await createRun(input, { db: t.db, rls: t.rls })).toMatchObject({ ok: false, code: "not_allowed" });
    expect(t.world.tables.runs).toHaveLength(0);
  });

  it("refuses suspended orgs", async () => {
    const t = setup({ org: { suspended_at: "2026-01-01" } });
    expect(await createRun(input, { db: t.db, rls: t.rls })).toMatchObject({ ok: false, code: "suspended" });
  });

  it("refuses an expired trial but allows a live one", async () => {
    const expired = setup({ plan: "trial", org: { trial_ends_at: minutesAgo(5) }, balance: 20 });
    expect(await createRun(input, { db: expired.db, rls: expired.rls })).toMatchObject({ ok: false, code: "trial_expired" });
    const live = setup({ plan: "trial", org: { trial_ends_at: new Date(Date.now() + 86_400_000).toISOString() }, balance: 20, prompts: 2, engines: ["chatgpt"], limits: { credits_per_month: 20, max_prompts: 5, max_engines_per_project: 1, allowed_engines: ["chatgpt"] } });
    expect(await createRun(input, { db: live.db, rls: live.rls })).toMatchObject({ ok: true });
  });

  it("a free trial only ever asks ChatGPT, even if the plan row or the brand's engines say otherwise", async () => {
    const t = setup({
      plan: "trial",
      balance: 20,
      prompts: 2,
      engines: ["perplexity", "gemini", "chatgpt"],
      limits: { credits_per_month: 20, max_prompts: 5, max_engines_per_project: 3, allowed_engines: null },
    });
    const r = await previewRun(input, { db: t.db, rls: t.rls });
    expect(r).toMatchObject({ ok: true, engines: ["chatgpt"], jobs: 2 });
  });

  it("after a downgrade, only the oldest brands up to the plan's limit may run (counted across the account)", async () => {
    const overLimit = () => {
      const t = setup({ org: { billing_account_id: "acc-1" }, limits: { max_projects: 1 } });
      // An older brand in a second workspace on the same billing account.
      t.world.tables.orgs.push({ id: "org-2", plan: "starter", suspended_at: null, trial_ends_at: null, billing_account_id: "acc-1" });
      t.world.tables.projects[0].created_at = "2026-02-01";
      t.world.tables.projects.push({ id: "proj-old", org_id: "org-2", created_at: "2026-01-01" });
      return t;
    };
    const t = overLimit();
    expect(await createRun(input, { db: t.db, rls: t.rls })).toMatchObject({ ok: false, code: "over_plan_limit" });
    expect(t.world.tables.runs).toHaveLength(0);

    const roomy = overLimit();
    roomy.world.tables.plan_limits[0].max_projects = 2;
    expect(await createRun(input, { db: roomy.db, rls: roomy.rls })).toMatchObject({ ok: true });
  });

  it("needs an active prompt and an allowed engine", async () => {
    expect(await createRun(input, { ...(({ db, rls }) => ({ db, rls }))(setup({ prompts: 0 })) })).toMatchObject({ code: "no_prompts" });
    const t = setup({ plan: "trial", engines: ["claude"], limits: { allowed_engines: ["chatgpt"] } });
    expect(await createRun(input, { db: t.db, rls: t.rls })).toMatchObject({ code: "no_engines" });
  });

  it("standard with only non-base engines is engine_unavailable", async () => {
    const t = setup({ later: true, engines: ["claude"] });
    expect(await createRun(input, { db: t.db, rls: t.rls })).toMatchObject({ code: "engine_unavailable" });
  });

  it("a brand's first run asks every enabled engine, later runs only ChatGPT and Perplexity", async () => {
    const first = setup({ engines: ["chatgpt", "perplexity", "claude", "gemini", "grok"] });
    expect(await previewRun({ projectId: P, kind: "standard" }, { db: first.db, rls: first.rls })).toMatchObject({ ok: true, jobs: 15, engines: expect.arrayContaining(["claude", "gemini", "grok"]) });
    const later = setup({ later: true, engines: ["chatgpt", "perplexity", "claude", "gemini", "grok"] });
    expect(await previewRun({ projectId: P, kind: "standard" }, { db: later.db, rls: later.rls })).toMatchObject({ ok: true, jobs: 6, engines: ["chatgpt", "perplexity"] });
  });

  it("caps prompts to the plan and engines to the allowed list", async () => {
    const t = setup({ prompts: 5, limits: { max_prompts: 2, allowed_engines: ["chatgpt"] } });
    const r = await createRun(input, { db: t.db, rls: t.rls });
    expect(r).toMatchObject({ ok: true, jobs: 2 });
  });

  it("allows one active run per brand, also when two clicks race", async () => {
    const t = setup({ runs: [{ id: "old", project_id: P, org_id: ORG, status: "running", created_at: minutesAgo(30), credits_reserved: 5, credits_used: 0 }] });
    expect(await createRun(input, { db: t.db, rls: t.rls })).toMatchObject({ code: "run_in_progress" });

    const race = setup();
    const [a, b] = await Promise.all([createRun(input, { db: race.db, rls: race.rls }), createRun(input, { db: race.db, rls: race.rls })]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    expect([a, b].find((x) => !x.ok)).toMatchObject({ code: "run_in_progress" });
  });

  it("enforces a 60 second cooldown after the previous run", async () => {
    const soon = setup({ runs: [{ id: "old", project_id: P, org_id: ORG, status: "done", created_at: new Date(Date.now() - 20_000).toISOString(), credits_reserved: 0, credits_used: 1 }] });
    expect(await createRun(input, { db: soon.db, rls: soon.rls })).toMatchObject({ ok: false, code: "cooldown" });
    const later = setup({ runs: [{ id: "old", project_id: P, org_id: ORG, status: "done", created_at: new Date(Date.now() - 61_000).toISOString(), credits_reserved: 0, credits_used: 1 }] });
    expect(await createRun(input, { db: later.db, rls: later.rls })).toMatchObject({ ok: true });
  });

  it("blocks when spend is paused or over the cap, and full runs at 90%", async () => {
    const paused = setup({ spend: { monthly_cap_usd: 150, paused: true } });
    expect(await createRun(input, { db: paused.db, rls: paused.rls })).toMatchObject({ ok: false, code: "spend_paused" });

    const over = setup();
    over.spentRows.push({ engine_id: "chatgpt", cost_usd: 150 });
    expect(await createRun(input, { db: over.db, rls: over.rls })).toMatchObject({ code: "spend_paused" });

    const near = setup();
    near.spentRows.push({ engine_id: "chatgpt", cost_usd: 140 });
    expect(await createRun({ ...input, kind: "full" }, { db: near.db, rls: near.rls })).toMatchObject({ code: "spend_paused" });
    const near2 = setup();
    near2.spentRows.push({ engine_id: "chatgpt", cost_usd: 140 });
    expect(await createRun(input, { db: near2.db, rls: near2.rls })).toMatchObject({ ok: true });
  });

  it("stops a org from using more than 40% of its monthly grant in a day", async () => {
    // starter: grant 490, limit 196. Already used 190 today by a finished run.
    const today = new Date().toISOString();
    const t = setup({ later: true, runs: [{ id: "old", project_id: "other", org_id: ORG, status: "done", created_at: today, credits_reserved: 0, credits_used: 190 }] });
    expect(await createRun(input, { db: t.db, rls: t.rls })).toMatchObject({ ok: false, code: "daily_limit" });
    const fine = setup({ later: true, runs: [{ id: "old", project_id: "other", org_id: ORG, status: "done", created_at: today, credits_reserved: 0, credits_used: 180 }] });
    expect(await createRun(input, { db: fine.db, rls: fine.rls })).toMatchObject({ ok: true });
  });

  it("counts the day's use across every workspace on the billing account", async () => {
    // One credit pool per account (0076): 190 used today in another workspace of the same account.
    const today = new Date().toISOString();
    const usedElsewhere = { id: "old", project_id: "other", org_id: "org-2", status: "done", created_at: today, credits_reserved: 0, credits_used: 190 };
    const shared = setup({ org: { billing_account_id: "acc-1" }, runs: [usedElsewhere] });
    shared.world.tables.orgs.push({ id: "org-2", plan: "starter", billing_account_id: "acc-1" });
    expect(await createRun(input, { db: shared.db, rls: shared.rls })).toMatchObject({ ok: false, code: "daily_limit" });

    // Someone else's account never counts.
    const other = setup({ org: { billing_account_id: "acc-1" }, runs: [usedElsewhere] });
    other.world.tables.orgs.push({ id: "org-2", plan: "starter", billing_account_id: "acc-2" });
    expect(await createRun(input, { db: other.db, rls: other.rls })).toMatchObject({ ok: true });
  });

  it("lets an org's first run past the daily limit, but not later ones", async () => {
    // A paid plan with a small grant (20, limit 8): Standard on 5 prompts x ChatGPT = 9.5 credits.
    const small = { plan: "starter", balance: 20, prompts: 5, engines: ["chatgpt"], limits: { credits_per_month: 20, max_prompts: 50, max_engines_per_project: 6, allowed_engines: null } };
    const first = setup(small);
    expect(await createRun(input, { db: first.db, rls: first.rls })).toMatchObject({ ok: true, estCredits: 9.5 });

    const failedBefore = setup({ ...small, runs: [{ id: "f", project_id: P, org_id: ORG, status: "failed", created_at: minutesAgo(10), credits_reserved: 0, credits_used: 0 }] });
    expect(await createRun(input, { db: failedBefore.db, rls: failedBefore.rls })).toMatchObject({ ok: true });

    // Earlier today (not 10 hours ago, which can fall on the previous UTC day): the day's first run is always allowed.
    const second = setup({ ...small, runs: [{ id: "d", project_id: P, org_id: ORG, status: "done", created_at: minutesAgo(5), credits_reserved: 0, credits_used: 1 }] });
    expect(await createRun(input, { db: second.db, rls: second.rls })).toMatchObject({ ok: false, code: "daily_limit" });
  });

  it("never applies the daily limit to a trial: its one-off grant is the cap", async () => {
    // trial: grant 20, 40% = 8, but a Standard run on 5 prompts x ChatGPT is 9.5 credits.
    const trial = { plan: "trial", balance: 10.5, prompts: 5, engines: ["chatgpt"], limits: { credits_per_month: 20, max_prompts: 5, max_engines_per_project: 1, allowed_engines: ["chatgpt"] } };
    const second = setup({ ...trial, runs: [{ id: "d", project_id: P, org_id: ORG, status: "done", created_at: minutesAgo(60), credits_reserved: 0, credits_used: 9.5 }] });
    expect(await createRun(input, { db: second.db, rls: second.rls })).toMatchObject({ ok: true, estCredits: 9.5 });
  });

  it("skips engines whose API key is not set, and refuses when none is left", async () => {
    const partial = setup();
    const r = await createRun(input, { db: partial.db, rls: partial.rls, env: { OPENAI_API_KEY: "k" } });
    expect(r).toMatchObject({ ok: true, engines: ["chatgpt"], jobs: 3 });

    const none = setup({ plan: "trial", balance: 20, engines: ["chatgpt"], limits: { credits_per_month: 20, max_prompts: 5, max_engines_per_project: 1, allowed_engines: ["chatgpt"] } });
    const refused = await createRun(input, { db: none.db, rls: none.rls, env: {} });
    expect(refused).toMatchObject({ ok: false, code: "engine_unavailable" });
    expect(JSON.stringify(refused)).not.toMatch(/openai|_KEY|env/i);
    expect(none.world.tables.runs).toHaveLength(0);
    expect(none.ledger.balance).toBe(20);
  });

  it("removes the run when the credit reservation fails", async () => {
    const t = setup({ balance: 3 });
    const r = await createRun(input, { db: t.db, rls: t.rls });
    expect(r).toMatchObject({ ok: false, code: "insufficient_credits" });
    expect(t.world.tables.runs).toHaveLength(0);
    expect(t.world.tables.check_jobs).toHaveLength(0);
  });

  it("never leaks provider names or env vars in errors", async () => {
    const t = setup({ balance: 1, spend: { monthly_cap_usd: 150, paused: true } });
    const r = await createRun(input, { db: t.db, rls: t.rls });
    expect(JSON.stringify(r)).not.toMatch(/openai|anthropic|gemini|perplexity|grok|_KEY|env/i);
  });
});

describe("previewRun", () => {
  it("returns the estimate without writing anything", async () => {
    const t = setup({ later: true });
    const r = await previewRun({ projectId: P, kind: "standard" }, { db: t.db, rls: t.rls });
    expect(r).toMatchObject({ ok: true, estCredits: 9.6, balance: 490, jobs: 6, promptCount: 3 });
    expect(t.world.tables.runs).toHaveLength(1); // only the earlier run: a preview writes nothing
    expect(t.world.calls.some((c) => c.rpc === "credits_reserve")).toBe(false);
  });
  it("reports insufficient credits with the numbers", async () => {
    const t = setup({ later: true, balance: 2 });
    expect(await previewRun({ projectId: P, kind: "standard" }, { db: t.db, rls: t.rls })).toMatchObject({ ok: false, code: "insufficient_credits", estCredits: 9.6, balance: 2 });
  });
});

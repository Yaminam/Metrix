/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyTrialGuard, decideTrialGrant, hashWithSalt, normaliseEmail, trialMaxPerIp, TRIAL_LIMITED_MESSAGE } from "@/server/billing/trial-guard";
import { DISPOSABLE_EMAIL_DOMAINS, isDisposableDomain } from "@/config/disposable-domains";
import { chargeableCredits, exceedsRunCeiling, isRunStuck, RUN_OVERRUN_FACTOR, STUCK_RUN_MINUTES } from "@/lib/runs/rules";
import { createRun, previewRun } from "@/server/runs/create";
import { finalizeRun, processRun } from "@/server/runs/process";
import { monthKey, newThresholds, maybeSendSpendAlerts } from "@/server/spend/alerts";
import { calibrate, DRIFT_FLAG_PCT } from "@/lib/spend/calibration";
import { ENGINE_CREDITS_PER_ANSWER } from "@/lib/billing/credits";
import { makeWorld, standardRpcs, type Row } from "./runs-fake-db";

// Engines are left out of a run when their API key is not set, so these tests run with every key present.
beforeEach(() => {
  for (const k of ["OPENAI_API_KEY", "ANTHROPIC_API_KEY", "GOOGLE_API_KEY", "PERPLEXITY_API_KEY", "XAI_API_KEY"]) vi.stubEnv(k, "test-key");
});
afterEach(() => {
  vi.unstubAllEnvs();
});

vi.mock("@/server/email/send", () => ({
  sendBranded: vi.fn(async () => ({ ok: true })),
  staffNotifyAddress: () => "staff@example.com",
}));

describe("normaliseEmail", () => {
  it("lowercases and drops +tags", () => {
    expect(normaliseEmail("  Jane.Doe+promo@Example.COM ")?.canonical).toBe("jane.doe@example.com");
  });
  it("drops dots for Gmail and folds googlemail.com", () => {
    expect(normaliseEmail("j.a.n.e+x@gmail.com")?.canonical).toBe("jane@gmail.com");
    expect(normaliseEmail("Jane@googlemail.com")?.canonical).toBe("jane@gmail.com");
  });
  it("keeps dots on other domains", () => {
    expect(normaliseEmail("a.b@company.in")?.canonical).toBe("a.b@company.in");
  });
  it.each(["", "nope", "@x.com", "a@", "a@b", "a b@c.com"])("rejects %j", (raw) => {
    expect(normaliseEmail(raw)).toBeNull();
  });
  it("two spellings of one Gmail address hash the same", () => {
    const a = hashWithSalt(normaliseEmail("first.last@gmail.com")!.canonical, "s");
    const b = hashWithSalt(normaliseEmail("firstlast+trial2@gmail.com")!.canonical, "s");
    expect(a).toBe(b);
    expect(hashWithSalt("x", "s1")).not.toBe(hashWithSalt("x", "s2"));
  });
});

describe("disposable domains", () => {
  it("has a sensible list", () => {
    expect(DISPOSABLE_EMAIL_DOMAINS.size).toBeGreaterThanOrEqual(100);
  });
  it("matches domains and their subdomains only", () => {
    expect(isDisposableDomain("mailinator.com")).toBe(true);
    expect(isDisposableDomain("MAILINATOR.com")).toBe(true);
    expect(isDisposableDomain("x.mailinator.com")).toBe(true);
    expect(isDisposableDomain("gmail.com")).toBe(false);
    expect(isDisposableDomain("notmailinator.com")).toBe(false);
  });
});

describe("decideTrialGrant", () => {
  const base = { domain: "company.in", identityAlreadyGranted: false, ipGrantsIn24h: 0, maxPerIp: 3 };
  it("allows a first, clean trial", () => expect(decideTrialGrant(base)).toEqual({ allow: true }));
  it("blocks a repeat identity", () => expect(decideTrialGrant({ ...base, identityAlreadyGranted: true })).toEqual({ allow: false, reason: "duplicate_identity" }));
  it("blocks disposable domains", () => expect(decideTrialGrant({ ...base, domain: "yopmail.com" })).toEqual({ allow: false, reason: "disposable" }));
  it("blocks at the per-IP limit, not before", () => {
    expect(decideTrialGrant({ ...base, ipGrantsIn24h: 2 })).toEqual({ allow: true });
    expect(decideTrialGrant({ ...base, ipGrantsIn24h: 3 })).toEqual({ allow: false, reason: "ip_limit" });
  });
  it("blocks a company domain at its limit, never a public mailbox provider", () => {
    expect(decideTrialGrant({ ...base, domainGrantsInWindow: 2, maxPerDomain: 3 })).toEqual({ allow: true });
    expect(decideTrialGrant({ ...base, domainGrantsInWindow: 3, maxPerDomain: 3 })).toEqual({ allow: false, reason: "domain_limit" });
    expect(decideTrialGrant({ ...base, domain: "gmail.com", domainGrantsInWindow: 500, maxPerDomain: 3 })).toEqual({ allow: true });
  });
  it("reads TRIAL_MAX_PER_IP with a safe default", () => {
    expect(trialMaxPerIp(undefined)).toBe(20);
    expect(trialMaxPerIp("5")).toBe(5);
    expect(trialMaxPerIp("0")).toBe(20);
    expect(trialMaxPerIp("abc")).toBe(20);
  });
  it("uses a neutral customer message", () => {
    expect(TRIAL_LIMITED_MESSAGE).toBe("Free trial credits are limited to one per person. Upgrade to run checks, or contact us if this is your first trial.");
    // Neutral: never says which rule matched.
    expect(TRIAL_LIMITED_MESSAGE).not.toMatch(/ip|network|email|disposable|address/i);
  });
});

describe("applyTrialGuard", () => {
  // Migration 0063: a new workspace starts BLOCKED, and only the guard turns the flag off.
  const newOrg = (id: string) => ({ id, plan: "trial", trial_credits_blocked: true });

  it("grants the first trial and records it", async () => {
    const { world, db } = makeWorld({ orgs: [newOrg("o1")], trial_grants: [] });
    const r = await applyTrialGuard(db, { orgId: "o1", email: "a@company.in", ip: "1.2.3.4" });
    expect(r.granted).toBe(true);
    expect(world.tables.trial_grants).toHaveLength(1);
    expect(world.tables.trial_grants[0]).toMatchObject({ allowed: true, org_id: "o1" });
    expect(JSON.stringify(world.tables.trial_grants)).not.toContain("a@company.in");
    expect(world.tables.orgs[0].trial_credits_blocked).toBe(false);
  });

  it("blocks a second workspace for the same person, even with plus-tags or dots", async () => {
    const { world, db } = makeWorld({ orgs: [newOrg("o1"), newOrg("o2")], trial_grants: [] });
    await applyTrialGuard(db, { orgId: "o1", email: "first.last@gmail.com", ip: "1.1.1.1" });
    const r = await applyTrialGuard(db, { orgId: "o2", email: "firstlast+again@gmail.com", ip: "2.2.2.2" });
    expect(r).toEqual({ granted: false, reason: "duplicate_identity" });
    expect(world.tables.orgs.find((o: Row) => o.id === "o2")!.trial_credits_blocked).toBe(true);
    expect(world.tables.orgs.find((o: Row) => o.id === "o1")!.trial_credits_blocked).toBe(false);
    expect(world.tables.trial_grants.at(-1)).toMatchObject({ allowed: false, reason: "duplicate_identity", org_id: "o2" });
  });

  it("blocks the 4th distinct person from one IP within a day (TRIAL_MAX_PER_IP=3)", async () => {
    vi.stubEnv("TRIAL_MAX_PER_IP", "3");
    const orgs = ["o1", "o2", "o3", "o4"].map(newOrg);
    const { world, db } = makeWorld({ orgs, trial_grants: [] });
    const results = [];
    for (const [i, id] of ["o1", "o2", "o3", "o4"].entries()) {
      results.push(await applyTrialGuard(db, { orgId: id, email: `p${i}@company${i}.in`, ip: "9.9.9.9" }));
    }
    expect(results.map((r) => r.granted)).toEqual([true, true, true, false]);
    expect(results[3].reason).toBe("ip_limit");
    expect(world.tables.orgs.find((o: Row) => o.id === "o4")!.trial_credits_blocked).toBe(true);
  });

  it("gives disposable addresses no credits but still records the attempt", async () => {
    const { world, db } = makeWorld({ orgs: [newOrg("o1")], trial_grants: [] });
    const r = await applyTrialGuard(db, { orgId: "o1", email: "x@mailinator.com", ip: null });
    expect(r).toEqual({ granted: false, reason: "disposable" });
    expect(world.tables.orgs[0].trial_credits_blocked).toBe(true);
  });

  it("treats a lost unique-index race as a duplicate", async () => {
    const { world, db } = makeWorld({ orgs: [newOrg("o1")], trial_grants: [] });
    // First insert (allowed) fails with 23505, as the partial unique index would.
    let first = true;
    const realFrom = (db as any).from.bind(db);
    (db as any).from = (t: string) => {
      const q = realFrom(t);
      if (t === "trial_grants") {
        const realInsert = q.insert.bind(q);
        q.insert = (rows: Row) => {
          if (first && (rows as Row).allowed === true) {
            first = false;
            world.insertErrors.trial_grants = { code: "23505", message: "duplicate key" };
            const p = realInsert(rows);
            return p;
          }
          delete world.insertErrors.trial_grants;
          return realInsert(rows);
        };
      }
      return q;
    };
    const r = await applyTrialGuard(db, { orgId: "o1", email: "a@company.in", ip: "1.2.3.4" });
    expect(r).toEqual({ granted: false, reason: "duplicate_identity" });
    expect(world.tables.orgs[0].trial_credits_blocked).toBe(true);
  });

  it("fails closed and never throws: an error in the checks keeps the credits blocked", async () => {
    const { world, db } = makeWorld({ orgs: [newOrg("o1")], trial_grants: [] });
    const realFrom = (db as any).from.bind(db);
    (db as any).from = (name: string) => {
      if (name === "trial_grants") throw new Error("trial_grants unavailable");
      return realFrom(name);
    };
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await applyTrialGuard(db, { orgId: "o1", email: "a@company.in", ip: "1.1.1.1" })).toEqual({ granted: false, reason: "unverifiable" });
    expect(world.tables.orgs[0].trial_credits_blocked).toBe(true);
  });

  it("fails closed when a lookup returns an error instead of rows (not 'never granted')", async () => {
    const { world, db } = makeWorld({ orgs: [newOrg("o1")], trial_grants: [] });
    const realFrom = (db as any).from.bind(db);
    (db as any).from = (name: string) => {
      if (name !== "trial_grants") return realFrom(name);
      const q = realFrom(name);
      q.then = (res: any, rej: any) => Promise.resolve({ data: null, error: { message: "timeout" } }).then(res, rej);
      return q;
    };
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await applyTrialGuard(db, { orgId: "o1", email: "a@company.in", ip: "1.1.1.1" })).toEqual({ granted: false, reason: "unverifiable" });
    expect(world.tables.orgs[0].trial_credits_blocked).toBe(true);
  });

  it("keeps the credits blocked when the grant cannot be recorded", async () => {
    const { world, db } = makeWorld({ orgs: [newOrg("o1")], trial_grants: [] });
    world.insertErrors.trial_grants = { code: "42703", message: "column missing" };
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await applyTrialGuard(db, { orgId: "o1", email: "a@company.in", ip: "1.1.1.1" })).toEqual({ granted: false, reason: "unverifiable" });
    expect(world.tables.orgs[0].trial_credits_blocked).toBe(true);
  });

  it("limits trials per company domain (catch-all mailboxes), but not on public mailbox providers", async () => {
    vi.stubEnv("TRIAL_MAX_PER_DOMAIN", "2");
    const ids = ["o1", "o2", "o3"];
    const { world, db } = makeWorld({ orgs: ids.map(newOrg), trial_grants: [] });
    const results = [];
    for (const [i, id] of ids.entries()) results.push(await applyTrialGuard(db, { orgId: id, email: `person${i}@catchall.in`, ip: `10.0.0.${i}` }));
    expect(results.map((r) => r.granted)).toEqual([true, true, false]);
    expect(results[2].reason).toBe("domain_limit");
    expect(JSON.stringify(world.tables.trial_grants)).not.toContain("catchall.in");

    const free = makeWorld({ orgs: ids.map(newOrg), trial_grants: [] });
    const freeResults = [];
    for (const [i, id] of ids.entries()) freeResults.push(await applyTrialGuard(free.db, { orgId: id, email: `person${i}@gmail.com`, ip: `10.0.1.${i}` }));
    expect(freeResults.map((r) => r.granted)).toEqual([true, true, true]);
    vi.unstubAllEnvs();
  });

  it("deny by default: if the database is completely down the workspace stays blocked and nothing throws", async () => {
    const db = { from: () => { throw new Error("db down"); } } as any;
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await applyTrialGuard(db, { orgId: "o1", email: "a@company.in", ip: "1.1.1.1" })).toEqual({ granted: false, reason: "unverifiable" });
  });

  it("stays blocked when the flag cannot be cleared after an allowed decision", async () => {
    const { world, db } = makeWorld({ orgs: [newOrg("o1")], trial_grants: [] });
    const realFrom = (db as any).from.bind(db);
    (db as any).from = (name: string) => {
      if (name === "orgs") throw new Error("orgs write failed");
      return realFrom(name);
    };
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await applyTrialGuard(db, { orgId: "o1", email: "a@company.in", ip: "1.1.1.1" })).toEqual({ granted: false, reason: "unverifiable" });
    expect(world.tables.orgs[0].trial_credits_blocked).toBe(true);
  });

  it("blocks credits when there is no usable email", async () => {
    const { world, db } = makeWorld({ orgs: [newOrg("o1")], trial_grants: [] });
    expect(await applyTrialGuard(db, { orgId: "o1", email: null, ip: "1.1.1.1" })).toMatchObject({ granted: false, reason: "unverifiable" });
    expect(world.tables.orgs[0].trial_credits_blocked).toBe(true);
  });
});

describe("run cost ceiling rules", () => {
  it("stops only past 1.25x the hold", () => {
    expect(RUN_OVERRUN_FACTOR).toBe(1.25);
    expect(exceedsRunCeiling(12.5, 10)).toBe(false);
    expect(exceedsRunCeiling(12.51, 10)).toBe(true);
    expect(exceedsRunCeiling("13", "10")).toBe(true);
  });
  it("has no ceiling when nothing was held", () => {
    expect(exceedsRunCeiling(50, 0)).toBe(false);
    expect(exceedsRunCeiling(50, null)).toBe(false);
  });
  it("never charges more than was held", () => {
    expect(chargeableCredits(14, 10)).toBe(10);
    expect(chargeableCredits(7.456, 10)).toBe(7.46);
    expect(chargeableCredits(7, 0)).toBe(7);
    expect(chargeableCredits(null, 10)).toBe(0);
  });
  it("treats an old silent active run as stuck, a recent or finished one not", () => {
    const now = Date.now();
    const ago = (m: number) => new Date(now - m * 60_000).toISOString();
    expect(isRunStuck({ status: "running", created_at: ago(STUCK_RUN_MINUTES + 5) }, null, now)).toBe(true);
    expect(isRunStuck({ status: "running", created_at: ago(STUCK_RUN_MINUTES + 5) }, ago(2), now)).toBe(false);
    expect(isRunStuck({ status: "queued", created_at: ago(10) }, null, now)).toBe(false);
    expect(isRunStuck({ status: "done", created_at: ago(500) }, null, now)).toBe(false);
  });
});

const P = "proj-1";
const ORG = "org-1";
function runWorld(over: { org?: Row; runs?: Row[]; jobs?: Row[]; checks?: Row[]; balance?: number } = {}) {
  const { rpcs, ledger } = standardRpcs({ balance: over.balance ?? 490 });
  rpcs.requeue_stale_check_jobs = () => 0;
  return {
    ledger,
    ...makeWorld(
      {
        projects: [{ id: P, org_id: ORG }],
        orgs: [{ id: ORG, plan: "starter", suspended_at: null, trial_ends_at: null, trial_credits_blocked: false, ...over.org }],
        plan_limits: [{ plan: "starter", max_prompts: 50, max_engines_per_project: 5, allowed_engines: null, credits_per_month: 490 }],
        prompts: [{ id: "pr0", project_id: P, is_active: true, is_priority: true, created_at: "2026-01-01" }],
        project_engines: [{ project_id: P, engine_id: "chatgpt", enabled_at: "2026-01-01" }],
        runs: over.runs ?? [],
        check_jobs: over.jobs ?? [],
        checks: over.checks ?? [],
        app_settings: [{ key: "spend", value: { monthly_cap_usd: 150, paused: false } }],
      },
      rpcs,
    ),
  };
}
const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

describe("trial credits blocked message", () => {
  it("shows the neutral message instead of a credit count", async () => {
    const t = runWorld({ org: { plan: "trial", trial_credits_blocked: true }, balance: 0 });
    t.world.tables.plan_limits[0].plan = "trial";
    const rls = makeWorld({ projects: [{ id: P, org_id: ORG }] }).db;
    const r = await createRun({ projectId: P, userId: "u", kind: "small", selectedPromptIds: ["pr0"] }, { db: t.db, rls });
    expect(r).toMatchObject({ ok: false, code: "insufficient_credits", error: TRIAL_LIMITED_MESSAGE });
    const p = await previewRun({ projectId: P, kind: "small", selectedPromptIds: ["pr0"] }, { db: t.db, rls });
    expect(p).toMatchObject({ ok: false, error: TRIAL_LIMITED_MESSAGE });
    expect(t.world.tables.runs).toHaveLength(0);
  });

  it("does not change anything for a normal trial", async () => {
    const t = runWorld({ org: { plan: "trial" }, balance: 20 });
    t.world.tables.plan_limits[0].plan = "trial";
    const rls = makeWorld({ projects: [{ id: P, org_id: ORG }] }).db;
    const r = await createRun({ projectId: P, userId: "u", kind: "small", selectedPromptIds: ["pr0"] }, { db: t.db, rls });
    expect(r.ok).toBe(true);
  });
});

describe("one active run per brand, stuck runs", () => {
  const rlsFor = () => makeWorld({ projects: [{ id: P, org_id: ORG }] }).db;

  it("blocks while a recent run is active", async () => {
    const t = runWorld({ runs: [{ id: "r1", project_id: P, org_id: ORG, status: "running", created_at: minutesAgo(10), credits_reserved: 5 }] });
    const r = await createRun({ projectId: P, userId: "u", kind: "standard" }, { db: t.db, rls: rlsFor() });
    expect(r).toMatchObject({ ok: false, code: "run_in_progress" });
    expect(r.ok ? "" : r.error).toBe("A run is already in progress for this brand. Wait for it to finish or cancel it first.");
  });

  it("frees a crashed run that has been silent for a long time, and releases its hold", async () => {
    const t = runWorld({
      runs: [{ id: "r1", project_id: P, org_id: ORG, status: "running", created_at: minutesAgo(STUCK_RUN_MINUTES + 30), credits_reserved: 5, credits_used: 0 }],
      jobs: [{ id: "j1", run_id: "r1", project_id: P, prompt_id: "pr0", engine_id: "chatgpt", status: "pending", attempts: 0, seq: 1 }],
    });
    t.ledger.reserved.set("r1", 5);
    t.ledger.balance = 485;
    const r = await createRun({ projectId: P, userId: "u", kind: "standard" }, { db: t.db, rls: rlsFor() });
    expect(r.ok).toBe(true);
    const old = t.world.tables.runs.find((x: Row) => x.id === "r1")!;
    expect(["failed", "done"]).toContain(old.status);
    expect(t.ledger.settled.has("r1")).toBe(true);
    expect(t.world.tables.check_jobs.find((j: Row) => j.id === "j1")!.status).toBe("failed");
  });
});

describe("runtime ceiling and charge cap", () => {
  it("charges at most what was held when real credits overrun", async () => {
    const t = runWorld({
      runs: [{ id: "r1", project_id: P, org_id: ORG, status: "running", created_at: minutesAgo(1), credits_reserved: 10 }],
      jobs: [{ id: "j1", run_id: "r1", status: "done", attempts: 1, seq: 1 }],
      checks: [{ run_id: "r1", status: "success", credits: 14, cost_usd: 0.14 }],
    });
    t.ledger.reserved.set("r1", 10);
    expect(await finalizeRun(t.db, "r1")).toBe(true);
    expect(t.ledger.settled.get("r1")).toBe(10);
  });

  it("charges the real amount when under the hold", async () => {
    const t = runWorld({
      runs: [{ id: "r1", project_id: P, org_id: ORG, status: "running", created_at: minutesAgo(1), credits_reserved: 10 }],
      jobs: [{ id: "j1", run_id: "r1", status: "done", attempts: 1, seq: 1 }],
      checks: [{ run_id: "r1", status: "success", credits: 6.5, cost_usd: 0.065 }],
    });
    t.ledger.reserved.set("r1", 10);
    await finalizeRun(t.db, "r1");
    expect(t.ledger.settled.get("r1")).toBe(6.5);
  });

  it("stops handing out jobs once real cost passes 1.25x the hold", async () => {
    const RUN = "r-ceiling";
    const { rpcs, ledger } = standardRpcs({ balance: 50 });
    ledger.reserved.set(RUN, 10);
    const jobs = Array.from({ length: 30 }, (_, i) => ({ id: `j${i}`, run_id: RUN, project_id: P, prompt_id: "pa", engine_id: "chatgpt", status: "pending", attempts: 0, seq: i + 1 }));
    const { world, db } = makeWorld(
      {
        runs: [{ id: RUN, project_id: P, org_id: ORG, status: "queued", kind: "standard", created_at: "2026-09-26T10:00:00Z", credits_reserved: 10, credits_used: 0, total_jobs: 30 }],
        check_jobs: jobs,
        prompts: [{ id: "pa", text: "text a" }],
        projects: [{ id: P, brand_name: "Acme", brand_aliases: [], domain: "acme.com", country: "US", language: "en", timezone: "UTC" }],
        orgs: [{ id: ORG, plan: "starter", suspended_at: null }],
        project_engines: [],
        competitors: [],
        brand_related_entities: [],
        project_domain_aliases: [],
        checks: [],
        usage_counters: [],
        app_settings: [{ key: "spend", value: { monthly_cap_usd: 150, paused: false } }],
      },
      rpcs,
    );
    const runCheck = vi.fn(async () => ({ rawText: "answer", citations: [], costUsd: 0.5, webSearchUsed: true, model: "m", searchQueries: [], tokensIn: 1, tokensOut: 1, searchCostUsd: 0 }));
    const res = await processRun(RUN, { budgetMs: 60_000 }, { db, runCheck: runCheck as any, analyseAnswer: (async () => { throw new Error("skip"); }) as any, persistAnalysis: (async () => {}) as any, kick: async () => false });
    expect(res.remaining).toBe(0);
    // Each answer costs 50 credits: far past 12.5. The ceiling is checked per answer, so only the two
    // answers already in flight (2 per engine at once) were paid for and the other 28 jobs were dropped.
    expect(runCheck.mock.calls.length).toBe(2);
    expect(ledger.settled.get(RUN)).toBe(10);
    const run = world.tables.runs.find((r: Row) => r.id === RUN)!;
    expect(run.error).toContain("cost limit");
    expect(world.tables.check_jobs.filter((j: Row) => j.status === "failed")).toHaveLength(28);
  });
});

describe("spend alerts", () => {
  it("newThresholds returns each threshold once per month", () => {
    const m = "2026-09";
    expect(newThresholds(10, null, m)).toEqual([]);
    expect(newThresholds(50, null, m)).toEqual([50]);
    expect(newThresholds(85, null, m)).toEqual([50, 80]);
    expect(newThresholds(85, { month: m, sent: [50] }, m)).toEqual([80]);
    expect(newThresholds(120, { month: m, sent: [50, 80, 100] }, m)).toEqual([]);
    expect(newThresholds(60, { month: "2026-08", sent: [50, 80, 100] }, m)).toEqual([50]);
    expect(monthKey(new Date("2026-09-27T10:00:00Z"))).toBe("2026-09");
  });

  function alertWorld(spent: number, state?: Row) {
    const { rpcs } = standardRpcs();
    rpcs.provider_spend = () => [{ cost_usd: spent }];
    return makeWorld({ app_settings: [{ key: "spend", value: { monthly_cap_usd: 100, paused: false } }, ...(state ? [{ key: "spend_alerts", value: state }] : [])] }, rpcs);
  }

  it("sends one email for the highest crossed threshold and records all", async () => {
    const { sendBranded } = await import("@/server/email/send");
    (sendBranded as any).mockClear();
    const w = alertWorld(85);
    const sent = await maybeSendSpendAlerts(w.db, new Date("2026-09-27T10:00:00Z"));
    expect(sent).toEqual([50, 80]);
    expect((sendBranded as any).mock.calls).toHaveLength(1);
    expect((sendBranded as any).mock.calls[0][0].subject).toContain("80%");
    const state = w.world.tables.app_settings.find((r: Row) => r.key === "spend_alerts")!.value;
    expect(state).toEqual({ month: "2026-09", sent: [50, 80] });
  });

  it("does not repeat an alert", async () => {
    const { sendBranded } = await import("@/server/email/send");
    (sendBranded as any).mockClear();
    const w = alertWorld(85, { month: "2026-09", sent: [50, 80] });
    expect(await maybeSendSpendAlerts(w.db, new Date("2026-09-27T10:00:00Z"))).toEqual([]);
    expect((sendBranded as any).mock.calls).toHaveLength(0);
  });

  it("never throws", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const db = { from: () => { throw new Error("boom"); }, rpc: async () => { throw new Error("boom"); } } as any;
    await expect(maybeSendSpendAlerts(db)).resolves.toEqual([]);
  });
});

describe("calibrate", () => {
  const rowFor = (engine: keyof typeof ENGINE_CREDITS_PER_ANSWER, answers: number, factor: number) => {
    const credits = ENGINE_CREDITS_PER_ANSWER[engine] * factor * answers;
    return { engine_id: engine, answers, cost_usd: credits * 0.01, credits };
  };

  it("says there is nothing to judge without data", () => {
    const c = calibrate([]);
    expect(c.redFlag).toBe(false);
    expect(c.recommendation).toContain("Not enough answers");
  });

  it("is quiet when real cost matches the estimates", () => {
    const c = calibrate([rowFor("chatgpt", 100, 1), rowFor("perplexity", 100, 1.05)]);
    expect(c.redFlag).toBe(false);
    expect(c.shrinkPct).toBe(0);
    expect(c.costPerCredit).toBeCloseTo(0.01, 6);
    expect(c.recommendation).toContain("match");
  });

  it("flags an engine costing more than 20% over its estimate and recommends shrinking", () => {
    const c = calibrate([rowFor("chatgpt", 100, 1), rowFor("grok", 100, 1.5)]);
    const grok = c.engines.find((e) => e.engine === "grok")!;
    expect(grok.flag).toBe("over");
    expect(grok.variancePct).toBeCloseTo(50, 0);
    expect(c.redFlag).toBe(true);
    expect(c.shrinkPct).toBeGreaterThan(0);
    expect(c.recommendation).toMatch(/shrink allowances by about \d+%/);
    expect(c.recommendation).toContain("grok");
  });

  it("does not judge an engine on a tiny sample", () => {
    const c = calibrate([rowFor("grok", 5, 3)]);
    expect(c.engines[0].flag).toBe("low_sample");
    expect(c.redFlag).toBe(false);
  });

  it("flags measured cost per credit above the $0.01 assumption by more than 20%", () => {
    const c = calibrate([{ engine_id: "chatgpt", answers: 100, cost_usd: 3, credits: 200 }]);
    expect(c.costPerCredit).toBeCloseTo(0.015, 6);
    expect(c.costPerCreditDriftPct).toBeCloseTo(50, 0);
    expect(c.costPerCreditFlag).toBe(true);
    expect(c.redFlag).toBe(true);
    expect(DRIFT_FLAG_PCT).toBe(20);
  });

  it("notes engines that cost less than estimated", () => {
    const c = calibrate([rowFor("gemini", 100, 0.5)]);
    expect(c.engines[0].flag).toBe("under");
    expect(c.redFlag).toBe(false);
    expect(c.recommendation).toContain("under the estimate");
  });
});

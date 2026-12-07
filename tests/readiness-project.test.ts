import { beforeEach, describe, expect, it, vi } from "vitest";
import { collectDomains, latestByDomain, scoreHistory, MAX_PROJECT_DOMAINS, type StoredCheck } from "@/server/readiness/project";

const mocks = vi.hoisted(() => ({
  requireProjectAccess: vi.fn(),
  withinRateLimit: vi.fn(),
  runReadinessCheck: vi.fn(),
  insert: vi.fn(),
  project: { domain: "https://www.Acme.com/path" as string | null },
  aliases: [{ domain: "acme.in" }, { domain: "127.0.0.1" }, { domain: "acme.com" }] as { domain: string }[],
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/auth/action-guards", () => ({ requireProjectAccess: mocks.requireProjectAccess }));
vi.mock("@/server/security/rate-limit", () => ({ withinRateLimit: mocks.withinRateLimit }));
vi.mock("@/server/readiness/check", () => ({ runReadinessCheck: mocks.runReadinessCheck, BOT_PROTECTION_MESSAGE: "We could not read this site because it blocks automated checks." }));
vi.mock("@/server/supabase/server", () => ({
  createClient: async () => ({
    from: (table: string) => ({
      select: () =>
        table === "projects"
          ? { eq: () => ({ maybeSingle: async () => ({ data: mocks.project }) }) }
          : { eq: async () => ({ data: mocks.aliases }) },
    }),
  }),
}));
vi.mock("@/server/supabase/service", () => ({ createServiceClient: () => ({ from: () => ({ insert: mocks.insert }) }) }));

import { recheckReadiness } from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/readiness/actions";

const report = (domain: string, score = 80) => ({ domain, score, grade: "Decent", checks: [], crawlers: [] });

describe("collectDomains", () => {
  it("normalises, dedupes, drops unsafe hosts and keeps the primary first", () => {
    expect(collectDomains("https://www.Acme.com/x", ["acme.in", "127.0.0.1", "localhost", "http://acme.com", null])).toEqual(["www.acme.com", "acme.in"]);
  });
  it("caps the number of domains", () => {
    const many = Array.from({ length: 12 }, (_, i) => `site${i}.com`);
    expect(collectDomains("main.com", many)).toHaveLength(MAX_PROJECT_DOMAINS);
  });
  it("returns nothing without a domain", () => {
    expect(collectDomains(null, [])).toEqual([]);
  });
});

describe("history helpers", () => {
  const row = (domain: string, score: number, t: string): StoredCheck => ({ domain, score, grade: "x", report: report(domain, score) as never, created_at: t });
  const rows = [row("a.com", 50, "2026-09-01"), row("a.com", 70, "2026-09-03"), row("b.in", 60, "2026-09-02")];
  it("keeps the newest row per domain in project order", () => {
    const l = latestByDomain(rows, ["b.in", "a.com"]);
    expect(l.map((r) => [r.domain, r.score])).toEqual([["b.in", 60], ["a.com", 70]]);
  });
  it("returns oldest to newest and limits", () => {
    expect(scoreHistory(rows, "a.com").map((p) => p.score)).toEqual([50, 70]);
    expect(scoreHistory(rows, "a.com", 1).map((p) => p.score)).toEqual([70]);
  });
});

describe("recheckReadiness guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.project.domain = "https://www.Acme.com/path";
    mocks.requireProjectAccess.mockResolvedValue({ ok: true, userId: "u1" });
    mocks.withinRateLimit.mockResolvedValue(true);
    mocks.insert.mockResolvedValue({ error: null });
    mocks.runReadinessCheck.mockImplementation(async (d: string) => ({ ok: true, report: report(d) }));
  });

  it("stops before any fetch when access is denied", async () => {
    mocks.requireProjectAccess.mockResolvedValue({ ok: false, error: "no" });
    expect(await recheckReadiness("o", "p")).toEqual({ ok: false, error: "no" });
    expect(mocks.runReadinessCheck).not.toHaveBeenCalled();
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("stops when rate limited", async () => {
    mocks.withinRateLimit.mockResolvedValue(false);
    const r = await recheckReadiness("o", "p");
    expect(r.ok).toBe(false);
    expect(mocks.runReadinessCheck).not.toHaveBeenCalled();
  });

  it("only checks the stored domains, never anything from the request", async () => {
    const r = await recheckReadiness("o", "p");
    expect(r).toEqual({ ok: true, checked: 2 });
    expect(mocks.runReadinessCheck.mock.calls.map((c) => c[0])).toEqual(["www.acme.com", "acme.in"]);
    expect(mocks.insert).toHaveBeenCalledOnce();
    expect(mocks.insert.mock.calls[0][0]).toHaveLength(2);
  });

  it("asks for a domain when none is stored", async () => {
    mocks.project.domain = null;
    mocks.aliases.length = 0;
    const r = await recheckReadiness("o", "p");
    expect(r.ok).toBe(false);
    expect(mocks.runReadinessCheck).not.toHaveBeenCalled();
    mocks.aliases.push({ domain: "acme.in" }, { domain: "127.0.0.1" }, { domain: "acme.com" });
  });

  it("never stores a bot-protection result as a score", async () => {
    mocks.runReadinessCheck.mockImplementation(async (d: string) => ({ ok: true, report: d === "acme.in" ? { domain: d, score: 0, grade: "Unknown", checks: [], crawlers: [], blocked: "blocked" } : report(d) }));
    const r = await recheckReadiness("o", "p");
    expect(r).toEqual({ ok: true, checked: 1 });
    const rows = mocks.insert.mock.calls[0][0] as { domain: string }[];
    expect(rows.map((x) => x.domain)).toEqual(["www.acme.com"]);
  });

  it("says so, and stores nothing, when every domain blocks the check", async () => {
    mocks.runReadinessCheck.mockImplementation(async (d: string) => ({ ok: true, report: { domain: d, score: 0, grade: "Unknown", checks: [], crawlers: [], blocked: "blocked" } }));
    const r = await recheckReadiness("o", "p");
    expect(r).toMatchObject({ ok: false });
    expect((r as { error: string }).error).toMatch(/blocks automated checks/);
    expect(mocks.insert).not.toHaveBeenCalled();
  });
});

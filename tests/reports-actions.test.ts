import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const s = {
  plan: "pro" as string | null,
  role: "owner" as string | null,
  rateOk: true,
  inserted: [] as Record<string, unknown>[],
  mail: vi.fn<(to: string, o: Record<string, unknown>) => Promise<{ ok: true }>>(async () => ({ ok: true as const })),
};

const user = { id: "u1", email: "owner@acme.io" };
const builder = () => {
  const b: Record<string, unknown> = {};
  for (const m of ["select", "eq", "in", "gte", "order", "limit", "is"]) b[m] = () => b;
  b.maybeSingle = async () => ({ data: s.role ? { role: s.role } : null });
  b.single = async () => ({ data: { brand_name: "Acme", domain: "acme.in", org_id: "o1" } });
  b.then = (r: (v: unknown) => unknown) => r({ data: [], error: null });
  return b;
};
vi.mock("@/server/supabase/server", () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user } }) }, from: builder, rpc: async () => ({ data: [], error: null }) }) }));
vi.mock("@/server/supabase/service", () => ({
  createServiceClient: () => ({
    from: () => ({
      insert: async (row: Record<string, unknown>) => {
        s.inserted.push(row);
        return { error: null };
      },
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { brand_name: "Acme" } }) }) }),
    }),
  }),
}));
vi.mock("@/server/reports/authorize", () => ({
  authorizeProject: async () => ({ ok: true, supabase: { auth: { getUser: async () => ({ data: { user } }) }, from: builder, rpc: async () => ({ data: [], error: null }) }, brandName: "Acme", domain: "acme.in", plan: s.plan }),
}));
vi.mock("@/server/security/rate-limit", () => ({ withinRateLimit: async () => s.rateOk }));
vi.mock("@/server/email/messages", () => ({ sendReportShareEmail: (to: string, o: Record<string, unknown>) => s.mail(to, o) }));

import { generateCsvReport } from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/reports/csv-actions";
import { createReportShareLink, emailReportShare } from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/reports/share-actions";

beforeEach(() => {
  s.plan = "pro";
  s.role = "owner";
  s.rateOk = true;
  s.inserted = [];
  s.mail.mockClear();
});

describe("CSV export gate", () => {
  it("is refused on the free trial, even by a direct call", async () => {
    s.plan = "trial";
    const res = await generateCsvReport("o1", "p1", "answers", 30);
    expect(res).toEqual({ ok: false, error: expect.stringMatching(/paid plans/) });
  });
  it("rejects an unknown report kind", async () => {
    const res = await generateCsvReport("o1", "p1", "everything" as never, 30);
    expect(res.ok).toBe(false);
  });
  it("works on a paid plan and is rate limited", async () => {
    expect((await generateCsvReport("o1", "p1", "brand-summary", 30)).ok).toBe(true);
    s.rateOk = false;
    expect((await generateCsvReport("o1", "p1", "brand-summary", 30)).ok).toBe(false);
  });
});

describe("share links", () => {
  it("need an owner or admin", async () => {
    s.role = "member";
    expect((await createReportShareLink("o1", "p1", 30)).ok).toBe(false);
    expect(s.inserted).toHaveLength(0);
  });
  it("need a paid plan", async () => {
    s.plan = "trial";
    const res = await createReportShareLink("o1", "p1", 30);
    expect(res).toEqual({ ok: false, error: expect.stringMatching(/paid plans/) });
    expect(s.inserted).toHaveLength(0);
  });
  it("use the public site origin, a 32 character token and an expiry", async () => {
    const res = await createReportShareLink("o1", "p1", 999);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.url).toMatch(/^https:\/\/[^/]+\/reports\/[A-Za-z0-9_-]{32}$/);
      expect(res.url).not.toContain("localhost");
    }
    expect(s.inserted[0].window_days).toBe(30);
    expect(s.inserted[0].expires_at).toBeTruthy();
  });
  it("email: a made-up window is clamped and a bad address never creates a link", async () => {
    expect((await emailReportShare("o1", "p1", 30, "nope\nBcc: x@y.z")).ok).toBe(false);
    expect(s.inserted).toHaveLength(0);
    expect((await emailReportShare("o1", "p1", 7777, "client@brand.co")).ok).toBe(true);
    expect((s.mail.mock.calls[0][1] as { days: number }).days).toBe(30);
  });
  it("email: is limited per user", async () => {
    s.rateOk = false;
    expect((await emailReportShare("o1", "p1", 30, "client@brand.co")).ok).toBe(false);
  });
});

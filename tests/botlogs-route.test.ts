import { beforeEach, describe, expect, it, vi } from "vitest";

const state = {
  user: { id: "u1" } as { id: string } | null,
  access: { ok: true, userId: "u1" } as { ok: boolean; userId?: string; error?: string },
  plan: "starter" as string | null,
  allowed: true,
  saved: [] as unknown[],
  duplicate: false,
  rate: [] as unknown[],
};

vi.mock("@/server/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { plan: state.plan } }) }) }) }),
  }),
}));
vi.mock("@/server/supabase/service", () => ({ createServiceClient: () => ({}) }));
vi.mock("@/server/auth/action-guards", () => ({ requireProjectAccess: async () => state.access }));
vi.mock("@/server/security/rate-limit", () => ({
  withinRateLimit: async (key: string, limit: number, seconds: number) => {
    state.rate.push([key, limit, seconds]);
    return state.allowed;
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/server/botlogs/store", () => ({
  saveUpload: async (_c: unknown, ctx: unknown, result: unknown) => {
    state.saved.push({ ctx, result });
    return state.duplicate ? { status: "duplicate", uploadId: "upload-0" } : { status: "saved", uploadId: "upload-1" };
  },
}));

import { POST } from "@/app/api/bot-logs/upload/route";
import { crawlerAnalyticsAllowed } from "@/lib/reports/plan-gate";

const ORG = "10000000-0000-4000-8000-000000000001";
const PROJECT = "20000000-0000-4000-8000-000000000001";
const GPT = "Mozilla/5.0; compatible; GPTBot/1.1";
// Dated a day ago so it always falls inside the accepted window (400 days back, 1 day ahead).
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const clf = (d: Date) => `${String(d.getUTCDate()).padStart(2, "0")}/${MONTHS[d.getUTCMonth()]}/${d.getUTCFullYear()}:13:55:36 +0000`;
const RECENT = clf(new Date(Date.now() - 86_400_000));
const logLine = `1.2.3.4 - - [${RECENT}] "GET /a?x=1 HTTP/1.1" 200 10 "-" "${GPT}"\n`;

function req(body: BodyInit | null, query = `orgId=${ORG}&projectId=${PROJECT}&filename=access.log`, headers: Record<string, string> = {}) {
  return new Request(`https://x.test/api/bot-logs/upload?${query}`, { method: "POST", body, headers, ...(body ? { duplex: "half" } : {}) } as RequestInit);
}

beforeEach(() => {
  state.user = { id: "u1" };
  state.access = { ok: true, userId: "u1" };
  state.plan = "starter";
  state.allowed = true;
  state.saved = [];
  state.duplicate = false;
  state.rate = [];
});

describe("bot log upload route", () => {
  it("stores counts for a valid upload", async () => {
    const res = await POST(req(logLine));
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body).toMatchObject({ ok: true, stored: true, linesMatched: 1, linesTotal: 1, format: "combined" });
    expect(state.saved).toHaveLength(1);
    expect(JSON.stringify(state.saved)).not.toContain("1.2.3.4");
  });

  it("returns 401 without a session", async () => {
    state.user = null;
    expect((await POST(req(logLine))).status).toBe(401);
    expect(state.saved).toHaveLength(0);
  });

  it("returns 403 when the user has no access to the brand", async () => {
    state.access = { ok: false, error: "no" };
    const res = await POST(req(logLine));
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("forbidden");
  });

  it("returns 403 with an upgrade code on the free trial", async () => {
    state.plan = "trial";
    const res = await POST(req(logLine));
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("upgrade");
    expect(state.saved).toHaveLength(0);
  });

  it("returns 413 when the declared size is over the limit", async () => {
    const res = await POST(req(logLine, undefined, { "content-length": String(26 * 1024 * 1024) }));
    expect(res.status).toBe(413);
  });

  it("returns 429 when rate limited", async () => {
    state.allowed = false;
    expect((await POST(req(logLine))).status).toBe(429);
  });

  it("rejects bad ids and unsupported file types", async () => {
    expect((await POST(req(logLine, `orgId=nope&projectId=${PROJECT}&filename=a.log`))).status).toBe(400);
    expect((await POST(req(logLine, `orgId=${ORG}&projectId=${PROJECT}&filename=photo.png`))).status).toBe(415);
    expect((await POST(req(null))).status).toBe(400);
  });

  it("returns 422 for text that is not an access log and stores nothing", async () => {
    const res = await POST(req("hello world\nnot a log\n"));
    expect(res.status).toBe(422);
    expect((await res.json()).code).toBe("unrecognised");
    expect(state.saved).toHaveLength(0);
  });

  it("does not store anything when no AI crawler visits are found", async () => {
    const chrome = `1.2.3.4 - - [${RECENT}] "GET /a HTTP/1.1" 200 10 "-" "Mozilla/5.0 Chrome/126"\n`;
    const body = await (await POST(req(chrome))).json();
    expect(body).toMatchObject({ ok: true, stored: false, linesMatched: 0 });
    expect(state.saved).toHaveLength(0);
  });

  it("refuses the exact same file again with a friendly 409 and stores nothing new", async () => {
    state.duplicate = true;
    const res = await POST(req(logLine));
    const body = await res.json();
    expect(res.status).toBe(409);
    expect(body).toMatchObject({ ok: false, code: "duplicate" });
    expect(body.error).toMatch(/already uploaded/i);
  });

  it("reports skipped and out-of-range lines and the row cap flag", async () => {
    const long = `1.2.3.4 - - [${RECENT}] "GET /${"x".repeat(5000)} HTTP/1.1" 200 1 "-" "${GPT}"\n`;
    const old = `1.2.3.4 - - [10/Oct/2019:13:55:36 +0000] "GET /old HTTP/1.1" 200 1 "-" "${GPT}"\n`;
    const body = await (await POST(req(logLine + long + old))).json();
    expect(body).toMatchObject({ ok: true, stored: true, linesMatched: 1, linesSkippedLong: 1, linesOutOfRange: 1, rowsCapped: false });
  });

  it("gives the same details when nothing was stored", async () => {
    const old = `1.2.3.4 - - [10/Oct/2019:13:55:36 +0000] "GET /old HTTP/1.1" 200 1 "-" "${GPT}"\n`;
    const body = await (await POST(req(old))).json();
    expect(body).toMatchObject({ ok: true, stored: false, linesOutOfRange: 1, linesSkippedLong: 0 });
  });

  it("allows 30 uploads an hour per user, counting every attempt", async () => {
    await POST(req("hello world\nnot a log\n")); // an unreadable upload still counts
    await POST(req(logLine));
    expect(state.rate).toEqual([
      ["botlog-upload:u1", 30, 3600],
      ["botlog-upload:u1", 30, 3600],
    ]);
  });

  it("never echoes internal details in errors", async () => {
    const res = await POST(req("\u0000\u0001\u0002\u0003binary\u0000"));
    const text = JSON.stringify(await res.json());
    expect(res.status).toBe(422);
    expect(text).not.toMatch(/stack|supabase|postgres|zlib/i);
  });
});

describe("plan gate", () => {
  it("is a paid-plan feature", () => {
    expect(crawlerAnalyticsAllowed("trial")).toBe(false);
    expect(crawlerAnalyticsAllowed(null)).toBe(false);
    expect(crawlerAnalyticsAllowed("starter")).toBe(true);
    expect(crawlerAnalyticsAllowed("advanced")).toBe(true);
  });
});

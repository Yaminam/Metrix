import { describe, expect, it, vi } from "vitest";
import { randomBytes } from "node:crypto";
import { makeWorld } from "./runs-fake-db";

vi.stubEnv("GSC_TOKEN_KEY", randomBytes(32).toString("base64"));
vi.stubEnv("GOOGLE_OAUTH_CLIENT_ID", "cid");
vi.stubEnv("GOOGLE_OAUTH_CLIENT_SECRET", "secret");

import { open, seal, sign, verify } from "@/server/security/secret-box";
import { makeGscState, readGscState } from "@/server/gsc/state";
import { emailFromIdToken, exchangeCode, fetchTopQueries, gscAuthUrl, pickSite, syncGscConnection, syncWindow } from "@/server/gsc/oauth";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("secret box", () => {
  it("round-trips and rejects tampering or a wrong key", () => {
    const s = seal("refresh-token-123");
    expect(s).not.toContain("refresh-token-123");
    expect(open(s)).toBe("refresh-token-123");
    const parts = s.split(".");
    const data = Buffer.from(parts[3], "base64url");
    data[0] ^= 1;
    parts[3] = data.toString("base64url");
    expect(() => open(parts.join("."))).toThrow();
    expect(() => open(s, randomBytes(32).toString("base64"))).toThrow();
  });
  it("signs and verifies", () => {
    expect(verify(sign("abc", "k"), "k")).toBe("abc");
    expect(verify(`${sign("abc", "k")}x`, "k")).toBeNull();
    expect(verify(sign("abc", "k"), "other")).toBeNull();
  });
});

describe("OAuth state", () => {
  it("accepts only the matching, unexpired, untampered state", () => {
    const { cookie, nonce } = makeGscState({ orgId: "o", projectId: "p", userId: "u" }, 1_000);
    expect(readGscState(cookie, nonce, 2_000)).toMatchObject({ orgId: "o", projectId: "p", userId: "u" });
    expect(readGscState(cookie, "other-nonce", 2_000)).toBeNull();
    expect(readGscState(cookie, nonce, 1_000 + 11 * 60_000)).toBeNull();
    expect(readGscState(`A${cookie.slice(1)}`, nonce, 2_000)).toBeNull();
    expect(readGscState(undefined, nonce)).toBeNull();
  });
  it("asks Google for offline, read-only access", () => {
    const url = new URL(gscAuthUrl("n1"));
    expect(url.searchParams.get("scope")).toContain("webmasters.readonly");
    expect(url.searchParams.get("access_type")).toBe("offline");
    expect(url.searchParams.get("state")).toBe("n1");
    expect(url.searchParams.get("redirect_uri")).toMatch(/\/api\/gsc\/callback$/);
  });
});

describe("Search Console client", () => {
  it("prefers a Domain property, then an exact URL-prefix one", () => {
    const sites = [
      { siteUrl: "https://www.acme.com/", permissionLevel: "siteOwner" },
      { siteUrl: "sc-domain:acme.com", permissionLevel: "siteFullUser" },
      { siteUrl: "https://other.com/", permissionLevel: "siteOwner" },
    ];
    expect(pickSite(sites, "acme.com")).toBe("sc-domain:acme.com");
    expect(pickSite(sites, "blog.acme.com")).toBe("sc-domain:acme.com");
    expect(pickSite(sites.slice(0, 1), "https://acme.com")).toBe("https://www.acme.com/");
    expect(pickSite(sites, "nothere.io")).toBeNull();
  });

  it("refuses a grant without Search Console access and reads the email", async () => {
    const payload = Buffer.from(JSON.stringify({ email: "owner@acme.com" })).toString("base64url");
    expect(emailFromIdToken(`h.${payload}.s`)).toBe("owner@acme.com");
    const f = vi.fn(async () => json({ refresh_token: "r", access_token: "a", scope: "openid email", id_token: `h.${payload}.s` }));
    await expect(exchangeCode("code", f as never)).rejects.toThrow(/not granted/);
  });

  it("parses the top queries", async () => {
    const f = vi.fn<(url: string) => Promise<Response>>(async () => json({ rows: [{ keys: ["best crm india"], clicks: 3.2, impressions: 120, position: 4.26 }, { keys: [""], impressions: 5 }] }));
    const q = await fetchTopQueries("a", "sc-domain:acme.com", "2026-07-01", "2026-09-27", f as never);
    expect(q).toEqual([{ query: "best crm india", clicks: 3, impressions: 120, position: 4.3 }]);
    expect(String(f.mock.calls[0][0])).toContain(encodeURIComponent("sc-domain:acme.com"));
  });

  it("syncs a connection into gsc_queries and records failures", async () => {
    const now = new Date("2026-10-01T00:00:00Z");
    expect(syncWindow(now)).toEqual({ start: "2026-06-30", end: "2026-09-28" });
    const { world: w, db } = makeWorld({ gsc_connections: [{ project_id: "p", site_url: "sc-domain:acme.com", refresh_token_enc: seal("rt") }], gsc_queries: [] });
    const f = vi.fn(async (url: string) =>
      String(url).includes("oauth2") ? json({ access_token: "a" }) : json({ rows: [{ keys: ["acme pricing"], clicks: 1, impressions: 50, position: 2 }] }),
    );
    expect(await syncGscConnection(db, "p", { now, fetch: f as never })).toEqual({ ok: true, queries: 1 });
    expect(w.tables.gsc_queries).toMatchObject([{ project_id: "p", query: "acme pricing", impressions: 50, period_days: 90, period_end: "2026-09-28" }]);
    expect(w.tables.gsc_connections[0].last_synced_at).toBe(now.toISOString());

    const revoked = vi.fn(async () => json({ error: "invalid_grant" }, 400));
    const r = await syncGscConnection(db, "p", { now, fetch: revoked as never });
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("Connect Search Console again") });
    expect(w.tables.gsc_connections[0].last_error).toContain("Connect Search Console again");
  });
});

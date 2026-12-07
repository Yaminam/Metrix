import { afterEach, describe, expect, it, vi } from "vitest";
import { randomBytes } from "node:crypto";
import { makeWorld } from "./runs-fake-db";

import { orgSharingActive, orgSharingAllowed } from "@/server/reports/share-access";
import { NO_BRANDING, loadBranding } from "@/lib/reports/branding";
import { revokeMemberGrants } from "@/lib/team/revoke-grants";
import { staffIdentityOk, staffUserIds } from "@/server/staff/staff";
import { makeGscState, readGscState } from "@/server/gsc/state";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("public share links follow the workspace's plan", () => {
  it("serves only paid, unsuspended workspaces", () => {
    expect(orgSharingActive({ plan: "pro", suspended_at: null })).toBe(true);
    expect(orgSharingActive({ plan: "trial", suspended_at: null })).toBe(false);
    expect(orgSharingActive({ plan: null, suspended_at: null })).toBe(false);
    expect(orgSharingActive({ plan: "pro", suspended_at: "2026-01-01" })).toBe(false);
    expect(orgSharingActive(null)).toBe(false);
  });
  it("reads the org row", async () => {
    const { db } = makeWorld({ orgs: [{ id: "o1", plan: "pro", suspended_at: null }, { id: "o2", plan: "trial", suspended_at: null }] });
    expect(await orgSharingAllowed(db, "o1")).toBe(true);
    expect(await orgSharingAllowed(db, "o2")).toBe(false);
    expect(await orgSharingAllowed(db, "missing")).toBe(false);
  });
});

describe("white-label branding is a paid feature", () => {
  const branding = { org_id: "o", display_name: "Northwind", logo_url: null, accent_color: "#112233", hide_platform_branding: true };
  it("applies on a paid plan", async () => {
    const { db } = makeWorld({ org_branding: [branding], orgs: [{ id: "o", plan: "pro" }] });
    expect(await loadBranding(db, "o")).toMatchObject({ displayName: "Northwind", hidePlatformBranding: true });
  });
  it("falls back to platform branding after a downgrade", async () => {
    const { db } = makeWorld({ org_branding: [branding], orgs: [{ id: "o", plan: "trial" }] });
    expect(await loadBranding(db, "o")).toEqual(NO_BRANDING);
  });
});

describe("a departing member's grants are revoked", () => {
  it("revokes their keys, the client access they granted and their pending invites, in this org only", async () => {
    const { db, world } = makeWorld({
      api_keys: [
        { id: "k1", org_id: "o", created_by: "u1", revoked_at: null },
        { id: "k2", org_id: "o", created_by: "u2", revoked_at: null },
        { id: "k3", org_id: "other", created_by: "u1", revoked_at: null },
      ],
      client_access: [
        { id: "c1", org_id: "o", invited_by: "u1", revoked_at: null },
        { id: "c2", org_id: "o", invited_by: "u2", revoked_at: null },
      ],
      org_invites: [
        { id: "i1", org_id: "o", invited_by: "u1", accepted_at: null, revoked_at: null },
        { id: "i2", org_id: "o", invited_by: "u1", accepted_at: "2026-01-01", revoked_at: null },
      ],
    });
    expect(await revokeMemberGrants(db, "o", "u1")).toEqual({ ok: true });
    const revoked = (t: string) => world.tables[t].filter((r) => r.revoked_at).map((r) => r.id);
    expect(revoked("api_keys")).toEqual(["k1"]);
    expect(revoked("client_access")).toEqual(["c1"]);
    expect(revoked("org_invites")).toEqual(["i1"]);
  });
});

describe("staff identity", () => {
  const base = { id: "11111111-1111-4111-8111-111111111111", email: "boss@co.com", email_confirmed_at: "2026-01-01" };
  it("keeps today's email-only behaviour when STAFF_USER_IDS is unset", () => {
    vi.stubEnv("STAFF_USER_IDS", "");
    expect(staffUserIds()).toBeNull();
    expect(staffIdentityOk(base)).toBe(true);
  });
  it("requires a confirmed address and no pending email change", () => {
    expect(staffIdentityOk({ ...base, email_confirmed_at: null })).toBe(false);
    expect(staffIdentityOk({ ...base, new_email: "other@x.com" })).toBe(false);
  });
  it("requires a linked identity carrying the same, not-unverified address", () => {
    expect(staffIdentityOk({ ...base, identities: [{ provider: "email", identity_data: { email: "Boss@co.com" } }] })).toBe(true);
    expect(staffIdentityOk({ ...base, identities: [{ provider: "email", identity_data: { email: "someone@else.com" } }] })).toBe(false);
    expect(staffIdentityOk({ ...base, identities: [{ provider: "google", identity_data: { email: "boss@co.com", email_verified: false } }] })).toBe(false);
    expect(staffIdentityOk({ ...base, identities: [{ provider: "google", identity_data: { email: "boss@co.com", email_verified: true } }] })).toBe(true);
  });
  it("when STAFF_USER_IDS is set, the account id must be listed too", () => {
    vi.stubEnv("STAFF_USER_IDS", ` ${base.id.toUpperCase()} , 22222222-2222-4222-8222-222222222222`);
    expect(staffIdentityOk(base)).toBe(true);
    expect(staffIdentityOk({ ...base, id: "33333333-3333-4333-8333-333333333333" })).toBe(false);
  });
});

describe("GSC OAuth state fails closed without a key", () => {
  it("refuses to sign or accept state when GSC_TOKEN_KEY is empty", () => {
    vi.stubEnv("GSC_TOKEN_KEY", randomBytes(32).toString("base64"));
    const { cookie, nonce } = makeGscState({ orgId: "o", projectId: "p", userId: "u" }, 1_000);
    expect(readGscState(cookie, nonce, 2_000)).not.toBeNull();
    vi.stubEnv("GSC_TOKEN_KEY", "");
    expect(readGscState(cookie, nonce, 2_000)).toBeNull();
    expect(() => makeGscState({ orgId: "o", projectId: "p", userId: "u" })).toThrow();
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const state = {
  user: { id: "u-actor", email: "owner@acme.io" } as { id: string; email: string } | null,
  role: "owner" as string | null,
  target: { role: "member" } as { role: string } | null,
  rpc: vi.fn<(name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>>(async () => ({ data: "invite-id", error: null })),
  memberWrites: [] as string[],
  rateOk: true,
  mail: vi.fn<(to: string, o: Record<string, unknown>) => Promise<{ ok: true }>>(async () => ({ ok: true as const })),
};

function userClient() {
  const table = (name: string) => {
    const q: Record<string, unknown> = {};
    let isSelfLookup = false;
    q.select = () => q;
    q.eq = (col: string, val: string) => {
      if (col === "user_id" && val === state.user?.id) isSelfLookup = true;
      return q;
    };
    q.maybeSingle = async () => (name === "org_members" ? { data: isSelfLookup ? (state.role ? { role: state.role } : null) : state.target } : { data: null });
    q.update = () => {
      state.memberWrites.push("update");
      return { eq: () => ({ eq: async () => ({ error: null }) }) };
    };
    q.delete = () => {
      state.memberWrites.push("delete");
      return { eq: () => ({ eq: async () => ({ error: null }) }) };
    };
    return q;
  };
  return { auth: { getUser: async () => ({ data: { user: state.user } }) }, from: table };
}

vi.mock("@/server/supabase/server", () => ({ createClient: async () => userClient() }));
vi.mock("@/server/supabase/service", () => ({
  createServiceClient: () => ({
    rpc: state.rpc,
    from: () => {
      const q: Record<string, unknown> = {};
      q.select = () => q;
      q.eq = () => q;
      q.is = () => q;
      q.update = () => q;
      q.maybeSingle = async () => ({ data: { name: "Acme", email: "new@x.io", role: "member", accepted_at: null, revoked_at: null } });
      return q;
    },
  }),
}));
vi.mock("@/server/security/rate-limit", () => ({ withinRateLimit: async () => state.rateOk }));
vi.mock("@/server/staff/admin-audit", () => ({ logAdminAction: async () => {} }));
vi.mock("@/server/email/messages", () => ({ sendTeamInviteEmail: (to: string, o: Record<string, unknown>) => state.mail(to, o) }));

import {
  canChangeRole,
  canInvite,
  canRemoveMember,
  hashInviteToken,
  inviteErrorCopy,
  looksLikeInviteToken,
  maskEmail,
  newInviteToken,
  normalizeInviteEmail,
} from "@/lib/team/invites";
import { acceptInviteById, acceptInviteByToken, changeMemberRole, inviteMember, removeMember, revokeInvite } from "@/app/(workspace)/orgs/[orgId]/settings/team-actions";

const ORG = "bbbbbbbb-0000-0000-0000-000000000001";
const OTHER = "aaaaaaaa-0000-0000-0000-000000000003";

beforeEach(() => {
  state.user = { id: "u-actor", email: "owner@acme.io" };
  state.role = "owner";
  state.target = { role: "member" };
  state.memberWrites = [];
  state.rateOk = true;
  state.rpc.mockClear();
  state.mail.mockClear();
  state.rpc.mockImplementation(async () => ({ data: "invite-id", error: null }));
});

describe("invite tokens", () => {
  it("are 192 bits, unique, and only the hash is derivable", () => {
    const a = newInviteToken();
    const b = newInviteToken();
    expect(a.token).not.toBe(b.token);
    expect(looksLikeInviteToken(a.token)).toBe(true);
    expect(a.hash).toBe(hashInviteToken(a.token));
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(a.hash).not.toContain(a.token);
  });
  it("rejects malformed tokens before any lookup", () => {
    for (const bad of ["", "short", "x".repeat(31), "x".repeat(33), "a b".padEnd(32, "c"), "../../etc/passwd".padEnd(32, "x")]) expect(looksLikeInviteToken(bad)).toBe(false);
  });
});

describe("email normalisation", () => {
  it("lowercases and trims", () => expect(normalizeInviteEmail("  New@X.io ")).toBe("new@x.io"));
  it("rejects junk, header-injection and multi-address input", () => {
    for (const bad of ["", "nope", "a@b", "a@b.c\nBcc: x@y.z", "a@b.co, c@d.co", "a b@c.co", "<a@b.co>", "a@b.co;c@d.co"]) expect(normalizeInviteEmail(bad)).toBeNull();
  });
  it("masks addresses for display to link holders", () => {
    expect(maskEmail("priya@acme.io")).toMatch(/^p\*+@acme\.io$/);
    expect(maskEmail("priya@acme.io")).not.toContain("riya");
  });
});

describe("role rules mirror the database", () => {
  it("only owners and admins invite", () => {
    expect(canInvite("owner")).toBe(true);
    expect(canInvite("admin")).toBe(true);
    expect(canInvite("member")).toBe(false);
    expect(canInvite(null)).toBe(false);
  });
  it("an admin cannot touch owners or grant owner", () => {
    expect(canChangeRole("admin", "owner", "member")).toBe(false);
    expect(canChangeRole("admin", "member", "owner")).toBe(false);
    expect(canChangeRole("admin", "member", "admin")).toBe(true);
    expect(canChangeRole("owner", "member", "owner")).toBe(true);
    expect(canChangeRole("member", "member", "admin")).toBe(false);
    expect(canChangeRole("owner", "admin", "admin")).toBe(false);
  });
  it("removal: owners only remove owners, anyone may leave", () => {
    expect(canRemoveMember("admin", "owner", false)).toBe(false);
    expect(canRemoveMember("owner", "owner", false)).toBe(true);
    expect(canRemoveMember("admin", "member", false)).toBe(true);
    expect(canRemoveMember("member", "member", false)).toBe(false);
    expect(canRemoveMember("member", "member", true)).toBe(true);
  });
  it("maps database codes to copy and hides unknown errors", () => {
    expect(inviteErrorCopy("invite_plan_required")).toMatch(/paid plans/);
    expect(inviteErrorCopy("P0001: invite_expired")).toMatch(/expired/);
    expect(inviteErrorCopy('relation "org_invites" does not exist')).toMatch(/couldn't complete/);
    expect(inviteErrorCopy(null)).toMatch(/couldn't complete/);
  });
});

describe("inviteMember", () => {
  it("refuses a plain member before touching the database", async () => {
    state.role = "member";
    const res = await inviteMember(ORG, "new@x.io", "member");
    expect(res.ok).toBe(false);
    expect(state.rpc).not.toHaveBeenCalled();
  });
  it("refuses a caller who is not in the org", async () => {
    state.role = null;
    const res = await inviteMember(ORG, "new@x.io", "member");
    expect(res.ok).toBe(false);
    expect(state.rpc).not.toHaveBeenCalled();
  });
  it("cannot invite as owner, and never trusts a role from the client", async () => {
    const res = await inviteMember(ORG, "new@x.io", "owner");
    expect(res.ok).toBe(false);
    expect(state.rpc).not.toHaveBeenCalled();
  });
  it("rejects a bad address without a database call", async () => {
    expect((await inviteMember(ORG, "a@b.co\nBcc: x@y.z", "member")).ok).toBe(false);
    expect(state.rpc).not.toHaveBeenCalled();
  });
  it("stores only the token hash and mails the raw link to the invited address", async () => {
    const res = await inviteMember(ORG, " New@X.io ", "admin");
    expect(res.ok).toBe(true);
    const args = state.rpc.mock.calls[0][1] as { p_token_hash: string; p_email: string; p_role: string; p_invited_by: string };
    expect(args.p_email).toBe("new@x.io");
    expect(args.p_role).toBe("admin");
    expect(args.p_invited_by).toBe("u-actor");
    expect(args.p_token_hash).toMatch(/^[0-9a-f]{64}$/);
    const [to, opts] = state.mail.mock.calls[0] as [string, { url: string }];
    expect(to).toBe("new@x.io");
    const token = opts.url.split("/invite/")[1];
    expect(hashInviteToken(token)).toBe(args.p_token_hash);
    expect(opts.url.startsWith("https://")).toBe(true);
    expect(opts.url).not.toContain("localhost");
  });
  it("shows the plan message when the workspace is on the free trial", async () => {
    state.rpc.mockImplementation(async () => ({ data: null, error: { message: "invite_plan_required" } }));
    const res = await inviteMember(ORG, "new@x.io", "member");
    expect(res).toEqual({ ok: false, error: expect.stringMatching(/paid plans/) });
    expect(state.mail).not.toHaveBeenCalled();
  });
  it("is rate limited", async () => {
    state.rateOk = false;
    const res = await inviteMember(ORG, "new@x.io", "member");
    expect(res.ok).toBe(false);
    expect(state.rpc).not.toHaveBeenCalled();
  });
});

describe("member changes", () => {
  it("an admin cannot demote or remove an owner", async () => {
    state.role = "admin";
    state.target = { role: "owner" };
    expect((await changeMemberRole(ORG, OTHER, "member")).ok).toBe(false);
    expect((await removeMember(ORG, OTHER)).ok).toBe(false);
    expect(state.memberWrites).toEqual([]);
  });
  it("an admin cannot grant owner", async () => {
    state.role = "admin";
    state.target = { role: "member" };
    expect((await changeMemberRole(ORG, OTHER, "owner")).ok).toBe(false);
    expect(state.memberWrites).toEqual([]);
  });
  it("an owner can promote a member", async () => {
    expect((await changeMemberRole(ORG, OTHER, "admin")).ok).toBe(true);
    expect(state.memberWrites).toEqual(["update"]);
  });
  it("rejects ids that are not UUIDs", async () => {
    expect((await removeMember(ORG, "not-a-uuid")).ok).toBe(false);
    expect((await revokeInvite(ORG, "1 or 1=1")).ok).toBe(false);
  });
  it("a plain member cannot revoke invitations", async () => {
    state.role = "member";
    expect((await revokeInvite(ORG, OTHER)).ok).toBe(false);
  });
});

describe("accepting", () => {
  it("needs a signed-in user", async () => {
    state.user = null;
    expect((await acceptInviteByToken(newInviteToken().token)).ok).toBe(false);
    expect(state.rpc).not.toHaveBeenCalled();
  });
  it("sends only the hash, and the signed-in user's id, never a client-supplied one", async () => {
    state.rpc.mockImplementation(async () => ({ data: { ok: true, org_id: ORG }, error: null }));
    const { token, hash } = newInviteToken();
    const res = await acceptInviteByToken(token);
    expect(res).toEqual({ ok: true, orgId: ORG });
    expect(state.rpc.mock.calls[0][1]).toEqual({ p_user_id: "u-actor", p_token_hash: hash, p_invite_id: null });
  });
  it("skips the database for a malformed token or id", async () => {
    expect((await acceptInviteByToken("../etc")).ok).toBe(false);
    expect((await acceptInviteById("nope")).ok).toBe(false);
    expect(state.rpc).not.toHaveBeenCalled();
  });
  it("turns a failed check into one neutral message", async () => {
    state.rpc.mockImplementation(async () => ({ data: { ok: false, error: "invite_email_mismatch" }, error: null }));
    const res = await acceptInviteByToken(newInviteToken().token);
    expect(res).toEqual({ ok: false, error: expect.stringMatching(/different email/) });
  });
});

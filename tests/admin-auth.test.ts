import { describe, expect, it } from "vitest";
import { createAdminSessionToken, hashAdminPassword, readAdminSessionToken, verifyAdminLogin, type AdminAccount } from "@/server/staff/admin-auth";
import { hashSetupToken, newSetupToken, normalizeLoginId, superAdminRemains } from "@/server/staff/staff-accounts";

const SECRET = "x".repeat(40);
const ENV = { ADMIN_SESSION_SECRET: SECRET };

// Accounts come from the staff_accounts table, through an injected lookup.
function account(password: string, id = "ops", role: AdminAccount["role"] = "billing"): AdminAccount {
  const { salt, hash } = hashAdminPassword(password);
  return { id, role, salt, hash };
}
const tableWith = (...rows: AdminAccount[]) => async (id: string) => rows.find((r) => r.id === id) ?? null;

describe("admin credentials", () => {
  it("accepts the right id + password (id is case-insensitive)", async () => {
    const lookup = tableWith(account("correct horse battery"));
    expect((await verifyAdminLogin(" OPS ", "correct horse battery", lookup))?.role).toBe("billing");
  });

  it("rejects a wrong password, an unknown id and an empty id", async () => {
    const lookup = tableWith(account("correct horse battery"));
    expect(await verifyAdminLogin("ops", "wrong", lookup)).toBeNull();
    expect(await verifyAdminLogin("nobody", "correct horse battery", lookup)).toBeNull();
    expect(await verifyAdminLogin("", "correct horse battery", lookup)).toBeNull();
  });

  it("never reads accounts from the environment", async () => {
    const { salt, hash } = hashAdminPassword("env-password-1");
    process.env.ADMIN_ACCOUNTS = `ops:super_admin:${salt}:${hash}`;
    try {
      expect(await verifyAdminLogin("ops", "env-password-1", tableWith())).toBeNull();
    } finally {
      delete process.env.ADMIN_ACCOUNTS;
    }
  });
});

describe("admin session token", () => {
  it("round-trips for a valid account", async () => {
    const a = account("pw-123456789");
    const token = createAdminSessionToken(a, ENV)!;
    expect((await readAdminSessionToken(token, tableWith(a), ENV))?.id).toBe("ops");
  });

  it("rejects a tampered, expired or unsigned token", async () => {
    const a = account("pw-123456789");
    const token = createAdminSessionToken(a, ENV)!;
    const [payload, mac] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(payload, "base64url").toString()), role: "super_admin" })).toString("base64url");
    expect(await readAdminSessionToken(`${forged}.${mac}`, tableWith({ ...a, role: "super_admin" }), ENV)).toBeNull();
    expect(await readAdminSessionToken(token, tableWith(a), ENV, Date.now() + 13 * 3600 * 1000)).toBeNull();
    expect(await readAdminSessionToken(token, tableWith(a), { ADMIN_SESSION_SECRET: "y".repeat(40) })).toBeNull();
  });

  it("is invalidated by removal, a role change or a password reset", async () => {
    const a = account("pw-123456789");
    const token = createAdminSessionToken(a, ENV)!;
    expect(await readAdminSessionToken(token, tableWith(), ENV)).toBeNull();
    expect(await readAdminSessionToken(token, tableWith({ ...a, role: "super_admin" }), ENV)).toBeNull();
    expect(await readAdminSessionToken(token, tableWith(account("new-password-99")), ENV)).toBeNull();
  });

  it("refuses to issue sessions without a strong secret", () => {
    expect(createAdminSessionToken(account("pw-123456789"), { ADMIN_SESSION_SECRET: "short" })).toBeNull();
  });
});

describe("staff account rules", () => {
  it("normalizes login ids and rejects ones the table would refuse", () => {
    expect(normalizeLoginId("  Jo@Haylow.ai ")).toBe("jo@haylow.ai");
    expect(normalizeLoginId("ab")).toBeNull();
    expect(normalizeLoginId("has space")).toBeNull();
    expect(normalizeLoginId("a:b")).toBeNull();
    expect(normalizeLoginId("a,b,c")).toBeNull();
  });

  it("stores only a hash of the setup token and expires it in 48 hours", () => {
    const now = Date.UTC(2026, 9, 16, 12);
    const { token, tokenHash, expiresAt } = newSetupToken(now);
    expect(tokenHash).toBe(hashSetupToken(token));
    expect(tokenHash).not.toContain(token);
    expect(new Date(expiresAt).getTime() - now).toBe(48 * 3600 * 1000);
  });

  it("always keeps one super admin who can sign in", () => {
    expect(superAdminRemains([{ role: "super_admin", has_password: true }])).toBe(true);
    expect(superAdminRemains([{ role: "super_admin", has_password: false }])).toBe(false);
    expect(superAdminRemains([{ role: "content", has_password: true }])).toBe(false);
    expect(superAdminRemains([])).toBe(false);
  });
});

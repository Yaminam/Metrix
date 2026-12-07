import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { ADMIN_BASE } from "@/server/staff/admin-path";
import type { StaffRole } from "@/server/staff/staff";

// Control-panel sign-in, deliberately separate from the customer app's
// Supabase login: being signed in on the main site grants nothing here, and a
// control-panel session grants nothing on the main site.
//
// Accounts live only in the staff_accounts table (src/server/staff/staff-accounts.ts,
// migration 0089). Super admins manage them from Security > Staff access; the
// first super admin is created with scripts/create-staff-account.mjs. Nothing
// about who can sign in is read from the environment, so no change needs a redeploy.
//
//   ADMIN_SESSION_SECRET=<32+ random bytes>        (signs the session cookie, set once)
//
// Roles are the same tiers as before (super_admin | billing | content | support).
// Removing an account, changing its role or changing its password invalidates
// its existing sessions on the next request.

export const ADMIN_SESSION_COOKIE = "gc_cp_session";
const SESSION_TTL_SECONDS = 12 * 60 * 60;
const SCRYPT_KEYLEN = 64;

export type AdminAccount = { id: string; role: StaffRole; salt: string; hash: string };

/** Looks up an account with a password by its lowercased login id. Injected so this file stays free of the DB client. */
export type AccountLookup = (id: string) => Promise<AdminAccount | null>;

export function hashAdminPassword(password: string, salt = randomBytes(16).toString("base64url")) {
  return { salt, hash: scryptSync(password, salt, SCRYPT_KEYLEN).toString("base64url") };
}

// Hashed once at load so an unknown id costs the same scrypt work as a wrong password.
const DUMMY = hashAdminPassword("not-a-real-password");

/** The account for this id + password, or null. Constant-time on the hash comparison. */
export async function verifyAdminLogin(id: string, password: string, lookup: AccountLookup): Promise<AdminAccount | null> {
  const loginId = id.trim().toLowerCase();
  const account = loginId ? await lookup(loginId) : null;
  const { salt, hash } = account ?? DUMMY;
  const expected = Buffer.from(hash, "base64url");
  const actual = scryptSync(password, salt, SCRYPT_KEYLEN);
  const match = expected.length === actual.length && timingSafeEqual(expected, actual);
  return account && match ? account : null;
}

function secret(env: Record<string, string | undefined> = process.env): string | null {
  const s = env.ADMIN_SESSION_SECRET ?? "";
  return s.length >= 32 ? s : null;
}

function sign(data: string, key: string) {
  return createHmac("sha256", key).update(data).digest("base64url");
}

// Ties a session to the account's current password hash, so a password change logs it out everywhere.
function fingerprint(account: AdminAccount, key: string) {
  return sign(`fp:${account.hash}`, key).slice(0, 16);
}

export function createAdminSessionToken(account: AdminAccount, env: Record<string, string | undefined> = process.env, now = Date.now()): string | null {
  const key = secret(env);
  if (!key) return null;
  const payload = Buffer.from(
    JSON.stringify({ id: account.id, role: account.role, fp: fingerprint(account, key), exp: Math.floor(now / 1000) + SESSION_TTL_SECONDS }),
  ).toString("base64url");
  return `${payload}.${sign(payload, key)}`;
}

/** The signed-in account, re-checked against the table on every request: a removed, re-roled or reset account fails here. */
export async function readAdminSessionToken(token: string | undefined, lookup: AccountLookup, env: Record<string, string | undefined> = process.env, now = Date.now()): Promise<AdminAccount | null> {
  const key = secret(env);
  if (!key || !token) return null;
  const [payload, mac] = token.split(".");
  if (!payload || !mac) return null;
  const expected = Buffer.from(sign(payload, key));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  let data: { id?: string; role?: string; fp?: string; exp?: number };
  try {
    data = JSON.parse(Buffer.from(payload, "base64url").toString());
  } catch {
    return null;
  }
  if (!data.exp || data.exp * 1000 <= now || !data.id) return null;
  const account = await lookup(data.id);
  if (!account || account.id !== data.id || account.role !== data.role || fingerprint(account, key) !== data.fp) return null;
  return account;
}

export async function getAdminSession(lookup: AccountLookup): Promise<AdminAccount | null> {
  return readAdminSessionToken((await cookies()).get(ADMIN_SESSION_COOKIE)?.value, lookup);
}

export async function setAdminSession(account: AdminAccount): Promise<boolean> {
  const token = createAdminSessionToken(account);
  if (!token) {
    console.error("[admin-auth] ADMIN_SESSION_SECRET is missing or shorter than 32 characters; control-panel sign-in is disabled.");
    return false;
  }
  (await cookies()).set(ADMIN_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    // Only ever sent to the control panel, never to the main app.
    path: ADMIN_BASE,
    maxAge: SESSION_TTL_SECONDS,
  });
  return true;
}

export async function clearAdminSession() {
  (await cookies()).set(ADMIN_SESSION_COOKIE, "", { path: ADMIN_BASE, maxAge: 0 });
}

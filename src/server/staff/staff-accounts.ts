import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { createServiceClient } from "@/server/supabase/service";
import type { AdminAccount } from "@/server/staff/admin-auth";
import type { StaffRole } from "@/server/staff/staff";

// Every control-panel account. Super admins manage them from the panel (Security > Staff access);
// the very first super admin, or a recovery one, comes from scripts/create-staff-account.mjs.
// See src/server/staff/admin-auth.ts and migration 0089.

export const STAFF_ROLES: StaffRole[] = ["super_admin", "billing", "content", "support"];
export const SETUP_LINK_TTL_HOURS = 48;
export const MIN_PASSWORD_LENGTH = 12;

/** Lowercased login id, or null when it can't be one. Same rules as the table's check constraint. */
export function normalizeLoginId(raw: string): string | null {
  const id = raw.trim().toLowerCase();
  return /^[a-z0-9._@+-]{3,64}$/.test(id) ? id : null;
}

export function isStaffRole(value: string): value is StaffRole {
  return (STAFF_ROLES as string[]).includes(value);
}

/** Only the sha256 of a setup token is stored, so a database read can't be turned into a working link. */
export function hashSetupToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function newSetupToken(now = Date.now()) {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashSetupToken(token), expiresAt: new Date(now + SETUP_LINK_TTL_HOURS * 3600 * 1000).toISOString() };
}

/**
 * Whether at least one super admin who can sign in is left after a change. Pure, so it is unit tested.
 * `rows` is the table as it would be after the change.
 */
export function superAdminRemains(rows: { role: string; has_password: boolean }[]) {
  return rows.some((r) => r.role === "super_admin" && r.has_password);
}

export type StaffAccountRow = {
  id: string;
  login_id: string;
  role: StaffRole;
  has_password: boolean;
  setup_expires_at: string | null;
  created_by: string;
  created_at: string;
  last_sign_in_at: string | null;
};

type DbRow = {
  id: string;
  login_id: string;
  role: string;
  password_salt: string | null;
  password_hash: string | null;
  setup_expires_at: string | null;
  created_by: string;
  created_at: string;
  last_sign_in_at: string | null;
};

const LIST_COLUMNS = "id, login_id, role, password_salt, password_hash, setup_expires_at, created_by, created_at, last_sign_in_at";

function toRow(r: DbRow): StaffAccountRow {
  return {
    id: r.id,
    login_id: r.login_id,
    role: isStaffRole(r.role) ? r.role : "support",
    has_password: !!r.password_hash,
    setup_expires_at: r.setup_expires_at,
    created_by: r.created_by,
    created_at: r.created_at,
    last_sign_in_at: r.last_sign_in_at,
  };
}

/** The sign-in account for a table login id, or null (unknown id, or no password chosen yet). */
export async function dbAdminAccount(loginId: string): Promise<AdminAccount | null> {
  const { data, error } = await createServiceClient()
    .from("staff_accounts")
    .select("login_id, role, password_salt, password_hash")
    .eq("login_id", loginId)
    .maybeSingle();
  if (error) {
    // Fail closed: a table problem must never let anyone in.
    console.error("[staff-accounts] lookup failed:", error.message);
    return null;
  }
  if (!data?.password_salt || !data.password_hash) return null;
  return { id: data.login_id, role: isStaffRole(data.role) ? data.role : "support", salt: data.password_salt, hash: data.password_hash };
}

export async function listStaffAccounts(): Promise<StaffAccountRow[]> {
  const { data, error } = await createServiceClient().from("staff_accounts").select(LIST_COLUMNS).order("created_at", { ascending: true });
  if (error) {
    console.error("[staff-accounts] list failed:", error.message);
    return [];
  }
  return ((data ?? []) as DbRow[]).map(toRow);
}

export async function staffAccountById(id: string): Promise<StaffAccountRow | null> {
  const { data } = await createServiceClient().from("staff_accounts").select(LIST_COLUMNS).eq("id", id).maybeSingle();
  return data ? toRow(data as DbRow) : null;
}

/** The pending account a setup token belongs to, if the link is still valid. */
export async function accountForSetupToken(token: string, now = Date.now()): Promise<StaffAccountRow | null> {
  if (!token || token.length > 200) return null;
  const { data } = await createServiceClient().from("staff_accounts").select(LIST_COLUMNS).eq("setup_token_hash", hashSetupToken(token)).maybeSingle();
  if (!data) return null;
  const row = toRow(data as DbRow);
  if (!row.setup_expires_at || new Date(row.setup_expires_at).getTime() <= now) return null;
  return row;
}

/** Role of every control-panel account that can sign in, for pages that label admins. */
export async function allAdminRoles(): Promise<Map<string, StaffRole>> {
  return new Map((await listStaffAccounts()).filter((r) => r.has_password).map((r) => [r.login_id, r.role]));
}

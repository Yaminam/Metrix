"use server";

import { revalidatePath } from "next/cache";
import { ADMIN_BASE, ADMIN_SETUP_PATH } from "@/server/staff/admin-path";
import { logAdminAction } from "@/server/staff/admin-audit";
import { authorizeStaff, type StaffRole } from "@/server/staff/staff";
import { isStaffRole, listStaffAccounts, newSetupToken, normalizeLoginId, staffAccountById, superAdminRemains, type StaffAccountRow } from "@/server/staff/staff-accounts";
import { createServiceClient } from "@/server/supabase/service";

// Managing control-panel accounts. Super admins only (the "staff.write" permission), checked on
// the server in every action. Changes take effect on the next request; nothing is redeployed.

type Result = { ok: true } | { ok: false; error: string };
// The page turns the path into a full link with the browser's own origin, so it is right on every host.
type LinkResult = { ok: true; setupPath: string; expiresAt: string } | { ok: false; error: string };

const PAGE = `${ADMIN_BASE}/security/staff-access`;

function setupPath(token: string) {
  return `${ADMIN_SETUP_PATH}?token=${encodeURIComponent(token)}`;
}

/** The table as it would look after replacing (or removing, with null) one row. */
async function rowsAfter(id: string, next: Pick<StaffAccountRow, "role" | "has_password"> | null) {
  const rows = await listStaffAccounts();
  return rows.flatMap((r) => (r.id !== id ? [r] : next ? [{ ...r, ...next }] : []));
}

/** Loads the target and applies the rules every change shares. */
async function target(id: string, actor: string): Promise<{ ok: true; row: StaffAccountRow } | { ok: false; error: string }> {
  const row = await staffAccountById(id);
  if (!row) return { ok: false, error: "That account no longer exists." };
  if (row.login_id === actor.trim().toLowerCase()) return { ok: false, error: "You can't change your own account. Ask another super admin." };
  return { ok: true, row };
}

export async function inviteStaff(rawLoginId: string, role: string): Promise<LinkResult> {
  const auth = await authorizeStaff("staff.write");
  if (!auth.ok) return auth;
  const loginId = normalizeLoginId(rawLoginId);
  if (!loginId) return { ok: false, error: "Use 3–64 characters: letters, numbers and . _ @ + - only." };
  if (!isStaffRole(role)) return { ok: false, error: "Pick a role." };

  const { token, tokenHash, expiresAt } = newSetupToken();
  const { error } = await createServiceClient().from("staff_accounts").insert({
    login_id: loginId,
    role,
    setup_token_hash: tokenHash,
    setup_expires_at: expiresAt,
    created_by: auth.email,
  });
  if (error) return { ok: false, error: error.code === "23505" ? "That ID is already taken." : "Couldn't add the account." };

  await logAdminAction(auth.email, null, "staff_invited", { login_id: loginId, role });
  revalidatePath(PAGE);
  return { ok: true, setupPath: setupPath(token), expiresAt };
}

export async function changeStaffRole(id: string, role: string): Promise<Result> {
  const auth = await authorizeStaff("staff.write");
  if (!auth.ok) return auth;
  if (!isStaffRole(role)) return { ok: false, error: "Pick a role." };
  const t = await target(id, auth.email);
  if (!t.ok) return t;
  if (t.row.role === role) return { ok: true };
  if (!superAdminRemains(await rowsAfter(id, { role: role as StaffRole, has_password: t.row.has_password }))) {
    return { ok: false, error: "This would leave no super admin who can sign in." };
  }

  const { error } = await createServiceClient().from("staff_accounts").update({ role, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return { ok: false, error: "Couldn't change the role." };

  await logAdminAction(auth.email, null, "staff_role_changed", { login_id: t.row.login_id, from: t.row.role, to: role });
  revalidatePath(PAGE);
  return { ok: true };
}

/** A fresh one-time link. Clears the current password, which also signs the account out everywhere. */
export async function reissueSetupLink(id: string): Promise<LinkResult> {
  const auth = await authorizeStaff("staff.write");
  if (!auth.ok) return auth;
  const t = await target(id, auth.email);
  if (!t.ok) return t;
  if (!superAdminRemains(await rowsAfter(id, { role: t.row.role, has_password: false }))) {
    return { ok: false, error: "This would leave no super admin who can sign in." };
  }

  const { token, tokenHash, expiresAt } = newSetupToken();
  const { error } = await createServiceClient()
    .from("staff_accounts")
    .update({ password_salt: null, password_hash: null, setup_token_hash: tokenHash, setup_expires_at: expiresAt, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return { ok: false, error: "Couldn't create a new link." };

  await logAdminAction(auth.email, null, t.row.has_password ? "staff_password_reset" : "staff_setup_link_reissued", { login_id: t.row.login_id });
  revalidatePath(PAGE);
  return { ok: true, setupPath: setupPath(token), expiresAt };
}

export async function removeStaff(id: string): Promise<Result> {
  const auth = await authorizeStaff("staff.write");
  if (!auth.ok) return auth;
  const t = await target(id, auth.email);
  if (!t.ok) return t;
  if (!superAdminRemains(await rowsAfter(id, null))) {
    return { ok: false, error: "This would leave no super admin who can sign in." };
  }

  const { error } = await createServiceClient().from("staff_accounts").delete().eq("id", id);
  if (error) return { ok: false, error: "Couldn't remove the account." };

  await logAdminAction(auth.email, null, "staff_removed", { login_id: t.row.login_id, role: t.row.role });
  revalidatePath(PAGE);
  return { ok: true };
}

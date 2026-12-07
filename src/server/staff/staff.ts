import { redirect } from "next/navigation";
import { createClient } from "@/server/supabase/server";
import { getAdminSession } from "@/server/staff/admin-auth";
import { dbAdminAccount } from "@/server/staff/staff-accounts";
import { ADMIN_LOGIN_PATH } from "@/server/staff/admin-path";

// Staff access is a server-only env allowlist, not an org role or a DB
// table - it's deliberately outside the org_members/RLS model so a platform
// staff member's access can never be granted or escalated through anything
// a customer (even an org owner) controls.
//
//   STAFF_EMAILS=a@x.com,b@x.com                     -> everyone super_admin
//   STAFF_ROLES=b@x.com:billing,c@x.com:support      -> per-person tier
//
// Anyone in STAFF_ROLES is staff too. An email in both keeps its STAFF_ROLES
// tier. Everyone can read everything; roles only gate what they can CHANGE.
//
//   STAFF_USER_IDS=<uuid>,<uuid>                     -> optional, recommended
//
// When STAFF_USER_IDS is set, the signed-in account's id must ALSO be listed:
// an email address can move between accounts (email change, deleted and
// re-registered account), a user id cannot. Unset keeps email-only matching so
// existing staff are not locked out, with a one-time server warning.
export type StaffRole = "super_admin" | "billing" | "content" | "support";
export type Permission = "orgs.write" | "billing.write" | "content.write" | "support.write" | "shares.revoke" | "staff.write";

const ROLE_PERMISSIONS: Record<StaffRole, Permission[]> = {
  super_admin: ["orgs.write", "billing.write", "content.write", "support.write", "shares.revoke", "staff.write"],
  billing: ["orgs.write", "billing.write"],
  content: ["content.write"],
  support: ["support.write", "shares.revoke"],
};
const ROLES = Object.keys(ROLE_PERMISSIONS) as StaffRole[];

function split(v: string | undefined) {
  return (v ?? "").split(",").map((e) => e.trim()).filter(Boolean);
}

export function staffRoleFor(email: string): StaffRole | null {
  const target = email.toLowerCase();
  for (const entry of split(process.env.STAFF_ROLES)) {
    const [e, r] = entry.split(":").map((x) => x.trim());
    if (e?.toLowerCase() === target) return ROLES.includes(r as StaffRole) ? (r as StaffRole) : "support"; // unknown tier → least privilege
  }
  if (split(process.env.STAFF_EMAILS).some((e) => e.toLowerCase() === target)) return "super_admin";
  return null;
}

export function roleHas(role: StaffRole, perm: Permission) {
  return ROLE_PERMISSIONS[role].includes(perm);
}

export function staffRoleCounts(): Record<StaffRole, number> {
  const counts: Record<StaffRole, number> = { super_admin: 0, billing: 0, content: 0, support: 0 };
  const seen = new Set<string>();
  for (const entry of split(process.env.STAFF_ROLES)) {
    const [e] = entry.split(":");
    const email = e.trim().toLowerCase();
    const role = staffRoleFor(email);
    if (role && !seen.has(email)) {
      seen.add(email);
      counts[role]++;
    }
  }
  for (const e of split(process.env.STAFF_EMAILS)) {
    const email = e.toLowerCase();
    if (!seen.has(email)) {
      seen.add(email);
      counts.super_admin++;
    }
  }
  return counts;
}

export type StaffCandidate = {
  id: string;
  email?: string | null;
  email_confirmed_at?: string | null;
  new_email?: string | null;
  identities?: { provider?: string; identity_data?: Record<string, unknown> | null }[] | null;
};

let warnedNoUserIds = false;

/** The STAFF_USER_IDS allowlist, or null when it is not configured. */
export function staffUserIds(env: Record<string, string | undefined> = process.env): Set<string> | null {
  const ids = split(env.STAFF_USER_IDS).map((x) => x.toLowerCase());
  return ids.length ? new Set(ids) : null;
}

/**
 * Whether this account's identity is strong enough to be matched by email. Pure, so it is unit tested.
 * - the address is confirmed (with "Confirm email" off anyone could sign up as a listed staff email);
 * - no email change is pending on the account;
 * - when the account has linked identities, one of them carries this same address and does not say it
 *   is unverified (guards an address swapped in without any identity provider having seen it);
 * - when STAFF_USER_IDS is set, the account id is in it.
 */
export function staffIdentityOk(user: StaffCandidate | null | undefined, env: Record<string, string | undefined> = process.env): boolean {
  if (!user?.email || !user.email_confirmed_at) return false;
  if (user.new_email) return false;
  const email = user.email.trim().toLowerCase();
  if (user.identities && user.identities.length > 0) {
    const verified = user.identities.some((i) => {
      const d = i.identity_data ?? {};
      // The "email" identity is covered by email_confirmed_at (older accounts may carry a stale
      // email_verified:false there); a social login must not say its address is unverified.
      return String(d.email ?? "").trim().toLowerCase() === email && (i.provider === "email" || d.email_verified !== false);
    });
    if (!verified) return false;
  }
  const ids = staffUserIds(env);
  if (ids) return ids.has(user.id.toLowerCase());
  return true;
}

/**
 * The control-panel user, from the panel's own sign-in (src/server/staff/admin-auth.ts),
 * never from the main app's Supabase session. `email` carries the admin id so
 * existing callers (audit actor, UI) keep working.
 */
export async function getStaffUser() {
  const account = await getAdminSession(dbAdminAccount);
  if (!account) return null;
  return { id: account.id, email: account.id, staffRole: account.role };
}

/**
 * Whether the signed-in MAIN-APP account is on the staff email allowlist. Only for
 * customer-app perks (e.g. the rate-limit exemption); it never opens the control panel.
 */
export async function getAppStaffUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) return null;
  const role = staffRoleFor(user.email);
  if (!role) return null;
  if (!staffUserIds() && !warnedNoUserIds) {
    warnedNoUserIds = true;
    console.warn("[staff] STAFF_USER_IDS is not set: staff access is matched by email only. Set STAFF_USER_IDS to the staff accounts' user ids.");
  }
  if (!staffIdentityOk(user as StaffCandidate)) return null;
  return Object.assign(user, { staffRole: role });
}

export type StaffAuth = { ok: true; email: string; role: StaffRole } | { ok: false; error: string };

/** Server-action gate: staff AND holding the permission. Never trust the UI. */
export async function authorizeStaff(perm: Permission): Promise<StaffAuth> {
  const user = await getStaffUser();
  if (!user?.email) return { ok: false, error: "Not authorized." };
  if (!roleHas(user.staffRole, perm)) return { ok: false, error: `Your staff role (${user.staffRole.replace("_", " ")}) can't do this.` };
  return { ok: true, email: user.email, role: user.staffRole };
}

/**
 * Page-level staff gate. Call it first in EVERY page under src/app/(staff)/staff.
 * The layout also checks, but a layout does not gate the pages below it in a
 * partial render, and these pages read with the service-role client. Anyone
 * without a control-panel session is sent to the panel's own sign-in page.
 */
export async function requireStaffPage() {
  const user = await getStaffUser();
  if (!user) redirect(ADMIN_LOGIN_PATH);
  return user;
}

import { createHash, randomBytes } from "crypto";

// Pure rules for team invitations. The database enforces the same rules
// (migration 0060); these exist so the app can show the right message early and so
// the rules can be unit tested without a database.

export type OrgRole = "owner" | "admin" | "member";
export type InviteRole = "admin" | "member";

export const INVITE_TTL_DAYS = 7;

/** A fresh, unguessable token (192 bits). Only its hash is stored. */
export function newInviteToken(): { token: string; hash: string } {
  const token = randomBytes(24).toString("base64url");
  return { token, hash: hashInviteToken(token) };
}

export function hashInviteToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Tokens are base64url, 32 characters. Anything else cannot be ours, skip the lookup. */
export function looksLikeInviteToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{32}$/.test(token);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeInviteEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  if (email.length < 3 || email.length > 254 || !EMAIL_RE.test(email)) return null;
  // No control characters: the address ends up in a mail header.
  if (/[\u0000-\u001f\u007f<>,;"]/.test(email)) return null;
  return email;
}

export function isInviteRole(role: string): role is InviteRole {
  return role === "admin" || role === "member";
}

/** Owners and admins may invite; nobody else. */
export function canInvite(actor: OrgRole | null | undefined): boolean {
  return actor === "owner" || actor === "admin";
}

/**
 * Whether `actor` may change `target` to `next`. Mirrors the RLS in 0051:
 * only an owner touches an owner row or writes the owner role, an admin manages
 * members and other admins, a member manages nobody.
 */
export function canChangeRole(actor: OrgRole | null | undefined, target: OrgRole, next: OrgRole): boolean {
  if (actor !== "owner" && actor !== "admin") return false;
  if (actor !== "owner" && (target === "owner" || next === "owner")) return false;
  return target !== next;
}

/** Whether `actor` may remove `target`. Owners are removed by owners only; the last owner is protected in the database. */
export function canRemoveMember(actor: OrgRole | null | undefined, target: OrgRole, isSelf: boolean): boolean {
  if (isSelf) return true; // leaving; the database still keeps at least one owner
  if (actor !== "owner" && actor !== "admin") return false;
  if (target === "owner" && actor !== "owner") return false;
  return true;
}

/** Stable database error codes to customer copy. Unknown errors get the generic line. */
export const INVITE_ERROR_COPY: Record<string, string> = {
  invite_plan_required: "Team members are available on paid plans. Upgrade to invite your team.",
  invite_seat_limit: "This workspace has no free seats on its current plan. Ask the owner to upgrade.",
  invite_forbidden: "Only an owner or admin can invite people.",
  invite_role_invalid: "Choose a valid role.",
  invite_email_invalid: "Enter a valid email address.",
  invite_already_member: "That person is already in this workspace.",
  invite_limit: "This workspace has too many pending invitations. Revoke a few and try again.",
  invite_invalid: "This invitation is no longer valid. Ask for a new one.",
  invite_expired: "This invitation has expired. Ask for a new one.",
  invite_email_mismatch: "This invitation was sent to a different email address. Sign in with the address it was sent to.",
  invite_unconfirmed: "Confirm your email address first, then open the invitation again.",
};

export const GENERIC_INVITE_ERROR = "We couldn't complete that. Please try again.";

/** Postgres raises `invite_*` codes as the message; pull the code out of whatever wrapper carries it. */
export function inviteErrorCopy(message: string | null | undefined): string {
  const code = (message ?? "").match(/invite_[a-z_]+/)?.[0];
  return (code && INVITE_ERROR_COPY[code]) || GENERIC_INVITE_ERROR;
}

/** Shows enough to recognise the address without publishing it to anyone holding a link. */
export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "";
  const head = local.slice(0, 1);
  return `${head}${"*".repeat(Math.max(2, Math.min(6, local.length - 1)))}@${domain}`;
}

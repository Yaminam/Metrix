"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/server/supabase/server";
import { createServiceClient } from "@/server/supabase/service";
import { requireOrgMember } from "@/server/auth/action-guards";
import { withinRateLimit } from "@/server/security/rate-limit";
import { logAdminAction } from "@/server/staff/admin-audit";
import { sendTeamInviteEmail } from "@/server/email/messages";
import { SITE_URL } from "@/config/site";
import {
  INVITE_TTL_DAYS,
  canChangeRole,
  canInvite,
  canRemoveMember,
  hashInviteToken,
  inviteErrorCopy,
  isInviteRole,
  looksLikeInviteToken,
  newInviteToken,
  normalizeInviteEmail,
  type OrgRole,
} from "@/lib/team/invites";
import { revokeMemberGrants } from "@/lib/team/revoke-grants";
import { userError } from "@/lib/user-error";

type Result = { ok: true; message?: string } | { ok: false; error: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Team management. Every action re-derives who the caller is and what role they hold
// in THIS org from the database; nothing about the caller's role comes from the client.
// Invitation rows are written only through the service role, after these checks.
async function actor(orgId: string) {
  const supabase = await createClient();
  const guard = await requireOrgMember(supabase, orgId);
  if (!guard.ok) return guard;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: member } = await supabase.from("org_members").select("role").eq("org_id", orgId).eq("user_id", guard.userId).maybeSingle();
  return { ok: true as const, supabase, userId: guard.userId, email: user?.email ?? "", role: (member?.role ?? null) as OrgRole | null };
}

async function sendInvite(orgId: string, from: { userId: string; email: string }, email: string, role: "admin" | "member"): Promise<Result> {
  const service = createServiceClient();
  const { token, hash } = newInviteToken();
  const { error } = await service.rpc("create_org_invite", { p_org_id: orgId, p_email: email, p_role: role, p_token_hash: hash, p_invited_by: from.userId });
  if (error) return { ok: false, error: inviteErrorCopy(error.message) };

  const { data: org } = await service.from("orgs").select("name").eq("id", orgId).maybeSingle();
  const res = await sendTeamInviteEmail(email, {
    url: `${SITE_URL}/invite/${token}`,
    workspace: org?.name ?? "a workspace",
    from: from.email || "A teammate",
    role,
    days: INVITE_TTL_DAYS,
  });
  if (!res.ok && !res.skipped) return { ok: false, error: "The invitation was saved but the email couldn't be sent. Use Resend in a few minutes." };
  await logAdminAction(from.email, orgId, "team_invite_sent", { role, to: email.replace(/^(.).*(@.*)$/, "$1***$2") });
  return { ok: true, message: res.ok ? `Invitation sent to ${email}.` : "Invitation created. Email isn't configured on this server." };
}

export async function inviteMember(orgId: string, rawEmail: string, role: string): Promise<Result> {
  const a = await actor(orgId);
  if (!a.ok) return a;
  if (!canInvite(a.role)) return { ok: false, error: inviteErrorCopy("invite_forbidden") };
  const email = normalizeInviteEmail(rawEmail);
  if (!email) return { ok: false, error: inviteErrorCopy("invite_email_invalid") };
  if (!isInviteRole(role)) return { ok: false, error: inviteErrorCopy("invite_role_invalid") };
  if (!(await withinRateLimit(`team-invite:${a.userId}`, 20, 3600))) return { ok: false, error: "You've sent a lot of invitations this hour. Try again later." };
  if (!(await withinRateLimit(`team-invite-org:${orgId}`, 60, 86_400))) return { ok: false, error: "This workspace reached today's invitation limit. Try again tomorrow." };

  const res = await sendInvite(orgId, { userId: a.userId, email: a.email }, email, role);
  revalidatePath(`/orgs/${orgId}/settings`);
  return res;
}

/** Sends a fresh link to the same address and role. The old link stops working. */
export async function resendInvite(orgId: string, inviteId: string): Promise<Result> {
  const a = await actor(orgId);
  if (!a.ok) return a;
  if (!canInvite(a.role) || !UUID_RE.test(inviteId)) return { ok: false, error: inviteErrorCopy("invite_forbidden") };
  if (!(await withinRateLimit(`team-invite:${a.userId}`, 20, 3600))) return { ok: false, error: "You've sent a lot of invitations this hour. Try again later." };

  const service = createServiceClient();
  const { data: inv } = await service
    .from("org_invites")
    .select("email, role, accepted_at, revoked_at")
    .eq("id", inviteId)
    .eq("org_id", orgId)
    .maybeSingle();
  if (!inv || inv.accepted_at || inv.revoked_at) return { ok: false, error: inviteErrorCopy("invite_invalid") };

  const res = await sendInvite(orgId, { userId: a.userId, email: a.email }, inv.email as string, inv.role as "admin" | "member");
  revalidatePath(`/orgs/${orgId}/settings`);
  return res;
}

export async function revokeInvite(orgId: string, inviteId: string): Promise<Result> {
  const a = await actor(orgId);
  if (!a.ok) return a;
  if (!canInvite(a.role) || !UUID_RE.test(inviteId)) return { ok: false, error: inviteErrorCopy("invite_forbidden") };
  const service = createServiceClient();
  const { error } = await service
    .from("org_invites")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", inviteId)
    .eq("org_id", orgId)
    .is("accepted_at", null)
    .is("revoked_at", null);
  if (error) return { ok: false, error: userError(error.message) };
  await logAdminAction(a.email, orgId, "team_invite_revoked", { inviteId });
  revalidatePath(`/orgs/${orgId}/settings`);
  return { ok: true, message: "Invitation revoked." };
}

export async function changeMemberRole(orgId: string, targetUserId: string, nextRole: string): Promise<Result> {
  const a = await actor(orgId);
  if (!a.ok) return a;
  if (!UUID_RE.test(targetUserId) || !["owner", "admin", "member"].includes(nextRole)) return { ok: false, error: "Choose a valid role." };
  const { data: target } = await a.supabase.from("org_members").select("role").eq("org_id", orgId).eq("user_id", targetUserId).maybeSingle();
  if (!target) return { ok: false, error: "That person isn't in this workspace." };
  if (!canChangeRole(a.role, target.role as OrgRole, nextRole as OrgRole)) return { ok: false, error: "You don't have permission to make that change." };

  // RLS (0051) and the last-owner trigger enforce the same rules again in the database.
  const { error } = await a.supabase.from("org_members").update({ role: nextRole }).eq("org_id", orgId).eq("user_id", targetUserId);
  if (error) return { ok: false, error: /at least one owner/i.test(error.message) ? "A workspace must keep at least one owner." : "You don't have permission to make that change." };
  // A demoted owner/admin can no longer hand out access, so what they handed out ends too (0086 trigger repeats this).
  if ((target.role === "owner" || target.role === "admin") && nextRole === "member") {
    await revokeMemberGrants(createServiceClient(), orgId, targetUserId);
  }
  await logAdminAction(a.email, orgId, "team_role_changed", { targetUserId, from: target.role, to: nextRole });
  revalidatePath(`/orgs/${orgId}/settings`);
  return { ok: true, message: "Role updated." };
}

export async function removeMember(orgId: string, targetUserId: string): Promise<Result> {
  const a = await actor(orgId);
  if (!a.ok) return a;
  if (!UUID_RE.test(targetUserId)) return { ok: false, error: "That person isn't in this workspace." };
  const { data: target } = await a.supabase.from("org_members").select("role").eq("org_id", orgId).eq("user_id", targetUserId).maybeSingle();
  if (!target) return { ok: false, error: "That person isn't in this workspace." };
  const isSelf = targetUserId === a.userId;
  if (!canRemoveMember(a.role, target.role as OrgRole, isSelf)) return { ok: false, error: "You don't have permission to remove that person." };

  const { error } = await a.supabase.from("org_members").delete().eq("org_id", orgId).eq("user_id", targetUserId);
  if (error) return { ok: false, error: /at least one owner/i.test(error.message) ? "A workspace must keep at least one owner. Make someone else an owner first." : "You don't have permission to remove that person." };
  // Leaving or being removed ends what this person handed out: their API keys, the client access they
  // granted and their unaccepted invitations (0086 repeats this in a trigger for other removal paths).
  await revokeMemberGrants(createServiceClient(), orgId, targetUserId);
  await logAdminAction(a.email, orgId, isSelf ? "team_member_left" : "team_member_removed", { targetUserId });
  revalidatePath(`/orgs/${orgId}/settings`);
  return { ok: true, message: isSelf ? "You left the workspace." : "Member removed." };
}

/** Accepts the invitation behind a link. The database checks the token, expiry, single use and that the email matches. */
export async function acceptInviteByToken(token: string): Promise<{ ok: true; orgId: string } | { ok: false; error: string }> {
  if (!looksLikeInviteToken(token)) return { ok: false, error: inviteErrorCopy("invite_invalid") };
  return accept({ tokenHash: hashInviteToken(token) });
}

/** Accepts an invitation from the signed-in user's own pending list. */
export async function acceptInviteById(inviteId: string): Promise<{ ok: true; orgId: string } | { ok: false; error: string }> {
  if (!UUID_RE.test(inviteId)) return { ok: false, error: inviteErrorCopy("invite_invalid") };
  return accept({ inviteId });
}

async function accept(by: { tokenHash?: string; inviteId?: string }): Promise<{ ok: true; orgId: string } | { ok: false; error: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in to accept the invitation." };
  if (!(await withinRateLimit(`team-accept:${user.id}`, 20, 3600))) return { ok: false, error: "Too many attempts. Try again later." };

  const { data, error } = await createServiceClient().rpc("accept_org_invite", {
    p_user_id: user.id,
    p_token_hash: by.tokenHash ?? null,
    p_invite_id: by.inviteId ?? null,
  });
  const res = data as { ok?: boolean; org_id?: string; error?: string } | null;
  if (error || !res?.ok || !res.org_id) return { ok: false, error: inviteErrorCopy(res?.error ?? error?.message) };
  await logAdminAction(user.email ?? "", res.org_id, "team_invite_accepted", {});
  return { ok: true, orgId: res.org_id };
}

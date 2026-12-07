import "server-only";
import { createServiceClient } from "@/server/supabase/service";
import type { OrgRole } from "@/lib/team/invites";

export type TeamMember = { userId: string; email: string; role: OrgRole; joinedAt: string };
export type TeamInvite = { id: string; email: string; role: "admin" | "member"; expiresAt: string; createdAt: string };

/**
 * Members with their emails, and pending invitations. Emails live in auth.users, which
 * only the service role can read, so the caller MUST have verified the viewer belongs to
 * `orgId` first. Invitations are returned to owners/admins only.
 */
export async function loadTeam(orgId: string, viewerCanManage: boolean): Promise<{ members: TeamMember[]; invites: TeamInvite[] }> {
  const service = createServiceClient();
  const { data: rows } = await service.from("org_members").select("user_id, role, created_at").eq("org_id", orgId).order("created_at").limit(200);

  const members: TeamMember[] = [];
  for (const r of rows ?? []) {
    const { data } = await service.auth.admin.getUserById(r.user_id as string);
    members.push({ userId: r.user_id as string, email: data.user?.email ?? "Unknown", role: r.role as OrgRole, joinedAt: r.created_at as string });
  }

  let invites: TeamInvite[] = [];
  if (viewerCanManage) {
    const { data } = await service
      .from("org_invites")
      .select("id, email, role, expires_at, created_at")
      .eq("org_id", orgId)
      .is("accepted_at", null)
      .is("revoked_at", null)
      .order("created_at", { ascending: false })
      .limit(100);
    invites = (data ?? []).map((i) => ({ id: i.id as string, email: i.email as string, role: i.role as "admin" | "member", expiresAt: i.expires_at as string, createdAt: i.created_at as string }));
  }
  return { members, invites };
}

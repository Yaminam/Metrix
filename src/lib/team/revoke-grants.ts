import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * What a person handed out while they were in a workspace, taken back when they leave or are removed:
 * the API keys they created, the client-portal access they granted and the invitations they sent that
 * nobody accepted yet. Without this, a removed admin's key would keep reading the workspace's data.
 * Service-role client; the caller has already checked the removal was allowed. Migration 0086 does the
 * same in a trigger on org_members, so every removal path (staff tools, account deletion) is covered too.
 */
export async function revokeMemberGrants(service: SupabaseClient, orgId: string, userId: string, now = new Date()): Promise<{ ok: boolean }> {
  const at = now.toISOString();
  const results = await Promise.all([
    service.from("api_keys").update({ revoked_at: at }).eq("org_id", orgId).eq("created_by", userId).is("revoked_at", null),
    service.from("client_access").update({ revoked_at: at }).eq("org_id", orgId).eq("invited_by", userId).is("revoked_at", null),
    service.from("org_invites").update({ revoked_at: at }).eq("org_id", orgId).eq("invited_by", userId).is("accepted_at", null).is("revoked_at", null),
  ]);
  const failed = results.find((r) => r?.error);
  if (failed) console.error("revokeMemberGrants failed:", failed.error?.message);
  return { ok: !failed };
}

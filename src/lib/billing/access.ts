import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Paying commits the money of the person whose account pays for the workspace (0076), so only that
 * person may pay, renew or cancel. Other owners, admins and members see who it is billed to.
 */
export async function canManageBilling(supabase: SupabaseClient, orgId: string, userId: string | undefined): Promise<boolean> {
  if (!userId) return false;
  const { data } = await supabase.from("orgs").select("billing_accounts(owner_id)").eq("id", orgId).maybeSingle();
  const account = data?.billing_accounts as { owner_id: string | null } | { owner_id: string | null }[] | null | undefined;
  const ownerId = Array.isArray(account) ? account[0]?.owner_id : account?.owner_id;
  return Boolean(ownerId && ownerId === userId);
}

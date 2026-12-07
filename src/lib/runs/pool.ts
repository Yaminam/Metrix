import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Every workspace that spends from one credit pool: all workspaces on the billing account (0076).
 * `orgId` (when given) is always included, so a workspace without an account still counts itself.
 */
export async function billingAccountOrgIds(db: SupabaseClient, orgId: string | null, accountId: string | null | undefined): Promise<string[]> {
  const own = orgId ? [orgId] : [];
  if (!accountId) return own;
  const { data } = await db.from("orgs").select("id").eq("billing_account_id", accountId);
  const ids = (data ?? []).map((o) => o.id as string);
  return orgId && !ids.includes(orgId) ? [...ids, orgId] : ids;
}

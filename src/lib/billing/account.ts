import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * The plan, paid term and credits belong to a billing account: one per person (0076). Every workspace
 * points at the account that pays for it, and its own billing columns are a synced copy. The database
 * credit and term functions accept a workspace id or an account id and work on the account's pool.
 */

/** The account that pays for a workspace. */
export async function accountIdForOrg(db: SupabaseClient, orgId: string): Promise<string | null> {
  const { data } = await db.from("orgs").select("billing_account_id").eq("id", orgId).maybeSingle();
  return (data?.billing_account_id as string | undefined) ?? null;
}

/** The person's own account, created on first use (service role only). */
export async function ensureAccountForUser(service: SupabaseClient, userId: string): Promise<string> {
  const { data, error } = await service.rpc("billing_ensure_account", { p_user: userId });
  if (error || !data) throw new Error(`billing account: ${error?.message ?? "not created"}`);
  return data as string;
}

/** Only the person who pays may buy, renew or cancel: their money, their plan. */
export async function ownsAccount(db: SupabaseClient, accountId: string, userId: string | undefined): Promise<boolean> {
  if (!userId) return false;
  const { data } = await db.from("billing_accounts").select("owner_id").eq("id", accountId).maybeSingle();
  return Boolean(data && data.owner_id === userId);
}

/** Every workspace an account pays for. */
export async function accountOrgIds(db: SupabaseClient, accountId: string): Promise<string[]> {
  const { data } = await db.from("orgs").select("id").eq("billing_account_id", accountId);
  return (data ?? []).map((o) => o.id as string);
}

/** The email of the person who pays (for "Billed to" and billing emails). */
export async function accountOwnerEmail(service: SupabaseClient, accountId: string): Promise<string | null> {
  const { data } = await service.from("billing_accounts").select("owner_id").eq("id", accountId).maybeSingle();
  if (!data?.owner_id) return null;
  const { data: u } = await service.auth.admin.getUserById(data.owner_id as string);
  return u.user?.email ?? null;
}

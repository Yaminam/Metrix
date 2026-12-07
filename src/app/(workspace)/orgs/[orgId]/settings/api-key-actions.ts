"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/server/supabase/server";
import { createServiceClient } from "@/server/supabase/service";
import { withinRateLimit } from "@/server/security/rate-limit";
import { generateKey, MAX_KEYS_PER_ORG } from "@/server/public-api/keys";
import { reportsAllowed } from "@/lib/reports/plan-gate";
import { logAdminAction } from "@/server/staff/admin-audit";

type Fail = { ok: false; error: string };

// Creating a key needs a paid plan; revoking one never does, so a workspace that downgraded can still
// take its keys down (they stop working on a free plan anyway, see lib/api/keys.ts).
async function requireAdmin(orgId: string, opts: { paidPlan: boolean } = { paidPlan: true }): Promise<{ ok: true; userId: string; email: string } | Fail> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in again." };
  const [{ data: member }, { data: org }] = await Promise.all([
    supabase.from("org_members").select("role").eq("org_id", orgId).eq("user_id", user.id).maybeSingle(),
    supabase.from("orgs").select("plan").eq("id", orgId).maybeSingle(),
  ]);
  if (member?.role !== "owner" && member?.role !== "admin") return { ok: false, error: "Only workspace owners and admins can manage API keys." };
  if (opts.paidPlan && !reportsAllowed(org?.plan as string)) return { ok: false, error: "The API is included on paid plans. Upgrade to unlock it." };
  return { ok: true, userId: user.id, email: user.email ?? user.id };
}

/** Creates a read-only API key. The full key is returned once and never stored. */
export async function createApiKey(orgId: string, name: string): Promise<{ ok: true; key: string } | Fail> {
  const auth = await requireAdmin(orgId);
  if (!auth.ok) return auth;
  const label = String(name ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
  if (!label) return { ok: false, error: "Give the key a name, e.g. 'Looker Studio'." };
  if (!(await withinRateLimit(`api-key:${auth.userId}`, 20, 3600))) return { ok: false, error: "Please try again in a little while." };

  const db = createServiceClient();
  const { count } = await db.from("api_keys").select("id", { count: "exact", head: true }).eq("org_id", orgId).is("revoked_at", null);
  if ((count ?? 0) >= MAX_KEYS_PER_ORG) return { ok: false, error: `A workspace can have up to ${MAX_KEYS_PER_ORG} active keys. Revoke one first.` };

  const k = generateKey();
  const { error } = await db.from("api_keys").insert({ org_id: orgId, name: label, prefix: k.prefix, key_hash: k.hash, created_by: auth.userId });
  if (error) {
    console.error("createApiKey failed:", error.message);
    return { ok: false, error: "Could not create the key. Please try again." };
  }
  await logAdminAction(auth.email, orgId, "api_key_created", { name: label, prefix: k.prefix }).catch(() => null);
  revalidatePath(`/orgs/${orgId}/settings`);
  return { ok: true, key: k.key };
}

export async function revokeApiKey(orgId: string, keyId: string): Promise<{ ok: true } | Fail> {
  const auth = await requireAdmin(orgId, { paidPlan: false });
  if (!auth.ok) return auth;
  const { error } = await createServiceClient().from("api_keys").update({ revoked_at: new Date().toISOString() }).eq("id", keyId).eq("org_id", orgId).is("revoked_at", null);
  if (error) return { ok: false, error: "Could not revoke the key. Please try again." };
  await logAdminAction(auth.email, orgId, "api_key_revoked", { key: keyId }).catch(() => null);
  revalidatePath(`/orgs/${orgId}/settings`);
  return { ok: true };
}

import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { reportsAllowed } from "@/lib/reports/plan-gate";

/**
 * Read-only client portal. A client is a signed-in user whose CONFIRMED email has an active client_access
 * row for a brand. They are not workspace members; the portal reads with the service role, so every read
 * here is scoped to a brand the client was granted. Paid plans only, like reports.
 */

export const MAX_CLIENTS_PER_BRAND = 10;

export type ClientUser = { id: string; email?: string | null; email_confirmed_at?: string | null };
export type ClientBrand = { accessId: string; projectId: string; orgId: string; brandName: string; domain: string | null };

/** Only a confirmed address counts: otherwise anyone could sign up with a client's email and see their data. */
export function clientEmail(user: ClientUser | null | undefined): string | null {
  if (!user?.email || !user.email_confirmed_at) return null;
  return user.email.trim().toLowerCase();
}

/** The brands this user may view as a client, on workspaces that are paid and not suspended. */
export async function clientBrands(db: SupabaseClient, user: ClientUser | null | undefined): Promise<ClientBrand[]> {
  const email = clientEmail(user);
  if (!email) return [];
  const { data: rows } = await db.from("client_access").select("id, org_id, project_id").eq("email", email).is("revoked_at", null).limit(50);
  if (!rows || rows.length === 0) return [];
  const projectIds = [...new Set(rows.map((r) => r.project_id as string))];
  const orgIds = [...new Set(rows.map((r) => r.org_id as string))];
  const [{ data: projects }, { data: orgs }] = await Promise.all([
    db.from("projects").select("id, org_id, brand_name, domain").in("id", projectIds),
    db.from("orgs").select("id, plan, suspended_at").in("id", orgIds),
  ]);
  const orgOk = new Map((orgs ?? []).map((o) => [o.id as string, !o.suspended_at && reportsAllowed(o.plan as string)]));
  const out: ClientBrand[] = [];
  for (const r of rows) {
    const p = (projects ?? []).find((x) => x.id === r.project_id);
    // The brand must still belong to the workspace that granted access.
    if (!p || p.org_id !== r.org_id || !orgOk.get(r.org_id as string)) continue;
    out.push({ accessId: r.id as string, projectId: p.id as string, orgId: p.org_id as string, brandName: p.brand_name as string, domain: (p.domain as string | null) ?? null });
  }
  return out;
}

/** The one brand, if this user may view it. Records when the client last looked. */
export async function clientBrand(db: SupabaseClient, user: ClientUser | null | undefined, projectId: string): Promise<ClientBrand | null> {
  const brand = (await clientBrands(db, user)).find((b) => b.projectId === projectId) ?? null;
  if (brand) await db.from("client_access").update({ last_seen_at: new Date().toISOString() }).eq("id", brand.accessId);
  return brand;
}

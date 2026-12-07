"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/server/supabase/server";
import { createServiceClient } from "@/server/supabase/service";
import { requireProjectAccess } from "@/server/auth/action-guards";
import { withinRateLimit } from "@/server/security/rate-limit";
import { reportsAllowed } from "@/lib/reports/plan-gate";
import { MAX_CLIENTS_PER_BRAND } from "@/server/workspace/client-portal";
import { loadBranding } from "@/lib/reports/branding";
import { emailConfigured } from "@/server/email/send";
import { sendClientInviteEmail } from "@/server/email/messages";
import { logAdminAction } from "@/server/staff/admin-audit";

type Result = { ok: true; emailed?: boolean } | { ok: false; error: string };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Granting access needs a paid plan; removing it never does, so a downgraded workspace can still revoke.
async function requireAdmin(orgId: string, projectId: string, opts: { paidPlan: boolean } = { paidPlan: true }) {
  const supabase = await createClient();
  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) return { ok: false as const, error: access.error };
  const [{ data: member }, { data: org }, {
    data: { user },
  }] = await Promise.all([
    supabase.from("org_members").select("role").eq("org_id", orgId).eq("user_id", access.userId).maybeSingle(),
    supabase.from("orgs").select("plan").eq("id", orgId).maybeSingle(),
    supabase.auth.getUser(),
  ]);
  if (member?.role !== "owner" && member?.role !== "admin") return { ok: false as const, error: "Only workspace owners and admins can share reports with clients." };
  if (opts.paidPlan && !reportsAllowed(org?.plan as string)) return { ok: false as const, error: "Client access is included on paid plans." };
  return { ok: true as const, userId: access.userId, email: user?.email ?? access.userId };
}

const path = (orgId: string, projectId: string) => `/orgs/${orgId}/projects/${projectId}/settings`;

/** Gives a client read-only access to this brand's reports and emails them. Idempotent per email. */
export async function inviteClient(orgId: string, projectId: string, rawEmail: string): Promise<Result> {
  const auth = await requireAdmin(orgId, projectId);
  if (!auth.ok) return auth;
  const email = String(rawEmail ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 254) return { ok: false, error: "Enter a valid email address." };
  if (!(await withinRateLimit(`client-invite:${auth.userId}`, 30, 3600))) return { ok: false, error: "Please try again in a little while." };

  const db = createServiceClient();
  const { data: active } = await db.from("client_access").select("email").eq("project_id", projectId).is("revoked_at", null);
  if ((active ?? []).some((r) => r.email === email)) return { ok: true, emailed: false };
  if ((active ?? []).length >= MAX_CLIENTS_PER_BRAND) return { ok: false, error: `A brand can be shared with up to ${MAX_CLIENTS_PER_BRAND} clients.` };

  const { error } = await db.from("client_access").insert({ org_id: orgId, project_id: projectId, email, invited_by: auth.userId });
  if (error && error.code !== "23505") return { ok: false, error: "Could not share the reports. Please try again." };
  await logAdminAction(auth.email, orgId, "client_access_granted", { project: projectId, email }).catch(() => null);

  let emailed = false;
  if (emailConfigured()) {
    const [{ data: project }, branding] = await Promise.all([db.from("projects").select("brand_name").eq("id", projectId).maybeSingle(), loadBranding(db, orgId)]);
    const res = await sendClientInviteEmail(email, { brand: (project?.brand_name as string) ?? "your brand", from: auth.email, agency: branding.displayName }).catch(() => ({ ok: false }));
    emailed = Boolean(res.ok);
  }
  revalidatePath(path(orgId, projectId));
  return { ok: true, emailed };
}

export async function revokeClient(orgId: string, projectId: string, accessId: string): Promise<Result> {
  const auth = await requireAdmin(orgId, projectId, { paidPlan: false });
  if (!auth.ok) return auth;
  const { error } = await createServiceClient().from("client_access").update({ revoked_at: new Date().toISOString() }).eq("id", accessId).eq("project_id", projectId).is("revoked_at", null);
  if (error) return { ok: false, error: "Could not remove access. Please try again." };
  await logAdminAction(auth.email, orgId, "client_access_revoked", { project: projectId, access: accessId }).catch(() => null);
  revalidatePath(path(orgId, projectId));
  return { ok: true };
}

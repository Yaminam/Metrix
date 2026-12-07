"use server";


import { ADMIN_BASE } from "@/server/staff/admin-path";
import { revalidatePath } from "next/cache";
import { authorizeStaff } from "@/server/staff/staff";
import { createServiceClient } from "@/server/supabase/service";
import { logAdminAction } from "@/server/staff/admin-audit";
import { reanalyseMissingResults } from "@/server/engines/reanalyse";
import { sendSuspensionEmail, sendUnsuspendEmail } from "@/server/email/messages";

type ActionResult = { ok: true } | { ok: false; error: string };

export async function suspendOrg(orgId: string, reason: string): Promise<ActionResult> {
  const auth = await authorizeStaff("orgs.write");
  if (!auth.ok) return auth;
  const staffUser = { email: auth.email };
  if (!reason.trim()) return { ok: false, error: "A reason is required to suspend an organisation." };

  const service = createServiceClient();
  const { error } = await service
    .from("orgs")
    .update({ suspended_at: new Date().toISOString(), suspended_reason: reason.trim() })
    .eq("id", orgId);

  if (error) return { ok: false, error: "Couldn't suspend the org." };

  await logAdminAction(staffUser.email, orgId, "suspend_org", { reason });
  const { data: sOrg } = await service.from("orgs").select("name").eq("id", orgId).maybeSingle();
  await sendSuspensionEmail(orgId, sOrg?.name ?? "your workspace", reason.trim()).catch(() => {});
  revalidatePath(`${ADMIN_BASE}`);
  revalidatePath(`${ADMIN_BASE}/organizations`);
  revalidatePath(`${ADMIN_BASE}/organizations/${orgId}`);
  return { ok: true };
}

export async function unsuspendOrg(orgId: string): Promise<ActionResult> {
  const auth = await authorizeStaff("orgs.write");
  if (!auth.ok) return auth;
  const staffUser = { email: auth.email };

  const service = createServiceClient();
  const { error } = await service.from("orgs").update({ suspended_at: null, suspended_reason: null }).eq("id", orgId);

  if (error) return { ok: false, error: "Couldn't unsuspend the org." };

  await logAdminAction(staffUser.email, orgId, "unsuspend_org");
  const { data: uOrg } = await service.from("orgs").select("name").eq("id", orgId).maybeSingle();
  await sendUnsuspendEmail(orgId, uOrg?.name ?? "your workspace").catch(() => {});
  revalidatePath(`${ADMIN_BASE}`);
  revalidatePath(`${ADMIN_BASE}/organizations`);
  revalidatePath(`${ADMIN_BASE}/organizations/${orgId}`);
  return { ok: true };
}

const VALID_PLANS = ["trial", "starter", "pro", "advanced", "agency"];

export async function overridePlan(orgId: string, plan: string): Promise<ActionResult> {
  const auth = await authorizeStaff("orgs.write");
  if (!auth.ok) return auth;
  const staffUser = { email: auth.email };
  if (!VALID_PLANS.includes(plan)) return { ok: false, error: "Not a real plan." };

  const service = createServiceClient();
  const { data: before } = await service.from("orgs").select("plan").eq("id", orgId).single();

  const { error } = await service.from("orgs").update({ plan }).eq("id", orgId);
  if (error) return { ok: false, error: "Couldn't change the plan." };

  await logAdminAction(staffUser.email, orgId, "override_plan", { from: before?.plan ?? null, to: plan });
  revalidatePath(`${ADMIN_BASE}`);
  revalidatePath(`${ADMIN_BASE}/organizations`);
  revalidatePath(`${ADMIN_BASE}/organizations/${orgId}`);
  return { ok: true };
}

export async function revokeReportShare(shareId: string, projectId: string): Promise<ActionResult> {
  const auth = await authorizeStaff("shares.revoke");
  if (!auth.ok) return auth;
  const staffUser = { email: auth.email };

  const service = createServiceClient();
  const { data: share } = await service.from("report_shares").select("org_id, revoked_at").eq("id", shareId).eq("project_id", projectId).maybeSingle();
  if (!share) return { ok: false, error: "Share not found." };
  if (share.revoked_at) return { ok: true };

  const { error } = await service.from("report_shares").update({ revoked_at: new Date().toISOString() }).eq("id", shareId);
  if (error) return { ok: false, error: "Couldn't revoke the link." };

  await logAdminAction(staffUser.email, share.org_id, "revoke_report_share", { shareId, projectId });
  revalidatePath(`${ADMIN_BASE}/product/projects/${projectId}`);
  return { ok: true };
}

export async function reanalyseChecks(): Promise<ActionResult & { message?: string }> {
  const auth = await authorizeStaff("orgs.write");
  if (!auth.ok) return auth;
  const res = await reanalyseMissingResults(40);
  await logAdminAction(auth.email, null, "checks_reanalysed", res);
  revalidatePath(`${ADMIN_BASE}`);
  return { ok: true, message: `Re-analysed ${res.fixed} of ${res.attempted}${res.failed ? ` (${res.failed} still failing - check the server log)` : ""}.` };
}

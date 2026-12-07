"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/server/supabase/server";
import { createServiceClient } from "@/server/supabase/service";
import { requireProjectAccess } from "@/server/auth/action-guards";
import { REPORTS_UPGRADE_MESSAGE, reportsAllowed } from "@/lib/reports/plan-gate";
import { buildMonthlySnapshot, monthBounds } from "@/lib/reports/snapshot";
import { canManageShares, ensureSnapshotShareToken } from "@/server/reports/share-access";
import { withinRateLimit } from "@/server/security/rate-limit";
import { SITE_URL } from "@/config/site";

type Result = { ok: true; id: string } | { ok: false; error: string };

/**
 * Freezes one calendar month ("YYYY-MM") for the brand. Paid plans only. The data is read with the
 * member's own session and written with the service role, so a snapshot always matches stored answers.
 * Creating a month again replaces its snapshot.
 */
export async function createMonthlySnapshot(orgId: string, projectId: string, month: string): Promise<Result> {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) return { ok: false, error: "Choose a month." };
  const year = Number(m[1]);
  const month0 = Number(m[2]) - 1;
  if (month0 < 0 || month0 > 11) return { ok: false, error: "Choose a month." };
  const { start } = monthBounds(year, month0);
  const now = new Date();
  if (start > now.toISOString().slice(0, 10)) return { ok: false, error: "That month hasn't started yet." };

  const supabase = await createClient();
  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) return access;
  const [{ data: org }, { data: project }] = await Promise.all([
    supabase.from("orgs").select("plan").eq("id", orgId).maybeSingle(),
    supabase.from("projects").select("id, brand_name").eq("id", projectId).maybeSingle(),
  ]);
  if (!reportsAllowed(org?.plan as string)) return { ok: false, error: REPORTS_UPGRADE_MESSAGE };
  if (!project) return { ok: false, error: "You don't have access to this brand." };

  const data = await buildMonthlySnapshot(supabase, { id: project.id as string, brand_name: project.brand_name as string }, year, month0);
  const { end } = monthBounds(year, month0);
  const { data: saved, error } = await createServiceClient()
    .from("report_snapshots")
    .upsert(
      { org_id: orgId, project_id: projectId, period_start: start, period_end: end, data, created_by: access.userId, created_at: now.toISOString() },
      { onConflict: "project_id,period_start" },
    )
    .select("id")
    .single();
  if (error || !saved) {
    console.error("createMonthlySnapshot failed:", error?.message);
    return { ok: false, error: "Could not save the snapshot. Please try again." };
  }
  revalidatePath(`/orgs/${orgId}/projects/${projectId}/reports`);
  return { ok: true, id: saved.id as string };
}

export async function deleteSnapshot(orgId: string, projectId: string, snapshotId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const supabase = await createClient();
  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) return access;
  const { data: member } = await supabase.from("org_members").select("role").eq("org_id", orgId).eq("user_id", access.userId).maybeSingle();
  if (member?.role !== "owner" && member?.role !== "admin") return { ok: false, error: "Only workspace owners and admins can delete snapshots." };
  const { error } = await createServiceClient().from("report_snapshots").delete().eq("id", snapshotId).eq("project_id", projectId);
  if (error) return { ok: false, error: "Could not delete the snapshot." };
  revalidatePath(`/orgs/${orgId}/projects/${projectId}/reports`);
  return { ok: true };
}

/** A no-login link to one snapshot, for a client. Owners and admins only; the link expires after 90 days. */
export async function createSnapshotShareLink(orgId: string, projectId: string, snapshotId: string): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const supabase = await createClient();
  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) return access;
  if (!(await canManageShares(supabase, orgId, access.userId))) return { ok: false, error: "Only an owner or admin can create share links." };
  const { data: org } = await supabase.from("orgs").select("plan").eq("id", orgId).maybeSingle();
  if (!reportsAllowed(org?.plan as string)) return { ok: false, error: REPORTS_UPGRADE_MESSAGE };
  if (!(await withinRateLimit(`share-link:${access.userId}`, 30, 3600))) return { ok: false, error: "You've created a lot of links this hour. Try again later." };

  const { data: snap } = await supabase.from("report_snapshots").select("id").eq("id", snapshotId).eq("project_id", projectId).maybeSingle();
  if (!snap) return { ok: false, error: "That snapshot no longer exists." };
  const token = await ensureSnapshotShareToken(createServiceClient(), snapshotId);
  if (!token) return { ok: false, error: "Couldn't create the share link. Try again." };
  return { ok: true, url: `${SITE_URL}/reports/snapshot/${token}` };
}

/**
 * Turns off a snapshot's public link (clears its token, so the old URL 404s). Owners and admins only. Not
 * plan-gated: a downgraded workspace must still be able to take a link down. Sharing again issues a new link.
 */
export async function revokeSnapshotShare(orgId: string, projectId: string, snapshotId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const supabase = await createClient();
  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) return access;
  if (!(await canManageShares(supabase, orgId, access.userId))) return { ok: false, error: "Only an owner or admin can revoke share links." };
  const { error } = await createServiceClient()
    .from("report_snapshots")
    .update({ share_token: null, share_expires_at: null })
    .eq("id", snapshotId)
    .eq("project_id", projectId)
    .eq("org_id", orgId);
  if (error) return { ok: false, error: "Couldn't revoke the link. Try again." };
  return { ok: true };
}

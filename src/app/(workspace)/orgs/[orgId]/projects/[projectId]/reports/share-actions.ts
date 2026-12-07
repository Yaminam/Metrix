"use server";

import { randomBytes } from "crypto";
import { createClient } from "@/server/supabase/server";
import { createServiceClient } from "@/server/supabase/service";
import { authorizeProject } from "@/server/reports/authorize";
import { canManageShares, looksLikeShareToken, shareExpiry } from "@/server/reports/share-access";
import { reportsAllowed, REPORTS_UPGRADE_MESSAGE } from "@/lib/reports/plan-gate";
import { SITE_URL } from "@/config/site";
import { withinRateLimit } from "@/server/security/rate-limit";
import { sendReportShareEmail } from "@/server/email/messages";
import { logAdminAction } from "@/server/staff/admin-audit";

type ShareResponse = { ok: true; url: string } | { ok: false; error: string };

// Reuses csv-actions.ts's authorizeProject() for the actual org-membership check -
// this and every CSV export share the exact same "is this caller an org
// member for this project" rule, so it needs one implementation, not a
// second copy that can silently drift if that rule ever changes. The insert
// itself goes through the service client so the created row is guaranteed
// visible immediately regardless of RLS read-after-write timing, matching
// this codebase's existing convention for writes triggered by an
// authenticated action (see lib/runs/create.ts).
export async function createReportShareLink(orgId: string, projectId: string, windowDays: number): Promise<ShareResponse> {
  // authorizeProject()'s project-membership query and getUser() are independent
  // reads - run their actual network round-trips concurrently rather than
  // one after the other. Each opens its own request-scoped client, which is
  // free (createClient() just wraps cookies(), no network of its own).
  const userClient = await createClient();
  const [auth, userResult] = await Promise.all([authorizeProject(orgId, projectId), userClient.auth.getUser()]);
  if (!auth.ok) return auth;
  const { user } = userResult.data;
  if (!(await canManageShares(userClient, orgId, user?.id))) {
    return { ok: false, error: "Only an owner or admin can create share links." };
  }
  if (!reportsAllowed(auth.plan)) return { ok: false, error: REPORTS_UPGRADE_MESSAGE };
  if (!(await withinRateLimit(`share-link:${user?.id ?? "anon"}`, 30, 3600))) return { ok: false, error: "You've created a lot of links this hour. Try again later." };

  const safeWindow = [7, 30, 90].includes(windowDays) ? windowDays : 30;
  const token = randomBytes(24).toString("base64url");

  const service = createServiceClient();
  const { error } = await service
    .from("report_shares")
    .insert({ project_id: projectId, org_id: orgId, token, window_days: safeWindow, created_by: user?.id ?? null, expires_at: shareExpiry() });

  if (error) return { ok: false, error: "Couldn't create the share link. Try again." };

  // Always the canonical public origin: a relative or localhost link is useless to the person who receives it.
  return { ok: true, url: `${SITE_URL}/reports/${token}` };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Creates a fresh share link and emails it to someone. Owners and admins only, rate limited. */
export async function emailReportShare(orgId: string, projectId: string, windowDays: number, recipient: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const to = recipient.trim();
  if (!EMAIL_RE.test(to) || to.length > 254) return { ok: false, error: "Enter a valid email address." };
  const userClient = await createClient();
  const [auth, userResult] = await Promise.all([authorizeProject(orgId, projectId), userClient.auth.getUser()]);
  if (!auth.ok) return auth;
  const user = userResult.data.user;
  if (!(await withinRateLimit(`share-email:${user?.id ?? "anon"}`, 10, 3600))) return { ok: false, error: "You've sent a lot of reports this hour. Try again later." };

  const days = [7, 30, 90].includes(windowDays) ? windowDays : 30;
  const link = await createReportShareLink(orgId, projectId, days);
  if (!link.ok) return link;
  const { data: project } = await createServiceClient().from("projects").select("brand_name").eq("id", projectId).maybeSingle();
  const res = await sendReportShareEmail(to, { url: link.url, brand: project?.brand_name ?? "a brand", from: user?.email ?? "A teammate", days });
  return res.ok ? { ok: true } : { ok: false, error: "We couldn't send the email right now. Please try again in a few minutes." };
}

/**
 * Turns off public share links for this brand: the one link given (its URL or token), or every active link
 * when none is given. Owners and admins only. Deliberately NOT plan-gated: a workspace that downgraded must
 * still be able to take its links down.
 */
export async function revokeReportShare(orgId: string, projectId: string, linkOrToken?: string): Promise<{ ok: true; revoked: number } | { ok: false; error: string }> {
  const userClient = await createClient();
  const [auth, userResult] = await Promise.all([authorizeProject(orgId, projectId), userClient.auth.getUser()]);
  if (!auth.ok) return auth;
  const { user } = userResult.data;
  if (!(await canManageShares(userClient, orgId, user?.id))) return { ok: false, error: "Only an owner or admin can revoke share links." };

  let token: string | null = null;
  if (linkOrToken) {
    token = String(linkOrToken).trim().split(/[/?#]/).filter(Boolean).pop() ?? "";
    if (!looksLikeShareToken(token)) return { ok: false, error: "That isn't a share link for this brand." };
  }

  let q = createServiceClient()
    .from("report_shares")
    .update({ revoked_at: new Date().toISOString() })
    .eq("project_id", projectId)
    .eq("org_id", orgId)
    .is("revoked_at", null);
  if (token) q = q.eq("token", token);
  const { data, error } = await q.select("id");
  if (error) return { ok: false, error: "Couldn't revoke the share links. Try again." };
  const revoked = (data ?? []).length;
  await logAdminAction(user?.email ?? user?.id ?? "", orgId, "report_share_revoked", { project: projectId, count: revoked, single: Boolean(token) }).catch(() => null);
  return { ok: true, revoked };
}

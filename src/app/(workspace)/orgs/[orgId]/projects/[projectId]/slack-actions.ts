"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/server/supabase/server";
import { createServiceClient } from "@/server/supabase/service";
import { withinRateLimit } from "@/server/security/rate-limit";
import { requireProjectAccess } from "@/server/auth/action-guards";
import { buildSlackMessage, isSlackWebhook, postToSlack } from "@/server/integrations/slack";

type Result = { ok: true } | { ok: false; error: string };

async function requireAdmin(orgId: string, projectId: string): Promise<{ ok: true; userId: string } | { ok: false; error: string }> {
  const supabase = await createClient();
  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) return access;
  const { data: member } = await supabase.from("org_members").select("role").eq("org_id", orgId).eq("user_id", access.userId).maybeSingle();
  if (member?.role !== "owner" && member?.role !== "admin") return { ok: false, error: "Only workspace owners and admins can change Slack alerts." };
  return { ok: true, userId: access.userId };
}

const path = (orgId: string, projectId: string) => `/orgs/${orgId}/projects/${projectId}/settings`;

/**
 * Connects (or updates) the brand's Slack Incoming Webhook. A new URL must accept a test message before it
 * is saved, so a typo never silently swallows alerts. Leave the URL empty to keep the current one.
 */
export async function saveSlackDestination(
  orgId: string,
  projectId: string,
  input: { webhookUrl: string; label: string; sendAlerts: boolean; sendDigest: boolean },
): Promise<Result> {
  const auth = await requireAdmin(orgId, projectId);
  if (!auth.ok) return auth;
  if (!(await withinRateLimit(`slack:${auth.userId}`, 20, 3600))) return { ok: false, error: "Please try again in a little while." };
  const db = createServiceClient();
  const url = String(input.webhookUrl ?? "").trim();
  const label = String(input.label ?? "").replace(/\s+/g, " ").trim().slice(0, 80) || null;
  const flags = { send_alerts: Boolean(input.sendAlerts), send_digest: Boolean(input.sendDigest) };

  if (!url) {
    const { data: existing } = await db.from("slack_destinations").select("project_id").eq("project_id", projectId).maybeSingle();
    if (!existing) return { ok: false, error: "Paste the Slack webhook URL." };
    await db.from("slack_destinations").update({ ...flags, label }).eq("project_id", projectId);
  } else {
    if (!isSlackWebhook(url)) return { ok: false, error: "That isn't a Slack Incoming Webhook URL. It starts with https://hooks.slack.com/services/." };
    const { data: project } = await db.from("projects").select("brand_name").eq("id", projectId).maybeSingle();
    const test = await postToSlack(url, buildSlackMessage({ title: `Metrix connected for ${(project?.brand_name as string) ?? "your brand"}`, lines: ["Change alerts and the weekly summary for this brand will be posted here."] }));
    if (!test.ok) return { ok: false, error: `Slack didn't accept a test message: ${test.error}` };
    const { error } = await db
      .from("slack_destinations")
      .upsert({ project_id: projectId, org_id: orgId, webhook_url: url, label, ...flags, created_by: auth.userId, last_error: null, last_sent_at: new Date().toISOString() }, { onConflict: "project_id" });
    if (error) return { ok: false, error: "Could not save the Slack connection. Please try again." };
  }
  revalidatePath(path(orgId, projectId));
  return { ok: true };
}

export async function testSlackDestination(orgId: string, projectId: string): Promise<Result> {
  const auth = await requireAdmin(orgId, projectId);
  if (!auth.ok) return auth;
  if (!(await withinRateLimit(`slack:${auth.userId}`, 20, 3600))) return { ok: false, error: "Please try again in a little while." };
  const db = createServiceClient();
  const { data: dest } = await db.from("slack_destinations").select("webhook_url").eq("project_id", projectId).maybeSingle();
  if (!dest) return { ok: false, error: "Slack isn't connected for this brand." };
  const res = await postToSlack(dest.webhook_url as string, buildSlackMessage({ title: "Metrix test message", lines: ["Slack alerts for this brand are working."] }));
  await db.from("slack_destinations").update(res.ok ? { last_sent_at: new Date().toISOString(), last_error: null } : { last_error: res.error }).eq("project_id", projectId);
  revalidatePath(path(orgId, projectId));
  return res;
}

export async function removeSlackDestination(orgId: string, projectId: string): Promise<Result> {
  const auth = await requireAdmin(orgId, projectId);
  if (!auth.ok) return auth;
  await createServiceClient().from("slack_destinations").delete().eq("project_id", projectId);
  revalidatePath(path(orgId, projectId));
  return { ok: true };
}

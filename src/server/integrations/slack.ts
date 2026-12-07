import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Slack delivery through Incoming Webhooks (https://api.slack.com/messaging/webhooks). One webhook per
 * brand, stored in slack_destinations (service role only). Messages use Block Kit with a plain-text
 * fallback. Delivery never throws: failures are recorded on the destination for the settings page.
 */

const WEBHOOK_RE = /^https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9/_-]+$/;
const TIMEOUT_MS = 10_000;

export function isSlackWebhook(url: string): boolean {
  return WEBHOOK_RE.test(url) && url.length <= 300;
}

/** Slack mrkdwn treats &, < and > as control characters. */
export const slackEscape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export type SlackMessage = { text: string; blocks: unknown[] };

export function buildSlackMessage(input: { title: string; lines: string[]; facts?: { label: string; value: string }[]; link?: { label: string; url: string } }): SlackMessage {
  const blocks: unknown[] = [{ type: "header", text: { type: "plain_text", text: input.title.slice(0, 150), emoji: false } }];
  if (input.facts?.length) {
    blocks.push({ type: "section", fields: input.facts.slice(0, 10).map((f) => ({ type: "mrkdwn", text: `*${slackEscape(f.label)}*\n${slackEscape(f.value)}` })) });
  }
  if (input.lines.length) {
    blocks.push({ type: "section", text: { type: "mrkdwn", text: input.lines.slice(0, 12).map((l) => `• ${slackEscape(l)}`).join("\n").slice(0, 2900) } });
  }
  if (input.link) {
    blocks.push({ type: "actions", elements: [{ type: "button", text: { type: "plain_text", text: input.link.label }, url: input.link.url }] });
  }
  return { text: [input.title, ...input.lines].join("\n").slice(0, 3000), blocks };
}

export async function postToSlack(url: string, message: SlackMessage, f: typeof fetch = fetch): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isSlackWebhook(url)) return { ok: false, error: "Not a Slack webhook URL." };
  try {
    const res = await f(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(message), signal: AbortSignal.timeout(TIMEOUT_MS), redirect: "error" });
    if (res.ok) return { ok: true };
    const body = (await res.text().catch(() => "")).slice(0, 100);
    // Slack answers 403/404 with "no_service" / "channel_not_found" when the webhook was removed.
    return { ok: false, error: res.status === 404 || res.status === 403 || /no_service|channel_not_found|invalid_token/.test(body) ? "The Slack webhook no longer works. Add a new one." : `Slack returned ${res.status}.` };
  } catch {
    return { ok: false, error: "Could not reach Slack." };
  }
}

/**
 * Sends to a brand's Slack destination if it has one and wants this kind of message. Service-role client.
 * Returns null when nothing is configured for this kind, otherwise whether it was delivered.
 */
export async function notifySlack(db: SupabaseClient, projectId: string, kind: "alert" | "digest", message: SlackMessage, f: typeof fetch = fetch): Promise<boolean | null> {
  const { data: dest } = await db.from("slack_destinations").select("webhook_url, send_alerts, send_digest").eq("project_id", projectId).maybeSingle();
  if (!dest || !(kind === "alert" ? dest.send_alerts : dest.send_digest)) return null;
  const res = await postToSlack(dest.webhook_url as string, message, f);
  await db
    .from("slack_destinations")
    .update(res.ok ? { last_sent_at: new Date().toISOString(), last_error: null } : { last_error: res.error })
    .eq("project_id", projectId);
  return res.ok;
}

import "server-only";
import { readFileSync } from "fs";
import { join } from "path";
// Transactional email through Resend's HTTP API. No SDK dependency, and a
// deliberate no-op when RESEND_API_KEY is unset so every caller can send
// unconditionally without breaking local/dev or an unconfigured deploy.
import { renderEmail, type BrandedEmail } from "./template";
import { SITE_NAME } from "@/config/site";

export type EmailResult = { ok: true; id?: string } | { ok: false; skipped?: boolean; error: string };

export function emailConfigured() {
  return Boolean(process.env.RESEND_API_KEY);
}

export function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export async function sendEmail(opts: { to: string | string[]; subject: string; text: string; html?: string; replyTo?: string; inlineLogo?: boolean }): Promise<EmailResult> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, skipped: true, error: "Email isn't configured (RESEND_API_KEY)." };

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM ?? `${SITE_NAME} <onboarding@resend.dev>`,
        to: opts.to,
        subject: opts.subject,
        text: opts.text,
        html: opts.html ?? `<div style="font-family:system-ui,sans-serif;font-size:14px;line-height:1.6;color:#171A1F">${escapeHtml(opts.text).replace(/\n/g, "<br>")}</div>`,
        ...(opts.replyTo ? { reply_to: opts.replyTo } : {}),
        ...(opts.inlineLogo ? { attachments: [logoAttachment()] } : {}),
      }),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok) return { ok: false, error: body.message ?? `Resend returned ${res.status}` };
    return { ok: true, id: body.id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Email request failed" };
  }
}

// The logo travels inside the email (CID attachment) so it shows even before
// the site is deployed and in clients that block remote images by default.
function logoAttachment() {
  const content = readFileSync(join(process.cwd(), "public", "email", "logo.png")).toString("base64");
  return { filename: "logo.png", content, content_id: "vos-logo", content_type: "image/png" };
}

/** Sends a branded email (see email-template.ts). */
export async function sendBranded(opts: { to: string | string[]; subject: string; replyTo?: string } & BrandedEmail): Promise<EmailResult> {
  let inlineLogo = true;
  try {
    readFileSync(join(process.cwd(), "public", "email", "logo.png"));
  } catch {
    inlineLogo = false;
  }
  const { html, text } = renderEmail(opts, inlineLogo ? { logoSrc: "cid:vos-logo" } : {});
  return sendEmail({ to: opts.to, subject: opts.subject, text, html, replyTo: opts.replyTo, inlineLogo });
}

export function staffNotifyAddress() {
  return (process.env.STAFF_NOTIFY_EMAIL ?? process.env.STAFF_EMAILS ?? "").split(",")[0]?.trim() || null;
}

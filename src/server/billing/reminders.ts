import { createServiceClient } from "@/server/supabase/service";
import { emailConfigured, sendBranded } from "@/server/email/send";
import { addDays } from "./subscription";
import { SITE_URL } from "@/config/site";
import { LEGAL } from "@/config/legal-entity";
import { accountOwnerEmails } from "@/server/email/messages";

type Reminder = { id: string; account_id: string; kind: string; stage: string; due_date: string };

function compose(r: Reminder, orgName: string, plan: string, graceDays: number) {
  const grace = addDays(r.due_date, graceDays);
  const cta = { label: "View billing", href: `${SITE_URL}/billing` };
  const footnote = "Questions, or ready to renew? Use the contact form on our website and we will help.";
  switch (r.kind) {
    case "billing_due":
      return r.stage === "d0"
        ? { subject: `Payment due today - ${orgName}`, heading: "Your payment is due today", paragraphs: [`The ${plan} plan payment for ${orgName} is due today (${r.due_date}).`], cta, footnote }
        : { subject: `Payment due ${r.due_date} - ${orgName}`, heading: "A payment is coming up", paragraphs: [`The ${plan} plan payment for ${orgName} is due on ${r.due_date}.`], cta, footnote };
    case "grace":
      return {
        subject: `Payment overdue - ${orgName}`,
        heading: "Your payment is overdue",
        paragraphs: [`Payment for the ${plan} plan on ${orgName} was due on ${r.due_date}. Your plan stays active until ${grace}, after which your workspaces return to the free plan.`],
        cta,
        footnote,
      };
    case "payment_pending":
      return {
        subject: `Annual plan payment pending - ${orgName}`,
        heading: "Part of your annual payment is pending",
        paragraphs: [`Your annual ${plan} plan for ${orgName} is partly paid. Coverage currently runs to ${r.due_date}; the remaining balance is still outstanding.`],
        cta,
        footnote,
      };
    default:
      return {
        subject: `Your plan has moved to the free plan - ${orgName}`,
        heading: "Your account is now on the free plan",
        paragraphs: [`Coverage for the ${plan} plan on ${orgName} ended on ${r.due_date} and the grace period has passed, so your workspaces are now on the free plan. Your data is kept; new checks run within free-plan limits.`, "Renew any time to restore your plan."],
        cta,
        footnote,
      };
  }
}

/**
 * Emails every queued reminder to the person who pays for the account and marks it sent.
 * Leaves rows pending (never marks a failure as sent) so a later run retries.
 */
export async function sendPendingReminders(limit = 100) {
  if (!emailConfigured()) return { sent: 0, failed: 0, skipped: true as const };

  const supabase = createServiceClient();
  const { data: reminders } = await supabase.from("billing_reminders").select("id, account_id, kind, stage, due_date").eq("status", "pending").order("created_at").limit(limit);
  let sent = 0;
  let failed = 0;
  const recipients = new Map<string, string[]>();
  const accountInfo = new Map<string, { name: string; plan: string; grace: number }>();

  // The plan belongs to the billing account (0076): reminders go to the person who pays.
  for (const r of (reminders ?? []) as Reminder[]) {
    if (!accountInfo.has(r.account_id)) {
      const { data: account } = await supabase.from("billing_accounts").select("paid_plan, grace_days").eq("id", r.account_id).maybeSingle();
      accountInfo.set(r.account_id, { name: "your Metrix account", plan: account?.paid_plan ?? "paid", grace: account?.grace_days ?? 7 });
      recipients.set(r.account_id, await accountOwnerEmails(r.account_id));
    }
    const to = recipients.get(r.account_id) ?? [];
    const info = accountInfo.get(r.account_id)!;
    if (to.length === 0) {
      await supabase.from("billing_reminders").update({ status: "dismissed" }).eq("id", r.id);
      continue;
    }
    const msg = compose(r, info.name, info.plan, info.grace);
    const res = await sendBranded({ to, replyTo: LEGAL.billingEmail, ...msg });
    if (res.ok) {
      await supabase.from("billing_reminders").update({ status: "sent", sent_at: new Date().toISOString() }).eq("id", r.id);
      sent++;
    } else {
      failed++;
    }
  }
  return { sent, failed, skipped: false as const };
}

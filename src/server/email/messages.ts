import { sendBranded, staffNotifyAddress } from "./send";
import { SITE_URL, SITE_NAME } from "@/config/site";
import { LEGAL } from "@/config/legal-entity";
import { createServiceClient } from "@/server/supabase/service";
import { ADMIN_BASE } from "@/server/staff/admin-path";

/** Owners and admins of an org, the people who get billing and account emails. */
export async function orgAdminEmails(orgId: string): Promise<string[]> {
  const supabase = createServiceClient();
  const { data: members } = await supabase.from("org_members").select("user_id").eq("org_id", orgId).in("role", ["owner", "admin"]);
  const out: string[] = [];
  for (const m of members ?? []) {
    const { data } = await supabase.auth.admin.getUserById(m.user_id);
    if (data.user?.email) out.push(data.user.email);
  }
  return out;
}

/** The person who pays for a billing account: the one who gets receipts and renewal emails. */
export async function accountOwnerEmails(accountId: string): Promise<string[]> {
  const supabase = createServiceClient();
  const { data: account } = await supabase.from("billing_accounts").select("owner_id").eq("id", accountId).maybeSingle();
  if (!account?.owner_id) return [];
  const { data } = await supabase.auth.admin.getUserById(account.owner_id as string);
  return data.user?.email ? [data.user.email] : [];
}

export function sendWelcomeEmail(to: string) {
  return sendBranded({
    to,
    subject: `Welcome to ${SITE_NAME}`,
    preheader: "Here is how to get your first visibility score in a few minutes.",
    heading: `Welcome to ${SITE_NAME}`,
    paragraphs: [
      "Thanks for signing up. Metrix shows how AI assistants like ChatGPT, Gemini, Claude, Perplexity and Grok talk about your brand, and what to do about it.",
      "To get your first result: add your brand, choose the questions your customers ask, pick an engine, and run your first check. It takes a few minutes.",
    ],
    cta: { label: "Set up your brand", href: `${SITE_URL}/dashboard` },
    cards: [
      { title: "Add your brand", text: "Tell us your brand, category and market, and add the competitors you want to be compared with.", cta: { label: "Add brand", href: `${SITE_URL}/dashboard` } },
      { title: "Choose your questions", text: "Pick the prompts your customers really ask, or write your own. Your free trial includes 5." },
      { title: "Run your first check", text: "See whether ChatGPT mentions you, in what position, and with what sentiment. Paid plans add Gemini, Claude, Perplexity and Grok." },
    ],
    footnote: "If you need to confirm your email address first, use the confirmation email we sent separately.",
  });
}

export function sendWaitlistEmail(to: string) {
  return sendBranded({
    to,
    subject: "You're on the Metrix waitlist",
    preheader: "We'll email you the moment it opens in your region.",
    heading: "You're on the list",
    paragraphs: [
      "Thanks for your interest. Metrix is launching in India first, and we'll email you as soon as it opens in your region.",
      "We use your email only to tell you about availability.",
    ],
  });
}

export function sendContactAck(to: string, name: string) {
  return sendBranded({
    to,
    subject: "We got your message",
    preheader: "A person on our team will reply.",
    heading: `Thanks, ${name.split(" ")[0] || "there"}`,
    paragraphs: ["We received your message and a member of our team will reply to this address soon."],
  });
}

export function sendContactStaffAlert(opts: { name: string; email: string; company: string | null; message: string }) {
  // The contact form is also where "Talk to us" sends visitors who aren't signed in (e.g. Agency on the
  // pricing page), so the sales team gets every message as well as the support inbox.
  const staff = staffNotifyAddress();
  const to = [...new Set([...(staff ? [staff] : []), ...upgradeRequestRecipients()])];
  return sendBranded({
    to,
    replyTo: opts.email,
    subject: `New contact message from ${opts.name}`,
    heading: "New contact message",
    paragraphs: [opts.message.slice(0, 2000)],
    facts: [
      { label: "From", value: opts.name },
      { label: "Email", value: opts.email },
      ...(opts.company ? [{ label: "Company", value: opts.company }] : []),
    ],
    cta: { label: "Open the inbox", href: `${SITE_URL}/staff/support` },
    footnote: "Reply to this email to answer them directly.",
  });
}

export async function sendPaymentReceivedEmail(orgId: string, orgName: string, opts: { plan: string; months: number; through: string; amountUsd: number | null }) {
  // The plan is the account's (0076): the person who pays gets the receipt.
  const { data: org } = await createServiceClient().from("orgs").select("billing_account_id").eq("id", orgId).maybeSingle();
  const to = org?.billing_account_id ? await accountOwnerEmails(org.billing_account_id as string) : await orgAdminEmails(orgId);
  if (to.length === 0) return;
  await sendBranded({
    to,
    replyTo: LEGAL.billingEmail,
    subject: `Payment received - ${orgName}`,
    preheader: `Your ${opts.plan} plan is covered through ${opts.through}.`,
    heading: "Payment received",
    paragraphs: [`Thank you. We recorded your payment for ${orgName}.`],
    facts: [
      { label: "Plan", value: opts.plan.charAt(0).toUpperCase() + opts.plan.slice(1) },
      { label: "Covers", value: `${opts.months} month${opts.months === 1 ? "" : "s"}` },
      { label: "Covered through", value: opts.through },
      ...(opts.amountUsd != null ? [{ label: "Amount", value: `$${opts.amountUsd.toFixed(2)}` }] : []),
    ],
    cta: { label: "View billing", href: `${SITE_URL}/billing` },
  });
}

export function sendReportShareEmail(to: string, opts: { url: string; brand: string; from: string; days: number }) {
  return sendBranded({
    to,
    replyTo: opts.from.includes("@") ? opts.from : undefined,
    subject: `${opts.brand}: AI visibility report`,
    preheader: `${opts.from} shared a report with you.`,
    heading: "A visibility report was shared with you",
    paragraphs: [`${opts.from} shared the AI visibility report for ${opts.brand} (last ${opts.days} days) with you. You don't need an account to view it.`],
    cta: { label: "Open the report", href: opts.url },
    footnote: "Anyone with this link can view the report. The sender can turn the link off at any time.",
  });
}

/** Invitation to join a workspace. The link is the credential, so it is sent only to the invited address. */
export function sendTeamInviteEmail(to: string, opts: { url: string; workspace: string; from: string; role: "admin" | "member"; days: number }) {
  return sendBranded({
    to,
    replyTo: opts.from.includes("@") ? opts.from : undefined,
    subject: `${opts.from} invited you to ${opts.workspace} on ${SITE_NAME}`,
    preheader: `Join ${opts.workspace} as ${opts.role === "admin" ? "an admin" : "a member"}.`,
    heading: `Join ${opts.workspace}`,
    paragraphs: [
      `${opts.from} invited you to ${opts.workspace} on ${SITE_NAME} as ${opts.role === "admin" ? "an admin" : "a member"}. You will see the same brands and reports they do.`,
      `Open the invitation, then sign in or create an account with this email address (${to}). The invitation only works for that address.`,
    ],
    cta: { label: "View the invitation", href: opts.url },
    footnote: `This invitation expires in ${opts.days} days. If you weren't expecting it, you can ignore this email and nothing will happen.`,
  });
}

export async function sendSuspensionEmail(orgId: string, orgName: string, reason: string) {
  const to = await orgAdminEmails(orgId);
  if (to.length === 0) return;
  await sendBranded({
    to,
    replyTo: LEGAL.supportEmail,
    subject: `Your workspace has been suspended - ${orgName}`,
    heading: "Your workspace is suspended",
    paragraphs: [`We have suspended ${orgName}, so new checks are paused. Your data is safe and nothing has been deleted.`, `Reason: ${reason}`, "If you think this is a mistake, or want it lifted, reply to this email or contact us and we will look into it."],
    cta: { label: "Contact support", href: `${SITE_URL}/contact` },
  });
}

export async function sendUnsuspendEmail(orgId: string, orgName: string) {
  const to = await orgAdminEmails(orgId);
  if (to.length === 0) return;
  await sendBranded({
    to,
    subject: `Your workspace is active again - ${orgName}`,
    heading: "Your workspace is active again",
    paragraphs: [`${orgName} has been reactivated. You can run checks again.`],
    cta: { label: "Open dashboard", href: `${SITE_URL}/dashboard` },
  });
}

export function sendAccountDeletedEmail(to: string, workspaces: number) {
  return sendBranded({
    to,
    subject: "Your Metrix account was deleted",
    heading: "Your account has been deleted",
    paragraphs: [
      `As you asked, we deleted your Metrix account${workspaces > 0 ? ` and ${workspaces} workspace${workspaces === 1 ? "" : "s"} you were the only member of` : ""}. This cannot be undone.`,
      "If you did not do this, contact us right away.",
    ],
    cta: { label: "Contact us", href: `${SITE_URL}/contact` },
    footnote: "Backups roll off on our provider's standard schedule.",
  });
}

/** A client was given read-only access to a brand's AI visibility reports. */
export function sendClientInviteEmail(to: string, opts: { brand: string; from: string; agency: string | null }) {
  const by = opts.agency ?? opts.from;
  return sendBranded({
    to,
    replyTo: opts.from.includes("@") ? opts.from : undefined,
    subject: `${by} shared ${opts.brand}'s AI visibility reports with you`,
    preheader: `See how AI assistants talk about ${opts.brand}.`,
    heading: `${opts.brand}: AI visibility reports`,
    paragraphs: [
      `${by} gave you read-only access to ${opts.brand}'s AI visibility reports: how often AI assistants mention the brand, how that changes, and what the work shipped achieved.`,
      `Sign in, or create a free account, with this email address (${to}) and confirm it. Access only works for that address.`,
    ],
    cta: { label: "Open the reports", href: `${SITE_URL}/login?next=/client` },
    footnote: "You can only view these reports; nothing you do there changes anything. If you weren't expecting this, you can ignore it.",
  });
}

/**
 * Who hears about "Talk to us" upgrade requests from the billing page. UPGRADE_REQUEST_EMAILS
 * (comma-separated) replaces the list without a deploy of new code.
 */
export const UPGRADE_REQUEST_RECIPIENTS = [
  "abrar@garagecollective.agency",
  "saurabh@garagecollective.agency",
  "anjali@garagecollective.agency",
];

function upgradeRequestRecipients(): string[] {
  const fromEnv = (process.env.UPGRADE_REQUEST_EMAILS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return fromEnv.length ? fromEnv : UPGRADE_REQUEST_RECIPIENTS;
}

export function sendUpgradeRequestEmail(opts: {
  requestedPlan: string;
  cycle: string;
  price: string;
  requesterEmail: string;
  requesterName: string;
  requesterIsOwner: boolean;
  ownerEmail: string | null;
  accountId: string;
  currentPlan: string;
  billingCycle: string | null;
  trialEndsAt: string | null;
  paidThrough: string | null;
  accountCreated: string | null;
  workspaces: { id: string; name: string }[];
  brands: number;
}) {
  const day = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");
  const who = opts.requesterName ? `${opts.requesterName} (${opts.requesterEmail})` : opts.requesterEmail;
  const facts = [
    { label: "Requested plan", value: `${opts.requestedPlan}${opts.cycle === "custom" ? "" : `, ${opts.cycle}`} · ${opts.price}` },
    { label: "Requested by", value: `${who}${opts.requesterIsOwner ? " · account owner" : " · team member"}` },
    ...(!opts.requesterIsOwner && opts.ownerEmail ? [{ label: "Account owner", value: opts.ownerEmail }] : []),
    { label: "Current plan", value: `${opts.currentPlan}${opts.billingCycle ? `, ${opts.billingCycle}` : ""}` },
    ...(opts.currentPlan === "trial" && opts.trialEndsAt ? [{ label: "Trial ends", value: day(opts.trialEndsAt) }] : []),
    ...(opts.paidThrough ? [{ label: "Paid through", value: day(opts.paidThrough) }] : []),
    { label: "Workspaces", value: opts.workspaces.length ? opts.workspaces.map((w) => w.name).join(", ") : "None" },
    { label: "Brands tracked", value: String(opts.brands) },
    ...(opts.accountCreated ? [{ label: "Signed up", value: day(opts.accountCreated) }] : []),
    { label: "Billing account ID", value: opts.accountId },
  ];
  const first = opts.workspaces[0];
  return sendBranded({
    to: upgradeRequestRecipients(),
    replyTo: opts.requesterEmail || undefined,
    subject: `Upgrade request: ${opts.requesterEmail} wants ${opts.requestedPlan}`,
    preheader: `${who} asked to move from ${opts.currentPlan} to ${opts.requestedPlan}.`,
    heading: "New upgrade request",
    paragraphs: [
      `${who} clicked "Talk to us" on the ${opts.requestedPlan} plan. Online checkout is off, so reach out to agree terms, then set the plan from the control panel.`,
    ],
    facts,
    ...(first ? { cta: { label: "Open in control panel", href: `${SITE_URL}${ADMIN_BASE}/organizations/${first.id}` } } : {}),
    footnote: "Reply to this email to answer the customer directly.",
  });
}

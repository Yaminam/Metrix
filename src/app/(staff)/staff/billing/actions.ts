"use server";


import { ADMIN_BASE } from "@/server/staff/admin-path";
import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { authorizeStaff } from "@/server/staff/staff";
import { createServiceClient } from "@/server/supabase/service";
import { logAdminAction } from "@/server/staff/admin-audit";
import { SITE_URL } from "@/config/site";
import { sendPendingReminders } from "@/server/billing/reminders";
import { emailConfigured, sendBranded } from "@/server/email/send";
import { sendPaymentReceivedEmail } from "@/server/email/messages";
import { applySubscription, recordPayment, reconcileOrgSubscription, validateSubscriptionInput, type SubscriptionInput } from "@/server/billing/subscription";

type Result = { ok: true; message?: string; orgId?: string } | { ok: false; error: string };

function refresh(orgId?: string) {
  revalidatePath(`${ADMIN_BASE}`);
  revalidatePath(`${ADMIN_BASE}/billing`);
  revalidatePath(`${ADMIN_BASE}/organizations`);
  if (orgId) revalidatePath(`${ADMIN_BASE}/organizations/${orgId}`);
}

export async function saveSubscription(orgId: string, input: SubscriptionInput): Promise<Result> {
  const auth = await authorizeStaff("billing.write");
  if (!auth.ok) return auth;
  const staffUser = { email: auth.email };
  const invalid = validateSubscriptionInput(input);
  if (invalid) return { ok: false, error: invalid };

  const service = createServiceClient();
  const { data: before } = await service.from("orgs").select("plan, paid_plan, billing_cycle, paid_through").eq("id", orgId).maybeSingle();
  if (!before) return { ok: false, error: "Org not found." };

  const res = await applySubscription(orgId, input);
  if (!res.ok) return res;

  await logAdminAction(staffUser.email, orgId, "subscription_updated", {
    before,
    after: { paidPlan: input.paidPlan, cycle: input.cycle, startedOn: input.startedOn, monthsPaid: input.monthsPaid, paidThrough: res.paidThrough, graceDays: input.graceDays },
  });
  refresh(orgId);
  return { ok: true, message: `Coverage runs to ${res.paidThrough}. Effective plan: ${res.state?.effectivePlan}.` };
}

// Best-effort receipt to the org's owners and admins; never blocks recording the payment.
async function notifyPayment(orgId: string, through: string, months: number, amountUsd: number | null) {
  try {
    const { data: org } = await createServiceClient().from("orgs").select("name, paid_plan").eq("id", orgId).maybeSingle();
    await sendPaymentReceivedEmail(orgId, org?.name ?? "your workspace", { plan: org?.paid_plan ?? "paid", months, through, amountUsd });
  } catch (e) {
    console.error("payment email failed:", e instanceof Error ? e.message : e);
  }
}

export async function recordSubscriptionPayment(orgId: string, months: number, amountUsd: number | null, note: string): Promise<Result> {
  const auth = await authorizeStaff("billing.write");
  if (!auth.ok) return auth;
  const staffUser = { email: auth.email };
  if (amountUsd !== null && (!Number.isFinite(amountUsd) || amountUsd < 0)) return { ok: false, error: "Amount must be a positive number." };

  const res = await recordPayment(orgId, months, amountUsd, note.trim() || null, staffUser.email);
  if (!res.ok) return res;

  await notifyPayment(orgId, res.periodTo, months, amountUsd);
  await logAdminAction(staffUser.email, orgId, "payment_recorded", { months, amountUsd, periodFrom: res.periodFrom, periodTo: res.periodTo });
  refresh(orgId);
  return { ok: true, message: `Recorded. Covered through ${res.periodTo}.` };
}

// Ends the managed subscription immediately and returns the org to the free plan.
export async function cancelSubscription(orgId: string, reason: string): Promise<Result> {
  const auth = await authorizeStaff("billing.write");
  if (!auth.ok) return auth;
  const staffUser = { email: auth.email };
  if (!reason.trim()) return { ok: false, error: "A reason is required." };

  const service = createServiceClient();
  const { data: before } = await service.from("orgs").select("plan, paid_plan, paid_through, billing_account_id").eq("id", orgId).maybeSingle();
  const { error } = await service
    .from("orgs")
    .update({ plan: "trial", paid_plan: null, billing_cycle: null, subscription_source: null, paid_through: null, subscription_started_on: null, payment_reminders_from: null })
    .eq("id", orgId);
  if (error) return { ok: false, error: "Couldn't cancel." };
  // Void the paid terms too, so no further credit grants come from them and a later purchase starts clean.
  // The subscription is the billing account's (0076): every workspace on it returns to the free plan.
  if (before?.billing_account_id) {
    await service.from("subscription_terms").update({ voided_at: new Date().toISOString(), void_reason: "cancelled by staff" }).eq("account_id", before.billing_account_id).is("voided_at", null);
  }

  await logAdminAction(staffUser.email, orgId, "subscription_cancelled", { reason: reason.trim(), before });
  refresh(orgId);
  return { ok: true };
}

export type CreateCustomerInput = {
  email: string;
  orgName: string;
  plan: "trial" | "starter" | "pro" | "advanced";
  cycle: "monthly" | "annual";
  startedOn: string;
  monthsPaid: number;
  paymentRemindersFrom: string | null;
  graceDays: number;
  notes: string | null;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function slugify(name: string) {
  const base = name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "org";
  return `${base}-${randomUUID().slice(0, 6)}`;
}

// Creates (or reuses) a user, gives them an org, and optionally attaches a
// manual paid subscription. The user is invited by email and sets their own
// password - no password is ever created, shown or handled here.
export async function createCustomer(input: CreateCustomerInput): Promise<Result> {
  const auth = await authorizeStaff("billing.write");
  if (!auth.ok) return auth;
  const staffUser = { email: auth.email };

  const email = input.email.trim().toLowerCase();
  const orgName = input.orgName.trim();
  if (!EMAIL_RE.test(email)) return { ok: false, error: "Enter a valid email." };
  if (!orgName) return { ok: false, error: "Workspace name is required." };

  const paid = input.plan !== "trial";
  if (paid) {
    const invalid = validateSubscriptionInput({
      paidPlan: input.plan as "starter" | "pro" | "advanced",
      cycle: input.cycle,
      startedOn: input.startedOn,
      monthsPaid: input.monthsPaid,
      paymentRemindersFrom: input.paymentRemindersFrom,
      graceDays: input.graceDays,
      notes: input.notes,
    });
    if (invalid) return { ok: false, error: invalid };
  }

  const service = createServiceClient();

  // Existing account → attach a new workspace; otherwise invite (user sets own password).
  const { data: page } = await service.auth.admin.listUsers({ perPage: 1000 });
  let userId = page?.users.find((u) => u.email?.toLowerCase() === email)?.id;
  let invited = false;
  if (!userId) {
    const { data, error } = await service.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${SITE_URL}/auth/callback?next=/auth/reset-password`,
    });
    if (error || !data.user) return { ok: false, error: `Couldn't invite that user: ${error?.message ?? "unknown error"}` };
    userId = data.user.id;
    invited = true;
  }

  const orgId = randomUUID();
  const { error: orgErr } = await service.from("orgs").insert({
    id: orgId, name: orgName, slug: slugify(orgName), plan: "trial",
    // Staff-created workspaces are deliberate, so they get their free credits: new workspaces are blocked by default (0063).
    trial_credits_blocked: false,
  });
  if (orgErr) return { ok: false, error: "Couldn't create the workspace." };
  const { error: memErr } = await service.from("org_members").insert({ org_id: orgId, user_id: userId, role: "owner" });
  if (memErr) {
    await service.from("orgs").delete().eq("id", orgId);
    return { ok: false, error: "Couldn't attach the owner to the workspace." };
  }

  if (paid) {
    const res = await applySubscription(orgId, {
      paidPlan: input.plan as "starter" | "pro" | "advanced",
      cycle: input.cycle,
      startedOn: input.startedOn,
      monthsPaid: input.monthsPaid,
      paymentRemindersFrom: input.paymentRemindersFrom,
      graceDays: input.graceDays,
      notes: input.notes,
    });
    if (!res.ok) return { ok: false, error: `Workspace created but the subscription failed: ${res.error}` };
    await reconcileOrgSubscription(orgId);
  }

  await logAdminAction(staffUser.email, orgId, "customer_created", { email, plan: input.plan, invited, cycle: paid ? input.cycle : null });
  refresh(orgId);
  return { ok: true, orgId, message: invited ? "Invitation sent - they set their own password from the email." : "Workspace added to their existing account." };
}

export async function sendQueuedReminders(): Promise<Result> {
  const auth = await authorizeStaff("billing.write");
  if (!auth.ok) return auth;
  const staffUser = { email: auth.email };
  if (!emailConfigured()) return { ok: false, error: "Email isn't configured (RESEND_API_KEY)." };
  const res = await sendPendingReminders();
  await logAdminAction(staffUser.email, null, "reminders_sent", { sent: res.sent, failed: res.failed });
  refresh();
  return { ok: true, message: `Sent ${res.sent}${res.failed ? `, ${res.failed} failed (left queued to retry)` : ""}.` };
}

// Sends to the signed-in staff member's own address only.
export async function sendTestEmail(): Promise<Result> {
  const auth = await authorizeStaff("billing.write");
  if (!auth.ok) return auth;
  const staffUser = { email: auth.email };
  const res = await sendBranded({ to: staffUser.email, subject: "Metrix test email", heading: "Email is working", paragraphs: ["If you can read this, transactional email is set up and sending from your configured address."] });
  return res.ok ? { ok: true, message: `Sent to ${staffUser.email}.` } : { ok: false, error: res.error };
}

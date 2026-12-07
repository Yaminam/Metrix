import { createServiceClient } from "@/server/supabase/service";
import { logAdminAction } from "@/server/staff/admin-audit";

export type PaidPlan = "starter" | "pro" | "advanced";
export type BillingCycle = "monthly" | "annual";

export type OrgSubscriptionRow = {
  id: string;
  plan: string;
  paid_plan: PaidPlan | null;
  billing_cycle: BillingCycle | null;
  subscription_source: "manual" | "stripe" | "razorpay" | "dodo" | null;
  subscription_started_on: string | null;
  paid_through: string | null;
  grace_days: number;
  payment_reminders_from: string | null;
};

export const SUBSCRIPTION_COLUMNS =
  "id, plan, paid_plan, billing_cycle, subscription_source, subscription_started_on, paid_through, grace_days, payment_reminders_from";

/** Subscriptions whose dates drive the plan: staff-recorded, Dodo-paid and legacy Razorpay terms work the same way. */
export function isManagedSource(source: OrgSubscriptionRow["subscription_source"]): boolean {
  return source === "manual" || source === "razorpay" || source === "dodo";
}

export type SubscriptionStatus = "none" | "active" | "due_soon" | "grace" | "expired";

export type SubscriptionState = {
  status: SubscriptionStatus;
  paidPlan: PaidPlan | null;
  cycle: BillingCycle | null;
  paidThrough: string | null;
  graceEndsOn: string | null;
  /** Negative once the due date has passed. */
  daysToDue: number | null;
  /** Days past the due date (0 while still covered). */
  daysIntoGrace: number;
  termMonths: number | null;
  monthsPaid: number | null;
  fullyPaid: boolean;
  /** The plan this org SHOULD be on right now. */
  effectivePlan: string;
};

const DAY = 86_400_000;
export const REMIND_DAYS_BEFORE = 7;

export function todayUtc() {
  return new Date().toISOString().slice(0, 10);
}

function toMs(d: string) {
  return Date.parse(`${d}T00:00:00Z`);
}
export function diffDays(a: string, b: string) {
  return Math.round((toMs(a) - toMs(b)) / DAY);
}
export function addDays(d: string, n: number) {
  return new Date(toMs(d) + n * DAY).toISOString().slice(0, 10);
}
/** Calendar-month add that clamps the day (Jan 31 + 1 month → Feb 28/29). */
export function addMonths(d: string, n: number) {
  const [y, m, day] = d.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, last));
  return target.toISOString().slice(0, 10);
}
function monthsBetween(from: string, to: string) {
  const [fy, fm] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  return (ty - fy) * 12 + (tm - fm);
}

export function computeSubscriptionState(org: OrgSubscriptionRow, today = todayUtc()): SubscriptionState {
  const base = { paidPlan: org.paid_plan, cycle: org.billing_cycle, paidThrough: org.paid_through };
  if (!org.paid_plan || !org.paid_through || !isManagedSource(org.subscription_source)) {
    // No managed subscription: whatever plan is set stays as-is (free trial, or a staff comp).
    return {
      ...base,
      status: "none",
      graceEndsOn: null,
      daysToDue: null,
      daysIntoGrace: 0,
      termMonths: null,
      monthsPaid: null,
      fullyPaid: false,
      effectivePlan: org.plan,
    };
  }

  const graceEndsOn = addDays(org.paid_through, org.grace_days);
  const daysToDue = diffDays(org.paid_through, today);
  const termMonths = org.billing_cycle === "annual" ? 12 : 1;
  const monthsPaid = org.subscription_started_on ? Math.max(0, monthsBetween(org.subscription_started_on, org.paid_through)) : null;
  // Annual is "fully paid" once coverage reaches a full 12 months from the start; monthly is always "paid to date".
  const fullyPaid = org.billing_cycle === "annual" ? (monthsPaid ?? 0) >= 12 : true;

  let status: SubscriptionStatus;
  if (daysToDue > REMIND_DAYS_BEFORE) status = "active";
  else if (daysToDue >= 0) status = "due_soon";
  else if (today <= graceEndsOn) status = "grace";
  else status = "expired";

  return {
    ...base,
    status,
    graceEndsOn,
    daysToDue,
    daysIntoGrace: Math.max(0, -daysToDue),
    termMonths,
    monthsPaid,
    fullyPaid,
    effectivePlan: status === "expired" ? "trial" : org.paid_plan,
  };
}

type Wanted = { kind: "billing_due" | "grace" | "payment_pending" | "downgraded"; stage: string; due: string };

function wantedReminders(org: OrgSubscriptionRow, s: SubscriptionState, today: string): Wanted[] {
  if (!org.paid_through || s.status === "none") return [];
  const due = org.paid_through;
  const out: Wanted[] = [];
  // A Dodo subscription renews by itself and Dodo chases failed charges, so "payment due" nudges would
  // mislead; only the grace and lapse notices still apply.
  const autoRenews = org.subscription_source === "dodo";

  if (!autoRenews && s.status === "due_soon" && s.daysToDue !== null) {
    out.push({ kind: "billing_due", stage: "d-7", due });
    if (s.daysToDue <= 3) out.push({ kind: "billing_due", stage: "d-3", due });
    if (s.daysToDue <= 0) out.push({ kind: "billing_due", stage: "d0", due });
  }
  if (s.status === "grace") out.push({ kind: "grace", stage: `grace-${s.daysIntoGrace}`, due });
  if (s.status === "expired") out.push({ kind: "downgraded", stage: "expired", due });

  // Partly-paid annual term: monthly nudge starting from the month staff chose.
  if (!autoRenews && org.billing_cycle === "annual" && !s.fullyPaid && org.payment_reminders_from && today >= org.payment_reminders_from && s.status !== "expired") {
    out.push({ kind: "payment_pending", stage: `m-${today.slice(0, 7)}`, due });
  }
  return out;
}

/**
 * Brings the plan of the account that pays for an org in line with its subscription and queues any
 * reminders now due. Idempotent and cheap, so it's safe to call lazily from request paths (no
 * scheduler required) as well as from a cron pass.
 */
export async function reconcileOrgSubscription(orgId: string): Promise<SubscriptionState | null> {
  const supabase = createServiceClient();
  const { data: org } = await supabase.from("orgs").select("billing_account_id").eq("id", orgId).maybeSingle();
  if (!org?.billing_account_id) return null;
  return reconcileAccountSubscription(org.billing_account_id as string, orgId);
}

/** The plan and subscription belong to the billing account (0076); its workspaces follow it. */
export async function reconcileAccountSubscription(accountId: string, auditOrgId: string | null = null): Promise<SubscriptionState | null> {
  const supabase = createServiceClient();
  const { data: account } = await supabase.from("billing_accounts").select(SUBSCRIPTION_COLUMNS).eq("id", accountId).maybeSingle();
  if (!account) return null;
  return reconcileRow(account as OrgSubscriptionRow, auditOrgId);
}

async function reconcileRow(account: OrgSubscriptionRow, auditOrgId: string | null): Promise<SubscriptionState> {
  const supabase = createServiceClient();
  const today = todayUtc();
  const state = computeSubscriptionState(account, today);
  if (state.status === "none") return state;

  if (account.plan !== state.effectivePlan) {
    const { error } = await supabase.from("billing_accounts").update({ plan: state.effectivePlan }).eq("id", account.id);
    if (!error) {
      await logAdminAction("system", auditOrgId, state.status === "expired" ? "subscription_expired_downgrade" : "subscription_plan_restored", {
        account: account.id,
        from: account.plan,
        to: state.effectivePlan,
        paidThrough: account.paid_through,
        graceEndsOn: state.graceEndsOn,
      });
    }
  }

  const wanted = wantedReminders(account, state, today);
  if (wanted.length) {
    await supabase
      .from("billing_reminders")
      .upsert(
        wanted.map((w) => ({ account_id: account.id, kind: w.kind, stage: w.stage, due_date: w.due })),
        { onConflict: "account_id,kind,stage,due_date", ignoreDuplicates: true },
      );
  }
  return state;
}

export async function reconcileAllSubscriptions() {
  const supabase = createServiceClient();
  const { data: accounts } = await supabase.from("billing_accounts").select(SUBSCRIPTION_COLUMNS).in("subscription_source", ["manual", "razorpay", "dodo"]).not("paid_through", "is", null);
  let downgraded = 0;
  for (const account of (accounts ?? []) as OrgSubscriptionRow[]) {
    const before = account.plan;
    const state = await reconcileRow(account, null);
    if (before !== "trial" && state.effectivePlan === "trial") downgraded++;
  }
  return { checked: accounts?.length ?? 0, downgraded };
}

export type SubscriptionInput = {
  paidPlan: PaidPlan;
  cycle: BillingCycle;
  startedOn: string;
  /** How many months are paid for so far (annual: 1–12, monthly: usually 1+). */
  monthsPaid: number;
  paymentRemindersFrom: string | null;
  graceDays: number;
  notes: string | null;
};

export function validateSubscriptionInput(i: SubscriptionInput): string | null {
  if (!["starter", "pro", "advanced"].includes(i.paidPlan)) return "Choose a paid plan.";
  if (!["monthly", "annual"].includes(i.cycle)) return "Choose monthly or annual billing.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.startedOn)) return "Start date is required.";
  if (!Number.isInteger(i.monthsPaid) || i.monthsPaid < 1 || i.monthsPaid > 24) return "Months paid must be between 1 and 24.";
  if (i.cycle === "annual" && i.monthsPaid > 12) return "An annual term covers at most 12 months up front - record further payments separately.";
  if (i.paymentRemindersFrom && !/^\d{4}-\d{2}-\d{2}$/.test(i.paymentRemindersFrom)) return "Reminder start date is invalid.";
  if (!Number.isInteger(i.graceDays) || i.graceDays < 0 || i.graceDays > 60) return "Grace period must be 0–60 days.";
  return null;
}

/** Writes the subscription columns from staff input and reconciles the effective plan immediately. */
export async function applySubscription(orgId: string, input: SubscriptionInput) {
  const supabase = createServiceClient();
  const paidThrough = addMonths(input.startedOn, input.monthsPaid);
  // The term, paid_through and the credit grant are written together by one SQL function
  // (a staff correction replaces every earlier term). It also sets the provisional plan;
  // reconcile below corrects it if the coverage has already lapsed.
  const { data: applied, error: termErr } = await supabase.rpc("subscription_apply_term", {
    p_org: orgId,
    p_plan: input.paidPlan,
    p_cycle: input.cycle,
    p_months: input.monthsPaid,
    p_source: "manual",
    p_ref: null,
    p_from: input.startedOn,
    p_replace: true,
  });
  if (termErr || (applied as { result?: string } | null)?.result !== "applied") {
    if (termErr) console.error("subscription_apply_term failed:", termErr.message);
    return { ok: false as const, error: "Couldn't save the subscription." };
  }
  const { error } = await supabase
    .from("orgs")
    .update({
      grace_days: input.graceDays,
      payment_reminders_from: input.paymentRemindersFrom,
      billing_notes: input.notes,
    })
    .eq("id", orgId);
  if (error) return { ok: false as const, error: "Couldn't save the subscription." };
  const state = await reconcileOrgSubscription(orgId);
  return { ok: true as const, paidThrough, state };
}

/** Extends coverage by N months from the current paid_through (a late payment back-fills the lapsed period rather than resetting the clock). */
export async function recordPayment(orgId: string, months: number, amountUsd: number | null, note: string | null, actor: string) {
  if (!Number.isInteger(months) || months < 1 || months > 24) return { ok: false as const, error: "Months must be between 1 and 24." };
  const supabase = createServiceClient();
  const { data: org } = await supabase.from("orgs").select(SUBSCRIPTION_COLUMNS).eq("id", orgId).maybeSingle();
  if (!org || !org.paid_through || !org.paid_plan) return { ok: false as const, error: "Set up the subscription before recording a payment." };

  const periodFrom = org.paid_through;
  const periodTo = addMonths(periodFrom, months);
  const { error: payErr } = await supabase.from("subscription_payments").insert({
    org_id: orgId,
    months_covered: months,
    amount_usd: amountUsd,
    note,
    period_from: periodFrom,
    period_to: periodTo,
    recorded_by: actor,
  });
  if (payErr) return { ok: false as const, error: "Couldn't record the payment." };

  // Extends coverage and records the new paid term (and this cycle's credits, if it is running now) in one step.
  const { data: applied, error } = await supabase.rpc("subscription_apply_term", {
    p_org: orgId,
    p_plan: org.paid_plan,
    p_cycle: org.billing_cycle ?? "monthly",
    p_months: months,
    p_source: "manual",
    p_ref: null,
    p_from: periodFrom,
    p_replace: false,
  });
  if (error || (applied as { result?: string } | null)?.result !== "applied") {
    if (error) console.error("subscription_apply_term failed:", error.message);
    return { ok: false as const, error: "Payment logged but coverage wasn't extended - check the org." };
  }

  const state = await reconcileOrgSubscription(orgId);
  return { ok: true as const, periodFrom, periodTo, state };
}

import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { logAdminAction } from "@/server/staff/admin-audit";
import { reconcileAccountSubscription } from "@/server/billing/subscription";
import { fetchDodoPayment, fetchDodoRefund, fetchDodoSubscription, patchDodoSubscription, revertDodoPlan, type DodoPayment, type DodoRefund, type DodoSubscription } from "./client";
import { checkAddonPayment, checkPlanPayment, upgradeRevert } from "./checks";
import { isCycle, isPaidPlan, planForProduct, planRank } from "./products";

/**
 * Dodo is the source of truth for payments and subscriptions. A webhook (or the checkout return page)
 * only tells us WHICH payment or subscription changed: its state is always re-fetched from Dodo's API
 * and the account it belongs to is found from the Dodo customer we created for that account.
 */

export type SyncDeps = {
  fetchPayment: (id: string) => Promise<DodoPayment>;
  fetchSubscription: (id: string) => Promise<DodoSubscription>;
  audit: (orgId: string | null, action: string, detail: Record<string, unknown>) => Promise<void>;
  /** Ends a subscription at once (used when a new one replaces it, or its payment was taken back). */
  cancelSubscription?: (id: string) => Promise<unknown>;
  fetchRefund?: (id: string) => Promise<DodoRefund>;
  /** Brings the account's plan in line with its terms after a reversal. */
  reconcile?: (accountId: string) => Promise<unknown>;
  /** Moves a subscription back to a lower product without billing (an upgrade whose charge was taken back). */
  revertPlan?: (subscriptionId: string, productId: string) => Promise<unknown>;
};
const defaultDeps: SyncDeps = {
  fetchPayment: fetchDodoPayment,
  fetchSubscription: fetchDodoSubscription,
  audit: (orgId, action, detail) => logAdminAction("system", orgId, action, detail),
  cancelSubscription: (id) => patchDodoSubscription(id, { status: "cancelled" }),
  fetchRefund: fetchDodoRefund,
  reconcile: (accountId) => reconcileAccountSubscription(accountId),
  revertPlan: (subscriptionId, productId) => revertDodoPlan(subscriptionId, productId),
};

const str = (v: unknown) => (typeof v === "string" && v ? v : null);
const day = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : null);

/** The billing account a Dodo customer pays for. */
export async function accountForCustomer(db: SupabaseClient, customerId: string | null | undefined): Promise<string | null> {
  if (!customerId) return null;
  const { data } = await db.from("billing_accounts").select("id").eq("dodo_customer_id", customerId).maybeSingle();
  return (data?.id as string | undefined) ?? null;
}

/** Copies Dodo's view of a subscription onto our row, and follows an upgrade onto the running term. */
export async function syncDodoSubscription(db: SupabaseClient, subscriptionId: string, deps: SyncDeps = defaultDeps) {
  const sub = await deps.fetchSubscription(subscriptionId);
  const accountId = await accountForCustomer(db, sub.customer?.customer_id);
  if (!accountId) return null;
  const current = planForProduct(sub.product_id);
  const scheduled = planForProduct(sub.scheduled_change?.product_id ?? null);
  const meta = sub.metadata ?? {};

  const row = {
    account_id: accountId,
    dodo_subscription_id: sub.subscription_id,
    dodo_customer_id: sub.customer?.customer_id ?? null,
    product_id: sub.product_id,
    plan: current?.plan ?? null,
    cycle: current?.cycle ?? null,
    status: sub.status,
    next_billing_date: sub.next_billing_date ?? null,
    previous_billing_date: sub.previous_billing_date ?? null,
    cancel_at_next_billing_date: Boolean(sub.cancel_at_next_billing_date),
    scheduled_plan: scheduled?.plan ?? null,
    cancelled_at: sub.cancelled_at ?? null,
    updated_at: new Date().toISOString(),
  };
  const { data: existing } = await db.from("dodo_subscriptions").select("id").eq("dodo_subscription_id", sub.subscription_id).maybeSingle();
  if (existing) {
    await db.from("dodo_subscriptions").update(row).eq("id", existing.id);
  } else {
    await db.from("dodo_subscriptions").insert({ ...row, org_id: str(meta.org_id), user_id: str(meta.user_id) });
  }

  // An upgrade takes effect at once: put the running term on the new plan. A downgrade never does here;
  // it arrives with the renewal payment, which starts a term on the lower plan.
  if (current && sub.status === "active") {
    const { data: acct } = await db.from("billing_accounts").select("paid_plan, subscription_source").eq("id", accountId).maybeSingle();
    if (acct?.subscription_source === "dodo" && acct.paid_plan && planRank(current.plan) > planRank(acct.paid_plan as string)) {
      // An upgrade we undid because its charge was refunded or lost to a chargeback (Dodo still on the higher
      // product, e.g. moving it back failed) is never re-applied for free: staff look at it instead.
      if (await upgradeTakenBack(db, accountId, sub, current)) {
        await flagForReview(db, accountId, `Dodo subscription ${sub.subscription_id} is on ${current.plan} but its upgrade charge was taken back; not re-applied`);
        return { accountId, status: sub.status, subscription: sub };
      }
      const { data: result } = await db.rpc("dodo_sync_plan", { p_account: accountId, p_plan: current.plan, p_cycle: current.cycle });
      if (result === "changed") await deps.audit(null, "dodo_plan_upgraded", { account: accountId, subscription: sub.subscription_id, to: current.plan });
    }
  }
  return { accountId, status: sub.status, subscription: sub };
}

/** A refunded (or charged-back) upgrade charge to this plan on this subscription, in its current billing period. */
async function upgradeTakenBack(db: SupabaseClient, accountId: string, sub: DodoSubscription, plan: { plan: string; cycle: string }) {
  let q = db
    .from("dodo_payments")
    .select("id")
    .eq("account_id", accountId)
    .eq("dodo_subscription_id", sub.subscription_id)
    .eq("kind", "plan_change")
    .eq("status", "refunded")
    .eq("plan", plan.plan)
    .eq("cycle", plan.cycle);
  if (sub.previous_billing_date) q = q.gte("created_at", sub.previous_billing_date);
  const { data, error } = await q.limit(1);
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

export type IngestOutcome =
  | { ok: true; result: "applied" | "already_applied"; kind: "plan" | "plan_change" | "addon" }
  | { ok: false; reason: "not_ours" | "not_paid" | "unknown_product" | "rejected" | "error" };

/**
 * Applies one Dodo payment to its account, once. Safe to call from the webhook and the checkout
 * return page at the same time: the database function is idempotent on the payment id.
 * A payment is only applied when it paid the list price of what it was for (checks.ts); anything else
 * is recorded for staff review and buys nothing.
 */
export async function ingestDodoPayment(db: SupabaseClient, paymentId: string, deps: SyncDeps = defaultDeps): Promise<IngestOutcome> {
  try {
    const payment = await deps.fetchPayment(paymentId);
    if (payment.status !== "succeeded") return { ok: false, reason: "not_paid" };
    const accountId = await accountForCustomer(db, payment.customer?.customer_id);
    if (!accountId) return { ok: false, reason: "not_ours" };
    const meta = payment.metadata ?? {};
    const base = {
      p_payment_id: payment.payment_id,
      p_account: accountId,
      p_org: str(meta.org_id),
      p_user: str(meta.user_id),
      p_total: payment.total_amount,
      p_tax: payment.tax ?? null,
      p_currency: payment.currency,
    };
    const review = async (kind: "plan" | "addon", why: string, extra: Record<string, unknown> = {}) => {
      await holdForReview(db, { ...base, kind, subscriptionId: payment.subscription_id ?? null, ...extra }, why);
      await deps.audit(str(meta.org_id), "dodo_payment_needs_review", { account: accountId, payment: payment.payment_id, result: why });
      return { ok: false, reason: "rejected" } as const;
    };

    let args: Record<string, unknown>;
    if (payment.subscription_id) {
      const sub = await deps.fetchSubscription(payment.subscription_id);
      const verdict = checkPlanPayment(payment, planForProduct(sub.product_id));
      if (!verdict.ok) return verdict.reason === "unknown_product" ? { ok: false, reason: "unknown_product" } : review("plan", verdict.why);
      // A charge below the plan's full price is the prorated difference of an upgrade: it belongs to the
      // Dodo term that is already running. A full charge pays for the period that starts on its billing date.
      let periodFrom = day(sub.previous_billing_date) ?? day(payment.created_at);
      if (verdict.difference) {
        const { data: term } = await db.rpc("billing_active_term", { p_org: accountId });
        const running = term as { id?: string | null; term_start?: string; source?: string } | null;
        if (!running?.id || running.source !== "dodo" || !running.term_start) return review("plan", "charge below the plan price with no running Dodo term", { plan: verdict.plan, cycle: verdict.cycle });
        periodFrom = running.term_start;
      }
      // An upgrade bought over a running term paid another way (staff, legacy Razorpay, or a cancelled
      // Dodo subscription still running) replaces that term from today.
      const replaceLegacy = !verdict.difference && (str(meta.replace_term) ?? str(sub.metadata?.replace_term)) === "1";
      args = { ...base, p_kind: "plan", p_plan: verdict.plan, p_cycle: verdict.cycle, p_addon_key: null, p_credits: null, p_subscription_id: sub.subscription_id, p_period_from: periodFrom, p_replace_legacy: replaceLegacy };
    } else {
      const verdict = checkAddonPayment(payment);
      if (!verdict.ok) return verdict.reason === "unknown_product" ? { ok: false, reason: "unknown_product" } : review("addon", verdict.why);
      args = { ...base, p_kind: "addon", p_plan: null, p_cycle: null, p_addon_key: verdict.id, p_credits: verdict.credits, p_subscription_id: null, p_period_from: null, p_replace_legacy: false };
    }

    const { data, error } = await db.rpc("dodo_apply_payment", args);
    if (error) throw new Error(error.message);
    const res = data as { result: string; kind?: "plan" | "plan_change" | "addon" } | null;
    if (res?.result === "applied" || res?.result === "already_applied") {
      if (res.result === "applied") await deps.audit(str(meta.org_id), "dodo_payment_applied", { account: accountId, payment: payment.payment_id, kind: res.kind, totalMinor: payment.total_amount, currency: payment.currency });
      // Keep our copy of the subscription current (renewal date, plan) after a charge.
      if (payment.subscription_id) await syncDodoSubscription(db, payment.subscription_id, deps).catch(() => null);
      // A subscription that replaced the term (an upgrade) supersedes any other one that could still charge,
      // such as an auto-renew that was waiting for the old term to end: two subscriptions must never both bill.
      if (res.result === "applied" && args.p_replace_legacy === true && payment.subscription_id) {
        await cancelOtherSubscriptions(db, accountId, payment.subscription_id, deps);
      }
      return { ok: true, result: res.result, kind: res.kind ?? "plan" };
    }
    await deps.audit(str(meta.org_id), "dodo_payment_needs_review", { account: accountId, payment: payment.payment_id, result: res?.result ?? null });
    return { ok: false, reason: "rejected" };
  } catch (e) {
    console.error("dodo ingest failed:", e instanceof Error ? e.message : e);
    return { ok: false, reason: "error" };
  }
}

/** Records a payment that buys nothing until staff look at it. Once per payment id. */
async function holdForReview(
  db: SupabaseClient,
  p: { p_payment_id: string; p_account: string; p_org: string | null; p_user: string | null; p_total: number; p_tax: number | null; p_currency: string; kind: "plan" | "addon"; subscriptionId: string | null; plan?: string; cycle?: string },
  why: string,
) {
  // Name the workspace only while it is still on this account (as dodo_apply_payment does).
  const { data: org } = p.p_org ? await db.from("orgs").select("id").eq("id", p.p_org).eq("billing_account_id", p.p_account).maybeSingle() : { data: null };
  const { error } = await db.from("dodo_payments").upsert(
    {
      account_id: p.p_account,
      org_id: (org?.id as string | undefined) ?? null,
      user_id: p.p_user,
      dodo_payment_id: p.p_payment_id,
      dodo_subscription_id: p.subscriptionId,
      kind: p.kind,
      plan: p.plan ?? null,
      cycle: p.cycle ?? null,
      total_amount: p.p_total,
      tax: p.p_tax,
      currency: p.p_currency,
      status: "needs_review",
      note: why.slice(0, 500),
    },
    { onConflict: "dodo_payment_id", ignoreDuplicates: true },
  );
  if (error) throw new Error(error.message);
  await flagForReview(db, p.p_account, `Dodo payment ${p.p_payment_id} not applied: ${why}`);
}

async function cancelOtherSubscriptions(db: SupabaseClient, accountId: string, keepId: string, deps: SyncDeps) {
  const { data: others } = await db
    .from("dodo_subscriptions")
    .select("dodo_subscription_id")
    .eq("account_id", accountId)
    .neq("dodo_subscription_id", keepId)
    .in("status", [...CHARGING_STATUSES]);
  for (const o of others ?? []) await stopSubscription(db, accountId, o.dodo_subscription_id as string, deps, "an upgrade replaced it");
}

async function flagForReview(db: SupabaseClient, accountId: string, reason: string) {
  await db.from("billing_accounts").update({ billing_review: true }).eq("id", accountId);
  await db.from("billing_accounts").update({ billing_review_reason: reason }).eq("id", accountId).is("billing_review_reason", null);
}

/**
 * The payment's row, applying the payment first when a refund or dispute arrives before it did (the
 * webhook for the payment may still be on its way). Null when there is nothing of ours to change; throws
 * on a transient failure so the webhook asks Dodo to retry.
 */
async function paymentRow(db: SupabaseClient, paymentId: string, deps: SyncDeps) {
  const read = () =>
    db.from("dodo_payments").select("account_id, org_id, total_amount, currency, status, kind, note").eq("dodo_payment_id", paymentId).maybeSingle();
  const first = await read();
  if (first.error) throw new Error(first.error.message);
  if (first.data) return first.data;
  const outcome = await ingestDodoPayment(db, paymentId, deps);
  if (!outcome.ok && outcome.reason === "error") throw new Error(`Dodo payment ${paymentId} could not be applied yet`);
  // Not ours, never succeeded or not one of our products: it bought nothing here.
  const again = await read();
  if (again.error) throw new Error(again.error.message);
  return again.data;
}

/** Ends a Dodo subscription that is still able to charge; a person must step in if Dodo refuses. */
async function stopSubscription(db: SupabaseClient, accountId: string, subscriptionId: string, deps: SyncDeps, why: string) {
  const { data: live } = await db.from("dodo_subscriptions").select("status").eq("dodo_subscription_id", subscriptionId).maybeSingle();
  if (!live || !(CHARGING_STATUSES as readonly string[]).includes(live.status as string)) return;
  try {
    await (deps.cancelSubscription ?? defaultDeps.cancelSubscription!)(subscriptionId);
    await db.from("dodo_subscriptions").update({ status: "cancelled", cancelled_at: new Date().toISOString() }).eq("dodo_subscription_id", subscriptionId);
  } catch (e) {
    await flagForReview(db, accountId, `Dodo subscription ${subscriptionId} should have been cancelled (${why}) but could not be`);
    console.error("dodo cancel subscription failed:", e instanceof Error ? e.message : e);
  }
}

type Reversal = { result: string; subscription_id?: string | null; from_plan?: string | null; plan?: string | null; cycle?: string | null };

/**
 * Takes back what a payment bought (its term, or what is left of an add-on; 0083) and brings the plan in
 * line. The subscription that payment belonged to is ended so it can't charge for a term we took back.
 * The prorated charge of an upgrade undoes the upgrade instead, and the subscription is moved back to the
 * plan it was upgraded from.
 */
async function reversePayment(db: SupabaseClient, paymentId: string, accountId: string, reason: "refund" | "dispute_lost", deps: SyncDeps) {
  const { data, error } = await db.rpc("dodo_reverse_payment", { p_payment_id: paymentId, p_reason: reason });
  if (error) throw new Error(error.message);
  const res = data as Reversal | null;
  if (res?.result === "reversed" && res.subscription_id) await stopSubscription(db, accountId, res.subscription_id, deps, reason);
  if (res?.result === "upgrade_reversed" && res.subscription_id) await revertSubscriptionPlan(db, accountId, paymentId, res, reason, deps);
  await (deps.reconcile ?? defaultDeps.reconcile!)(accountId);
  return res?.result ?? null;
}

const planRef = (plan: unknown, cycle: unknown) => (isPaidPlan(plan) && isCycle(cycle) ? { plan, cycle } : null);

/**
 * Moves the Dodo subscription back to the plan an undone upgrade came from, billing nothing. The database
 * side of the reversal stands whatever happens here; if Dodo can't be moved back, a person is told why.
 */
async function revertSubscriptionPlan(db: SupabaseClient, accountId: string, paymentId: string, res: Reversal, reason: string, deps: SyncDeps) {
  const subscriptionId = res.subscription_id!;
  const needsPerson = async (why: string) => {
    // Put first, so it isn't hidden behind a reason already on the account.
    const { data: acct } = await db.from("billing_accounts").select("billing_review_reason").eq("id", accountId).maybeSingle();
    const before = (acct?.billing_review_reason as string | null | undefined) ?? null;
    const note = `Upgrade charge ${paymentId} taken back (${reason}) and the upgrade undone, but Dodo subscription ${subscriptionId} was not moved back: ${why}`;
    await db
      .from("billing_accounts")
      .update({ billing_review: true, billing_review_reason: before && !before.includes(note) ? `${note}; ${before}` : note })
      .eq("id", accountId);
    await deps.audit(null, "dodo_upgrade_revert_failed", { account: accountId, payment: paymentId, subscription: subscriptionId, why });
  };
  try {
    const sub = await deps.fetchSubscription(subscriptionId);
    const decision = upgradeRevert(
      { productId: sub.product_id, charging: (CHARGING_STATUSES as readonly string[]).includes(sub.status) },
      planRef(res.from_plan, res.cycle),
      planRef(res.plan, res.cycle),
    );
    if (decision.action === "review") return await needsPerson(decision.why);
    if (decision.action === "revert") {
      await (deps.revertPlan ?? defaultDeps.revertPlan!)(subscriptionId, decision.productId);
      await deps.audit(null, "dodo_upgrade_reverted", { account: accountId, payment: paymentId, subscription: subscriptionId, from: res.from_plan, to: res.plan });
    }
  } catch (e) {
    console.error("dodo upgrade revert failed:", e instanceof Error ? e.message : e);
    return await needsPerson(e instanceof Error ? e.message : "Dodo request failed");
  }
  // Keep our copy of the subscription current (its product is the lower plan again).
  await syncDodoSubscription(db, subscriptionId, deps).catch(() => null);
}

/**
 * A full refund takes back what the payment bought. A partial refund changes nothing automatically: the
 * payment is marked and the account goes on the staff review list with the figures.
 */
export async function recordDodoRefund(db: SupabaseClient, input: { refundId?: string | null; paymentId?: string | null }, deps: SyncDeps = defaultDeps) {
  let paymentId = input.paymentId ?? null;
  if (!paymentId && input.refundId) paymentId = (await (deps.fetchRefund ?? defaultDeps.fetchRefund!)(input.refundId)).payment_id;
  if (!paymentId) return null;
  const row = await paymentRow(db, paymentId, deps);
  if (!row) return null;
  const accountId = row.account_id as string;
  const payment = await deps.fetchPayment(paymentId);
  const refunded = (payment.refunds ?? []).filter((r) => r.status === "succeeded").reduce((s, r) => s + (r.amount ?? 0), 0);
  const full = refunded > 0 && refunded >= Number(row.total_amount);
  const figures = `${(refunded / 100).toFixed(2)} of ${(Number(row.total_amount) / 100).toFixed(2)} ${row.currency} on Dodo payment ${paymentId}`;
  if (full) {
    const result = await reversePayment(db, paymentId, accountId, "refund", deps);
    await flagForReview(db, accountId, `Refund of ${figures} (${result === "upgrade_reversed" ? "upgrade undone" : "access taken back"})`);
    await deps.audit(row.org_id as string | null, "dodo_refund_reversed", { payment: paymentId, refundedMinor: refunded, totalMinor: row.total_amount, result });
  } else {
    await db.from("dodo_payments").update({ status: "partially_refunded" }).eq("dodo_payment_id", paymentId).eq("status", "paid");
    await flagForReview(db, accountId, `Partial refund of ${figures}`);
    await deps.audit(row.org_id as string | null, "dodo_partial_refund_needs_review", { payment: paymentId, refundedMinor: refunded, totalMinor: row.total_amount });
  }
  return { full };
}

/** Dispute stages that end it: the money went back to the customer, or it stayed with us. */
const DISPUTE_LOST = ["lost", "accepted"];
const DISPUTE_CLOSED = ["won", "cancelled"];
const LOST_NOTE = "dispute lost";

/**
 * Any open dispute puts the account on hold (credit use refuses while billing_hold is set) and flags it
 * for staff. Lost: the payment is reversed like a full refund and the hold stays until staff clear it.
 * Won or withdrawn: the hold is lifted unless another dispute on the account is open or was lost.
 */
export async function recordDodoDispute(db: SupabaseClient, paymentId: string, stage: string, deps: SyncDeps = defaultDeps) {
  const row = await paymentRow(db, paymentId, deps);
  if (!row) return null;
  const accountId = row.account_id as string;

  if (DISPUTE_CLOSED.includes(stage)) {
    await db.from("dodo_payments").update({ status: "paid" }).eq("dodo_payment_id", paymentId).eq("status", "disputed");
    const { count, error } = await db
      .from("dodo_payments")
      .select("id", { count: "exact", head: true })
      .eq("account_id", accountId)
      .neq("dodo_payment_id", paymentId)
      .or(`status.eq.disputed,note.like."*${LOST_NOTE}*"`);
    if (error) throw new Error(error.message);
    if (!count) await db.from("billing_accounts").update({ billing_hold: false }).eq("id", accountId);
  } else {
    await db.from("billing_accounts").update({ billing_hold: true }).eq("id", accountId);
    if (DISPUTE_LOST.includes(stage)) {
      await reversePayment(db, paymentId, accountId, "dispute_lost", deps);
      if (!String(row.note ?? "").includes(LOST_NOTE)) {
        await db.from("dodo_payments").update({ note: row.note ? `${row.note}; ${LOST_NOTE}` : LOST_NOTE }).eq("dodo_payment_id", paymentId);
      }
    } else {
      await db.from("dodo_payments").update({ status: "disputed" }).eq("dodo_payment_id", paymentId).in("status", ["paid", "partially_refunded"]);
    }
  }
  await flagForReview(db, accountId, `Dispute (${stage}) on Dodo payment ${paymentId}`);
  await deps.audit(row.org_id as string | null, `dodo_dispute_${stage}`, { payment: paymentId });
  return true;
}

/** The account's subscription that can still charge, if any. */
export const CHARGING_STATUSES = ["pending", "active", "on_hold", "past_due", "paused"] as const;

export async function liveDodoSubscription(db: SupabaseClient, accountId: string) {
  const { data } = await db
    .from("dodo_subscriptions")
    .select("dodo_subscription_id, plan, cycle, status, next_billing_date, cancel_at_next_billing_date, scheduled_plan")
    .eq("account_id", accountId)
    .in("status", [...CHARGING_STATUSES])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data as
    | { dodo_subscription_id: string; plan: string | null; cycle: string | null; status: string; next_billing_date: string | null; cancel_at_next_billing_date: boolean; scheduled_plan: string | null }
    | null;
}


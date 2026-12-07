import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/server/supabase/service";
import { gaAttributionParams, gaServerConfigured, gaWhoFrom, sendGaEvent } from "@/server/integrations/ga-server";
import { fetchDodoPayment, fetchDodoRefund, fetchDodoSubscription, type DodoSubscription } from "./client";
import { planForProduct } from "./products";

// Reports billing outcomes to GA4 after the webhook has applied them, so "purchase", "renewal", failed
// payments, cancellations, refunds and disputes show up next to the campaign that brought the customer.
// Runs after the webhook response (see route.ts) and never throws.

const major = (minor: number | null | undefined) => Math.round(Number(minor ?? 0)) / 100;

/** Monthly recurring value of a subscription, in its own currency (annual plans divided by 12). */
function monthlyValue(sub: DodoSubscription): number {
  const amount = major(sub.recurring_pre_tax_amount);
  return sub.payment_frequency_interval === "Year" ? Math.round((amount / 12) * 100) / 100 : amount;
}

const SUBSCRIPTION_EVENTS: Record<string, string> = {
  "subscription.cancelled": "subscription_cancelled",
  "subscription.expired": "subscription_expired",
  "subscription.on_hold": "payment_failed",
  "subscription.failed": "payment_failed",
  "subscription.past_due": "payment_failed",
  "subscription.plan_changed": "plan_change",
};

export async function reportBillingToGa(type: string, data: { payment_id?: string; subscription_id?: string; refund_id?: string }) {
  if (!gaServerConfigured()) return;
  try {
    const db = createServiceClient();
    if (type === "payment.succeeded" && data.payment_id) return await reportPayment(db, data.payment_id);
    if (type === "refund.succeeded" && data.refund_id) return await reportRefund(data.refund_id);
    if (type.startsWith("dispute.") && data.payment_id) return await reportDispute(data.payment_id, type.slice("dispute.".length));
    const name = SUBSCRIPTION_EVENTS[type];
    if (name && data.subscription_id) return await reportSubscription(name, type, data.subscription_id);
  } catch (e) {
    console.warn("[ga-report] failed:", type, e instanceof Error ? e.message : e);
  }
}

async function reportPayment(db: SupabaseClient, paymentId: string) {
  const payment = await fetchDodoPayment(paymentId);
  if (payment.status !== "succeeded") return;
  // Our own row says what was bought and whether the payment was accepted; it is written before this runs.
  const { data: row } = await db
    .from("dodo_payments")
    .select("kind, plan, cycle, addon_key, total_amount, tax, currency, status, user_id, dodo_subscription_id, created_at")
    .eq("dodo_payment_id", paymentId)
    .maybeSingle();
  if (!row || row.status === "needs_review") return;
  const sub = payment.subscription_id ? await fetchDodoSubscription(payment.subscription_id).catch(() => null) : null;
  const who = gaWhoFrom(payment.metadata, sub?.metadata);
  if (!who) return;

  let paymentType: string = row.kind === "addon" ? "addon" : row.kind === "plan_change" ? "plan_change" : "new_subscription";
  if (paymentType === "new_subscription" && row.dodo_subscription_id) {
    const { count } = await db
      .from("dodo_payments")
      .select("id", { count: "exact", head: true })
      .eq("dodo_subscription_id", row.dodo_subscription_id)
      .eq("kind", "plan")
      .lt("created_at", row.created_at);
    if ((count ?? 0) > 0) paymentType = "renewal";
  }
  const itemId = row.kind === "addon" ? String(row.addon_key ?? "addon") : String(row.plan ?? "plan");
  const value = major(Number(row.total_amount) - Number(row.tax ?? 0));
  await sendGaEvent({ ...who, userId: who.userId ?? (row.user_id as string | undefined) }, "purchase", {
    transaction_id: paymentId,
    value,
    currency: String(row.currency ?? payment.currency ?? "USD").toUpperCase(),
    tax: major(row.tax as number | null),
    payment_type: paymentType,
    plan: row.plan ?? undefined,
    billing_cycle: row.cycle ?? undefined,
    items: [{ item_id: itemId, item_name: row.kind === "addon" ? `Credits: ${itemId}` : `${itemId} (${row.cycle ?? ""})`, item_category: row.kind === "addon" ? "addon" : "subscription", price: value, quantity: 1 }],
    ...gaAttributionParams(payment.metadata, sub?.metadata),
  });
}

async function reportRefund(refundId: string) {
  const refund = await fetchDodoRefund(refundId);
  const payment = await fetchDodoPayment(refund.payment_id);
  const sub = payment.subscription_id ? await fetchDodoSubscription(payment.subscription_id).catch(() => null) : null;
  const who = gaWhoFrom(payment.metadata, sub?.metadata);
  if (!who) return;
  await sendGaEvent(who, "refund", {
    transaction_id: refund.payment_id,
    value: major(refund.amount),
    currency: String(refund.currency ?? payment.currency ?? "USD").toUpperCase(),
  });
}

async function reportDispute(paymentId: string, stage: string) {
  const payment = await fetchDodoPayment(paymentId);
  const sub = payment.subscription_id ? await fetchDodoSubscription(payment.subscription_id).catch(() => null) : null;
  const who = gaWhoFrom(payment.metadata, sub?.metadata);
  if (!who) return;
  await sendGaEvent(who, "payment_dispute", {
    transaction_id: paymentId,
    dispute_stage: stage,
    value: major(payment.total_amount - Number(payment.tax ?? 0)),
    currency: String(payment.currency ?? "USD").toUpperCase(),
  });
}

async function reportSubscription(name: string, type: string, subscriptionId: string) {
  const sub = await fetchDodoSubscription(subscriptionId);
  const who = gaWhoFrom(sub.metadata);
  if (!who) return;
  const plan = planForProduct(sub.product_id);
  await sendGaEvent(who, name, {
    subscription_id: subscriptionId,
    subscription_status: sub.status,
    dodo_event: type,
    plan: plan?.plan,
    billing_cycle: plan?.cycle,
    // Monthly recurring revenue at stake: what a cancellation, expiry or failed renewal takes away.
    value: monthlyValue(sub),
    currency: String(sub.currency ?? "USD").toUpperCase(),
    ...gaAttributionParams(sub.metadata),
  });
}

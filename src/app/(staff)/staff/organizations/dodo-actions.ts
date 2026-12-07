"use server";

import { revalidatePath } from "next/cache";
import { ADMIN_BASE } from "@/server/staff/admin-path";
import { authorizeStaff } from "@/server/staff/staff";
import { createServiceClient } from "@/server/supabase/service";
import { logAdminAction } from "@/server/staff/admin-audit";
import { dodoConfigured } from "@/server/billing/dodo/client";
import { ingestDodoPayment, syncDodoSubscription } from "@/server/billing/dodo/sync";

type Result = { ok: true; message: string } | { ok: false; error: string };

/**
 * Staff: re-fetch a Dodo payment (pasted from the Dodo dashboard) and apply it if it belongs to this
 * workspace's billing account. Used when a customer says they paid but the webhook never landed.
 * Idempotent: a payment that is already applied is reported, not applied twice.
 */
export async function reconcileDodoPayment(orgId: string, paymentId: string): Promise<Result> {
  const auth = await authorizeStaff("billing.write");
  if (!auth.ok) return auth;
  if (!dodoConfigured()) return { ok: false, error: "Dodo Payments keys are not configured on this server." };
  const id = paymentId.trim();
  if (!/^[A-Za-z0-9_]+$/.test(id)) return { ok: false, error: "Paste a Dodo payment id (pay_…)." };

  const db = createServiceClient();
  const { data: org } = await db.from("orgs").select("billing_account_id").eq("id", orgId).maybeSingle();
  if (!org) return { ok: false, error: "Organisation not found." };
  const outcome = await ingestDodoPayment(db, id);
  await logAdminAction(auth.email, orgId, "dodo_reconcile", { payment: id, outcome });
  revalidatePath(`${ADMIN_BASE}/organizations/${orgId}`);
  if (outcome.ok) {
    const { data: row } = await db.from("dodo_payments").select("account_id").eq("dodo_payment_id", id).maybeSingle();
    if (row && row.account_id !== org.billing_account_id) return { ok: true, message: "Applied, but to a different billing account (the one that paid)." };
    return { ok: true, message: outcome.result === "applied" ? "Payment found and applied." : "Already applied. Nothing to do." };
  }
  const why: Record<string, string> = {
    not_paid: "That payment hasn't succeeded at Dodo.",
    not_ours: "That payment's Dodo customer isn't linked to any billing account.",
    unknown_product: "That payment is for a product that isn't configured here.",
    rejected: "Dodo payment found but it couldn't be applied automatically. The account is flagged for review.",
    error: "Could not reach Dodo or the database. Try again in a moment.",
  };
  return { ok: false, error: why[outcome.reason] ?? "Could not apply that payment." };
}

/** Staff: refresh our copy of a subscription from Dodo. */
export async function resyncDodoSubscription(orgId: string, subscriptionId: string): Promise<Result> {
  const auth = await authorizeStaff("billing.write");
  if (!auth.ok) return auth;
  if (!dodoConfigured()) return { ok: false, error: "Dodo Payments keys are not configured on this server." };
  try {
    const res = await syncDodoSubscription(createServiceClient(), subscriptionId);
    await logAdminAction(auth.email, orgId, "dodo_subscription_resync", { subscription: subscriptionId, status: res?.status ?? null });
    revalidatePath(`${ADMIN_BASE}/organizations/${orgId}`);
    return res ? { ok: true, message: `Synced. Status: ${res.status}.` } : { ok: false, error: "That subscription's customer isn't linked to a billing account." };
  } catch (e) {
    console.error("dodo resync failed:", e instanceof Error ? e.message : e);
    return { ok: false, error: "Could not reach Dodo. Try again in a moment." };
  }
}

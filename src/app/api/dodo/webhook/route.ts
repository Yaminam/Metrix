import type { SupabaseClient } from "@supabase/supabase-js";
import { after } from "next/server";
import { createServiceClient } from "@/server/supabase/service";
import { logAdminAction } from "@/server/staff/admin-audit";
import { verifyDodoWebhook } from "@/server/billing/dodo/verify";
import { reportBillingToGa } from "@/server/billing/dodo/ga-report";
import { ingestDodoPayment, recordDodoDispute, recordDodoRefund, syncDodoSubscription } from "@/server/billing/dodo/sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ok = () => Response.json({ ok: true });
const retry = () => Response.json({ ok: false }, { status: 500 });

type DodoEvent = { type?: string; data?: { payment_id?: string; subscription_id?: string; refund_id?: string; status?: string } };

/**
 * Dodo Payments webhook (Standard Webhooks). Authenticated by signature only (no session, no cookies).
 * Only ids are read from the body; every payment and subscription is re-fetched from Dodo before
 * anything is applied. Bad signature: 400. Verified events: 200 once handled or deliberately ignored;
 * 500 only for a transient failure so Dodo retries. A webhook id is recorded only once its event was
 * handled, so a redelivery of a handled event is acknowledged at once and a failed one is retried in full.
 */
export async function POST(request: Request) {
  // The signature covers the exact bytes received, so read the raw text first.
  const raw = await request.text();
  const webhookId = request.headers.get("webhook-id");
  const verified = verifyDodoWebhook(
    raw,
    { id: webhookId, timestamp: request.headers.get("webhook-timestamp"), signature: request.headers.get("webhook-signature") },
    process.env.DODO_PAYMENTS_WEBHOOK_SECRET,
  );
  if (!verified || !webhookId) return Response.json({ ok: false }, { status: 400 });

  let event: DodoEvent;
  try {
    event = JSON.parse(raw) as DodoEvent;
  } catch {
    return ok();
  }
  const type = event.type ?? "";
  const data = event.data ?? {};
  const db = createServiceClient();

  try {
    const { data: seen } = await db.from("dodo_webhook_events").select("id").eq("id", webhookId).maybeSingle();
    if (seen) return ok();
    if (!(await handle(db, type, data))) return retry();
    // Analytics only, after the response and only for an event handled for the first time: it can never delay or fail the webhook.
    const report = () => reportBillingToGa(type, data);
    try {
      after(report);
    } catch {
      // No request scope to defer into: still run it, detached. reportBillingToGa never throws.
      void report();
    }
    // Handlers are idempotent, so two deliveries racing here is harmless; this only saves repeat work.
    const { error } = await db.from("dodo_webhook_events").upsert({ id: webhookId }, { onConflict: "id", ignoreDuplicates: true });
    if (error) console.error("dodo webhook id not recorded:", error.message);
    return ok();
  } catch (e) {
    console.error(`dodo webhook ${type} failed:`, e instanceof Error ? e.message : e);
    return retry();
  }
}

/** True once the event is handled or deliberately ignored; false (or a throw) to have Dodo retry. */
async function handle(db: SupabaseClient, type: string, data: NonNullable<DodoEvent["data"]>): Promise<boolean> {
  if (type === "payment.succeeded") {
    if (!data.payment_id) return true;
    const outcome = await ingestDodoPayment(db, data.payment_id);
    // Not ours, or refused on purpose (already flagged for staff): acknowledge.
    return outcome.ok || outcome.reason !== "error";
  }
  if (type === "refund.succeeded") {
    // Throws (so Dodo retries) when the payment can't be applied or reversed yet.
    await recordDodoRefund(db, { refundId: data.refund_id, paymentId: data.payment_id });
    return true;
  }
  if (type.startsWith("dispute.")) {
    if (data.payment_id) await recordDodoDispute(db, data.payment_id, type.slice("dispute.".length));
    return true;
  }
  if (type.startsWith("subscription.")) {
    if (!data.subscription_id) return true;
    const synced = await syncDodoSubscription(db, data.subscription_id);
    // A renewal that keeps failing needs a person: record it for staff.
    if (synced && (type === "subscription.on_hold" || type === "subscription.past_due" || type === "subscription.failed")) {
      await logAdminAction("system", null, `dodo_${type.replace(".", "_")}`, { account: synced.accountId, subscription: data.subscription_id });
    }
    return true;
  }
  return true;
}

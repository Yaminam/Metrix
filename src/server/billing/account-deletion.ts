import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchDodoSubscription, patchDodoSubscription } from "@/server/billing/dodo/client";
import { CHARGING_STATUSES } from "@/server/billing/dodo/sync";

/**
 * The plan and its Dodo subscription belong to the person's billing account (0076). Deleting a
 * workspace leaves them alone; deleting the person ends them, so future charges must be stopped first.
 */

const charging = (status: string) => (CHARGING_STATUSES as readonly string[]).includes(status);

/**
 * Cancels every Dodo subscription on the billing account that could still charge. Returns false if any
 * could not be confirmed stopped; the caller must then keep the account, because once the person is
 * gone nothing in the app can stop the charges.
 */
export async function stopAccountAutoRenew(
  db: SupabaseClient,
  accountId: string,
  deps: { cancel: (id: string) => Promise<unknown>; fetch: typeof fetchDodoSubscription } = {
    cancel: (id) => patchDodoSubscription(id, { status: "cancelled" }),
    fetch: fetchDodoSubscription,
  },
): Promise<boolean> {
  const { data: live, error } = await db.from("dodo_subscriptions").select("dodo_subscription_id").eq("account_id", accountId).in("status", [...CHARGING_STATUSES]);
  if (error) {
    // Dodo tables not migrated yet (0078): no subscription can exist, so there is nothing to stop.
    if (error.code === "42P01" || error.code === "PGRST205") return true;
    console.error("stopAccountAutoRenew: lookup failed:", error.code, error.message);
    return false;
  }
  for (const row of live ?? []) {
    const id = row.dodo_subscription_id as string;
    try {
      await deps.cancel(id);
    } catch {
      // Cancelling fails on a subscription Dodo has already ended; that is fine as long as it can no longer charge.
      const current = await deps.fetch(id).catch(() => null);
      if (!current || charging(current.status)) return false;
    }
    await db.from("dodo_subscriptions").update({ status: "cancelled", cancelled_at: new Date().toISOString() }).eq("dodo_subscription_id", id);
  }
  return true;
}

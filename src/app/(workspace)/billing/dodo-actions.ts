"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/server/supabase/server";
import { createServiceClient } from "@/server/supabase/service";
import { withinRateLimit } from "@/server/security/rate-limit";
import { ownsAccount } from "@/server/billing/account";
import { SUBSCRIPTION_COLUMNS, type OrgSubscriptionRow } from "@/server/billing/subscription";
import { SITE_URL } from "@/config/site";
import { gaCheckoutMetadata } from "@/server/integrations/ga-server";
import { PLAN_DEFS } from "@/lib/billing/commercials";
import { changeDodoPlan, createDodoCheckout, createDodoCustomer, createDodoPortalLink, fetchDodoPayment, patchDodoSubscription } from "@/server/billing/dodo/client";
import { onlineCheckoutEnabled } from "@/server/billing/online";
import { isCycle, isPaidPlan, planProductId, purchasableAddon } from "@/server/billing/dodo/products";
import { planAction } from "@/server/billing/dodo/rules";
import { accountForCustomer, ingestDodoPayment, liveDodoSubscription, syncDodoSubscription } from "@/server/billing/dodo/sync";

// Customer-facing messages only: provider errors are logged, never returned.

export type Redirect = { ok: true; url: string } | { ok: false; error: string };
export type Done = { ok: true; message: string } | { ok: false; error: string };

const GENERIC = "We couldn't start the payment. Please try again in a moment.";
const NO_ACCESS = "Only the person this plan is billed to can make payments.";

type Gate = { ok: true; userId: string; email: string; name: string; account: OrgSubscriptionRow & { dodo_customer_id: string | null } } | { ok: false; error: string };

async function gate(accountId: string, bucket: string, perHour: number): Promise<Gate> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in again." };
  if (!(await ownsAccount(supabase, accountId, user.id))) return { ok: false, error: NO_ACCESS };
  if (!onlineCheckoutEnabled()) return { ok: false, error: "Online payment isn't available yet. Press Talk to us on a plan and our team will set it up." };
  if (!(await withinRateLimit(`dodo:${bucket}:${user.id}`, perHour, 3600))) return { ok: false, error: "You're doing that a lot. Please try again in a little while." };
  const { data: account } = await createServiceClient().from("billing_accounts").select(`${SUBSCRIPTION_COLUMNS}, dodo_customer_id`).eq("id", accountId).maybeSingle();
  if (!account) return { ok: false, error: "We couldn't find your billing account." };
  const meta = user.user_metadata ?? {};
  const name = String(meta.username ?? meta.full_name ?? meta.name ?? user.email ?? "Customer");
  return { ok: true, userId: user.id, email: user.email ?? "", name, account: account as unknown as OrgSubscriptionRow & { dodo_customer_id: string | null } };
}

/** The Dodo customer for this account, created once. */
async function customerFor(accountId: string, g: Extract<Gate, { ok: true }>): Promise<string> {
  if (g.account.dodo_customer_id) return g.account.dodo_customer_id;
  const created = await createDodoCustomer({ email: g.email, name: g.name });
  const db = createServiceClient();
  // Only set it if no other request did first; then read back whichever won.
  await db.from("billing_accounts").update({ dodo_customer_id: created.customer_id }).eq("id", accountId).is("dodo_customer_id", null);
  const { data } = await db.from("billing_accounts").select("dodo_customer_id").eq("id", accountId).single();
  return data!.dodo_customer_id as string;
}

/** The workspace a purchase was made from, if it really is one this account pays for. */
async function sourceOrg(accountId: string, fromOrgId: string | null | undefined): Promise<string> {
  if (!fromOrgId) return "";
  const { data } = await createServiceClient().from("orgs").select("id").eq("id", fromOrgId).eq("billing_account_id", accountId).maybeSingle();
  return (data?.id as string | undefined) ?? "";
}

function refresh() {
  revalidatePath("/billing");
  revalidatePath("/(workspace)/orgs/[orgId]/billing", "page");
  revalidatePath("/dashboard");
  revalidatePath("/account");
}

const returnUrl = () => `${SITE_URL}/billing?checkout=done`;

/** Starts a plan subscription in Dodo's hosted checkout. The price comes from the Dodo product only. */
export async function startPlanCheckout(accountId: string, plan: string, cycle: string, fromOrgId?: string | null): Promise<Redirect> {
  if (!isPaidPlan(plan) || !isCycle(cycle)) return { ok: false, error: "Choose a plan and billing period." };
  const g = await gate(accountId, "start", 10);
  if (!g.ok) return g;
  const live = await liveDodoSubscription(createServiceClient(), accountId);
  const action = planAction(g.account, live, plan, cycle);
  if (action.kind === "contact") return { ok: false, error: action.reason };
  if (action.kind !== "subscribe") return { ok: false, error: "You already have a subscription. Use Upgrade or Downgrade to switch plans." };
  const productId = planProductId(plan, cycle);
  if (!productId) return { ok: false, error: "That plan isn't available online yet. Please contact us." };
  try {
    const customerId = await customerFor(accountId, g);
    const session = await createDodoCheckout({
      productId,
      customerId,
      returnUrl: returnUrl(),
      trialDays: action.trialDays,
      metadata: { ...(await gaCheckoutMetadata()), account_id: accountId, org_id: await sourceOrg(accountId, fromOrgId), user_id: g.userId, kind: "plan", plan, cycle, ...(action.replacesTerm ? { replace_term: "1" } : {}) },
    });
    if (!session.checkout_url) return { ok: false, error: GENERIC };
    return { ok: true, url: session.checkout_url };
  } catch (e) {
    console.error("dodo startPlanCheckout failed:", e instanceof Error ? e.message : e);
    return { ok: false, error: GENERIC };
  }
}

/** Starts a one-time credit top-up for an account on a paid plan. */
export async function startAddonCheckout(accountId: string, addonId: string, fromOrgId?: string | null): Promise<Redirect> {
  const addon = purchasableAddon(addonId);
  if (!addon) return { ok: false, error: "That add-on isn't available online. Please contact us." };
  const g = await gate(accountId, "addon", 10);
  if (!g.ok) return g;
  if (g.account.plan === "trial") return { ok: false, error: "Add-ons are for paid plans. Choose a plan first." };
  try {
    const customerId = await customerFor(accountId, g);
    const session = await createDodoCheckout({
      productId: addon.productId,
      customerId,
      returnUrl: returnUrl(),
      metadata: { ...(await gaCheckoutMetadata()), account_id: accountId, org_id: await sourceOrg(accountId, fromOrgId), user_id: g.userId, kind: "addon", addon: addon.id },
    });
    if (!session.checkout_url) return { ok: false, error: GENERIC };
    return { ok: true, url: session.checkout_url };
  } catch (e) {
    console.error("dodo startAddonCheckout failed:", e instanceof Error ? e.message : e);
    return { ok: false, error: GENERIC };
  }
}

/**
 * Called by the billing page when Dodo sends the customer back. The webhook applies the payment too;
 * doing it here as well means the page is up to date at once. Everything is re-fetched from Dodo.
 */
export async function confirmCheckoutReturn(accountId: string, input: { paymentId?: string | null; subscriptionId?: string | null }): Promise<Done> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !(await ownsAccount(supabase, accountId, user.id))) return { ok: false, error: NO_ACCESS };
  if (!(await withinRateLimit(`dodo:confirm:${user.id}`, 30, 3600))) return { ok: false, error: "You're doing that a lot. Please try again in a little while." };
  const db = createServiceClient();
  try {
    if (input.subscriptionId) await syncDodoSubscription(db, input.subscriptionId).catch(() => null);
    if (input.paymentId) {
      const payment = await fetchDodoPayment(input.paymentId);
      if ((await accountForCustomer(db, payment.customer?.customer_id)) !== accountId) return { ok: false, error: "We couldn't match that payment to your account." };
      const outcome = await ingestDodoPayment(db, input.paymentId);
      refresh();
      if (outcome.ok) return { ok: true, message: outcome.kind === "addon" ? "Payment received. Your credits were added." : "Payment received. Your plan is active." };
      if (outcome.reason === "not_paid") return { ok: false, error: "Your payment is still being confirmed. Refresh in a minute; if it doesn't update, contact us." };
      return { ok: false, error: "We received your payment but couldn't apply it automatically. Our team has been notified and will fix it shortly." };
    }
    refresh();
    return { ok: true, message: "Your subscription is set up." };
  } catch (e) {
    console.error("dodo confirmCheckoutReturn failed:", e instanceof Error ? e.message : e);
    return { ok: false, error: "We couldn't confirm the payment yet. Refresh in a minute." };
  }
}

/** Upgrade now (prorated difference charged, renewal date unchanged) or downgrade at the next billing date. */
export async function changePlan(accountId: string, plan: string): Promise<Done> {
  if (!isPaidPlan(plan)) return { ok: false, error: "Choose a plan." };
  const g = await gate(accountId, "change", 10);
  if (!g.ok) return g;
  const db = createServiceClient();
  const live = await liveDodoSubscription(db, accountId);
  if (!live || !live.cycle || !isCycle(live.cycle)) return { ok: false, error: "You don't have a subscription to change. Choose a plan instead." };
  const action = planAction(g.account, live, plan, live.cycle);
  if (action.kind === "contact") return { ok: false, error: action.reason };
  if (action.kind !== "upgrade" && action.kind !== "downgrade") return { ok: false, error: "You're already on that plan." };
  const productId = planProductId(plan, live.cycle);
  if (!productId) return { ok: false, error: "That plan isn't available online yet. Please contact us." };

  try {
    const res = await changeDodoPlan(live.dodo_subscription_id, { productId, when: action.kind === "upgrade" ? "now" : "next_billing_date" });
    await syncDodoSubscription(db, live.dodo_subscription_id).catch(() => null);
    if (res.payment_id) await ingestDodoPayment(db, res.payment_id).catch(() => null);
    refresh();
    const name = PLAN_DEFS[plan].name;
    return action.kind === "upgrade"
      ? { ok: true, message: `You're on ${name} now. The prorated difference was charged; your renewal date stays the same.` }
      : { ok: true, message: `You'll move to ${name} on your next billing date. You keep your current plan until then.` };
  } catch (e) {
    const status = (e as { status?: number }).status;
    console.error("dodo changePlan failed:", e instanceof Error ? e.message : e);
    if (status === 409) return { ok: false, error: "A plan change is already scheduled. Contact us if you want to undo it." };
    return { ok: false, error: action.kind === "upgrade" ? "We couldn't charge the upgrade. Check your payment method and try again." : "We couldn't schedule the change. Please try again." };
  }
}

/** Auto-renew off = cancel at the next billing date; the period already paid for keeps running. */
export async function setAutoRenew(accountId: string, on: boolean): Promise<Done> {
  const g = await gate(accountId, "autorenew", 20);
  if (!g.ok) return g;
  const db = createServiceClient();
  const live = await liveDodoSubscription(db, accountId);
  if (!live) return { ok: false, error: "You don't have a subscription." };
  try {
    await patchDodoSubscription(live.dodo_subscription_id, { cancel_at_next_billing_date: !on });
    await syncDodoSubscription(db, live.dodo_subscription_id);
    refresh();
    return { ok: true, message: on ? "Auto-renew is on." : "Auto-renew is off. Your plan stays active until the end of the period you paid for." };
  } catch (e) {
    console.error("dodo setAutoRenew failed:", e instanceof Error ? e.message : e);
    return { ok: false, error: "We couldn't update auto-renew right now. Please try again or contact us." };
  }
}

/** Dodo's customer portal: payment method and invoices. */
export async function openBillingPortal(accountId: string): Promise<Redirect> {
  const g = await gate(accountId, "portal", 20);
  if (!g.ok) return g;
  if (!g.account.dodo_customer_id) return { ok: false, error: "You haven't made a payment yet." };
  try {
    const { link } = await createDodoPortalLink(g.account.dodo_customer_id, `${SITE_URL}/billing`);
    return { ok: true, url: link };
  } catch (e) {
    console.error("dodo openBillingPortal failed:", e instanceof Error ? e.message : e);
    return { ok: false, error: "We couldn't open the billing portal. Please try again." };
  }
}

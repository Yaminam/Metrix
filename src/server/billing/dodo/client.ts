import "server-only";

// Minimal Dodo Payments REST client (no SDK): Bearer auth with the API key.
// Only the calls the checkout, plan-change and webhook flows need.
// https://docs.dodopayments.com/api-reference

const TIMEOUT_MS = 10_000;

/**
 * Fails closed: the environment must be named exactly, and a production server only talks to test mode
 * (where payments are fake) when DODO_ALLOW_TEST_MODE=1 says so on purpose.
 */
export function dodoApiBase(): string {
  const env = process.env.DODO_PAYMENTS_ENVIRONMENT;
  if (env === "live_mode") return "https://live.dodopayments.com";
  if (env === "test_mode") {
    if (process.env.NODE_ENV === "production" && process.env.DODO_ALLOW_TEST_MODE !== "1") {
      throw new DodoError("Dodo test mode is not allowed in production (set DODO_ALLOW_TEST_MODE=1 to allow it)", 0);
    }
    return "https://test.dodopayments.com";
  }
  throw new DodoError("DODO_PAYMENTS_ENVIRONMENT must be live_mode or test_mode", 0);
}

export function dodoConfigured(): boolean {
  return Boolean(process.env.DODO_PAYMENTS_API_KEY);
}

export class DodoError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function call<T>(path: string, init: { method?: "GET" | "POST" | "PATCH"; body?: unknown } = {}): Promise<T> {
  const key = process.env.DODO_PAYMENTS_API_KEY;
  if (!key) throw new DodoError("Dodo Payments is not configured", 0);
  const res = await fetch(`${dodoApiBase()}${path}`, {
    method: init.method ?? "GET",
    headers: {
      authorization: `Bearer ${key}`,
      ...(init.body ? { "content-type": "application/json" } : {}),
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  const text = await res.text();
  const json = text ? ((() => { try { return JSON.parse(text); } catch { return null; } })() as (T & { message?: string; code?: string }) | null) : ({} as T);
  if (!res.ok || json === null) {
    // The provider's message can be logged; it is never shown to customers.
    throw new DodoError((json as { message?: string } | null)?.message ?? `Dodo HTTP ${res.status}`, res.status);
  }
  return json as T;
}

export type DodoCustomer = { customer_id: string; email: string; name?: string | null };

export type DodoSubscription = {
  subscription_id: string;
  product_id: string;
  status: "pending" | "active" | "on_hold" | "paused" | "cancelled" | "failed" | "expired" | "past_due" | string;
  customer: { customer_id: string; email?: string | null };
  metadata?: Record<string, unknown> | null;
  next_billing_date?: string | null;
  previous_billing_date?: string | null;
  cancel_at_next_billing_date?: boolean;
  cancelled_at?: string | null;
  payment_frequency_interval?: "Day" | "Week" | "Month" | "Year";
  scheduled_change?: { product_id?: string | null; effective_at?: string | null } | null;
  recurring_pre_tax_amount?: number;
  currency?: string;
};

export type DodoPayment = {
  payment_id: string;
  status: string;
  total_amount: number;
  tax?: number | null;
  currency: string;
  subscription_id?: string | null;
  metadata?: Record<string, unknown> | null;
  customer: { customer_id: string; email?: string | null };
  product_cart?: { product_id: string; quantity: number }[] | null;
  refunds?: { refund_id?: string; amount?: number | null; status?: string }[] | null;
  created_at: string;
};

export type DodoRefund = { refund_id: string; payment_id: string; amount?: number | null; status: string; currency?: string | null };

export function createDodoCustomer(input: { email: string; name: string }) {
  return call<DodoCustomer>("/customers", { method: "POST", body: input });
}

/** Hosted checkout. Returns the URL the browser is sent to. */
export function createDodoCheckout(input: {
  productId: string;
  customerId: string;
  returnUrl: string;
  metadata: Record<string, string>;
  trialDays?: number;
}) {
  return call<{ session_id: string; checkout_url?: string | null }>("/checkouts", {
    method: "POST",
    body: {
      product_cart: [{ product_id: input.productId, quantity: 1 }],
      customer: { customer_id: input.customerId },
      return_url: input.returnUrl,
      metadata: input.metadata,
      // Prices are only what the product says: no discount codes, and no switching to a local currency
      // (a payment that doesn't match the list price in USD is held for review, checks.ts).
      feature_flags: { allow_discount_code: false, allow_currency_selection: false },
      ...(input.trialDays ? { subscription_data: { trial_period_days: input.trialDays } } : {}),
    },
  });
}

export function fetchDodoPayment(paymentId: string) {
  return call<DodoPayment>(`/payments/${encodeURIComponent(paymentId)}`);
}

export function fetchDodoSubscription(subscriptionId: string) {
  return call<DodoSubscription>(`/subscriptions/${encodeURIComponent(subscriptionId)}`);
}

export function fetchDodoRefund(refundId: string) {
  return call<DodoRefund>(`/refunds/${encodeURIComponent(refundId)}`);
}

export function patchDodoSubscription(subscriptionId: string, body: { cancel_at_next_billing_date?: boolean; status?: "cancelled"; metadata?: Record<string, string> }) {
  return call<DodoSubscription>(`/subscriptions/${encodeURIComponent(subscriptionId)}`, { method: "PATCH", body });
}

/**
 * Upgrade: charged the prorated difference now, renewal date unchanged.
 * Downgrade: scheduled for the next billing date, nothing charged now.
 */
export function changeDodoPlan(subscriptionId: string, input: { productId: string; when: "now" | "next_billing_date" }) {
  return call<{ payment_id?: string | null }>(`/subscriptions/${encodeURIComponent(subscriptionId)}/change-plan`, {
    method: "POST",
    body: {
      product_id: input.productId,
      quantity: 1,
      proration_billing_mode: input.when === "now" ? "difference_immediately" : "do_not_bill",
      effective_at: input.when === "now" ? "immediately" : "next_billing_date",
      ...(input.when === "now" ? { on_payment_failure: "prevent_change" } : {}),
    },
  });
}

/**
 * Undoes an upgrade whose charge was refunded or lost to a chargeback: back to the lower product at once,
 * with nothing charged or credited (the refund already settled the money), renewal date unchanged.
 */
export function revertDodoPlan(subscriptionId: string, productId: string) {
  return call<{ payment_id?: string | null }>(`/subscriptions/${encodeURIComponent(subscriptionId)}/change-plan`, {
    method: "POST",
    body: { product_id: productId, quantity: 1, proration_billing_mode: "do_not_bill", effective_at: "immediately" },
  });
}

/** A short-lived link to Dodo's customer portal (payment method, invoices). */
export function createDodoPortalLink(customerId: string, returnUrl: string) {
  return call<{ link: string }>(`/customers/${encodeURIComponent(customerId)}/customer-portal/session?return_url=${encodeURIComponent(returnUrl)}`, { method: "POST" });
}

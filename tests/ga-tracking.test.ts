import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (k: string) => (jar.has(k) ? { value: jar.get(k) } : undefined) }) }));

const dodo = vi.hoisted(() => ({ payment: vi.fn(), sub: vi.fn(), refund: vi.fn() }));
vi.mock("@/server/billing/dodo/client", () => ({ fetchDodoPayment: dodo.payment, fetchDodoSubscription: dodo.sub, fetchDodoRefund: dodo.refund }));

let paymentRows: Record<string, unknown>[] = [];
let priorPayments = 0;
vi.mock("@/server/supabase/service", () => ({
  createServiceClient: () => ({
    from: () => {
      const q: Record<string, unknown> = {};
      q.select = (_c: string, opts?: { head?: boolean }) => (opts?.head ? { eq: () => ({ eq: () => ({ lt: async () => ({ count: priorPayments }) }) }) } : q);
      q.eq = () => q;
      q.maybeSingle = async () => ({ data: paymentRows[0] ?? null });
      return q;
    },
  }),
}));

import { gaAttributionParams, gaCheckoutMetadata, gaWhoFrom, sendGaEvent } from "@/server/integrations/ga-server";
import { authEventFor } from "@/lib/auth-event";
import { reportBillingToGa } from "@/server/billing/dodo/ga-report";

const CID = "1234567890.1759000000";
const fetchMock = vi.fn();

beforeEach(() => {
  jar.clear();
  paymentRows = [];
  priorPayments = 0;
  Object.values(dodo).forEach((f) => f.mockReset());
  fetchMock.mockReset().mockResolvedValue(new Response(null, { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("NEXT_PUBLIC_GA_MEASUREMENT_ID", "G-TEST123456");
  vi.stubEnv("GA_API_SECRET", "s3cret");
  vi.stubEnv("DODO_PRODUCT_PRO_MONTHLY", "pdt_pro_m");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const sent = () => fetchMock.mock.calls.map((c) => ({ url: String(c[0]), body: JSON.parse(String(c[1].body)) }));

describe("gaCheckoutMetadata", () => {
  it("is empty without a GA cookie (no consent), whatever else is present", async () => {
    jar.set("hl_attr", encodeURIComponent(JSON.stringify({ utm_source: "x" })));
    expect(await gaCheckoutMetadata()).toEqual({});
  });
  it("copies client id, session id and a single packed campaign key", async () => {
    jar.set("_ga", `GA1.1.${CID}`);
    jar.set("_ga_TEST123456", "GS2.1.s1759001111$o1$g1$t1759001200$j0");
    jar.set("hl_attr", encodeURIComponent(JSON.stringify({ utm_source: "google", utm_medium: "cpc", utm_campaign: "launch", gclid: "abc", evil: "<script>" })));
    const m = await gaCheckoutMetadata();
    expect(m.ga_cid).toBe(CID);
    expect(m.ga_sid).toBe("1759001111");
    expect(Object.keys(m).sort()).toEqual(["at", "ga_cid", "ga_sid"]);
    expect(new URLSearchParams(m.at).get("utm_campaign")).toBe("launch");
    expect(m.at).not.toContain("evil");
  });
  it("rejects a malformed _ga cookie", async () => {
    jar.set("_ga", "GA1.1.not-a-number");
    expect(await gaCheckoutMetadata()).toEqual({});
  });
});

describe("gaWhoFrom / gaAttributionParams", () => {
  it("needs a valid client id and ignores junk ids", () => {
    expect(gaWhoFrom({ ga_cid: "nope" })).toBeNull();
    expect(gaWhoFrom({})).toBeNull();
    expect(gaWhoFrom(null, { ga_cid: CID, user_id: "7f1c2a9e-1111-4222-8333-444455556666", ga_sid: "1759001111" })).toEqual({ cid: CID, sid: "1759001111", userId: "7f1c2a9e-1111-4222-8333-444455556666" });
    expect(gaWhoFrom({ ga_cid: CID, user_id: "not-a-uuid" })?.userId).toBeUndefined();
  });
  it("turns the packed key into campaign params", () => {
    expect(gaAttributionParams({ at: "utm_source=google&utm_medium=cpc&utm_campaign=launch&gclid=abc" })).toEqual({ campaign_source: "google", campaign_medium: "cpc", campaign_campaign: "launch" });
    expect(gaAttributionParams({})).toEqual({});
  });
});

describe("sendGaEvent", () => {
  it("does nothing without the API secret", async () => {
    vi.stubEnv("GA_API_SECRET", "");
    expect(await sendGaEvent({ cid: CID }, "purchase")).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("posts to the collect endpoint with client, user and session ids", async () => {
    expect(await sendGaEvent({ cid: CID, sid: "1759001111", userId: "u" }, "purchase", { value: 49 })).toBe(true);
    const [call] = sent();
    expect(call.url).toContain("https://www.google-analytics.com/mp/collect?measurement_id=G-TEST123456&api_secret=s3cret");
    expect(call.body).toMatchObject({ client_id: CID, user_id: "u", events: [{ name: "purchase", params: { session_id: "1759001111", value: 49, engagement_time_msec: 1 } }] });
  });
  it("never throws when Google is unreachable", async () => {
    fetchMock.mockRejectedValue(new Error("down"));
    await expect(sendGaEvent({ cid: CID }, "purchase")).resolves.toBe(false);
  });
});

describe("authEventFor", () => {
  const user = (over: Record<string, unknown>) => ({ app_metadata: { provider: "google" }, created_at: "2026-10-04T10:00:00Z", last_sign_in_at: "2026-10-04T10:00:05Z", email_confirmed_at: "2026-10-04T10:00:00Z", ...over }) as never;
  it("a brand-new Google account is a sign_up, an old one a login", () => {
    expect(authEventFor(user({}), "oauth")).toBe("sign_up.google");
    expect(authEventFor(user({ created_at: "2026-01-01T00:00:00Z" }), "oauth")).toBe("login.google");
  });
  it("an email account is new at the moment its email is confirmed, not when it was created", () => {
    const e = { app_metadata: { provider: "email" }, created_at: "2026-10-01T00:00:00Z", email_confirmed_at: "2026-10-04T10:00:00Z", last_sign_in_at: "2026-10-04T10:00:03Z" };
    expect(authEventFor(e as never, "otp")).toBe("signup_confirmed.email");
    expect(authEventFor({ ...e, email_confirmed_at: "2026-10-01T00:05:00Z" } as never, "oauth")).toBe("login.email");
    expect(authEventFor({ ...e, email_confirmed_at: "2026-10-01T00:05:00Z" } as never, "otp")).toBeNull();
  });
  it("no user, no event", () => expect(authEventFor(null, "oauth")).toBeNull());
});

describe("reportBillingToGa", () => {
  const meta = { ga_cid: CID, ga_sid: "1759001111", user_id: "7f1c2a9e-1111-4222-8333-444455556666", at: "utm_source=google&utm_campaign=launch" };
  const payment = { payment_id: "pay_1", status: "succeeded", total_amount: 12900, tax: 0, currency: "USD", subscription_id: "sub_1", metadata: meta, customer: { customer_id: "c" }, created_at: "x" };

  it("sends a purchase for a first subscription payment, with value, campaign and de-dupe id", async () => {
    dodo.payment.mockResolvedValue(payment);
    dodo.sub.mockResolvedValue({ subscription_id: "sub_1", product_id: "pdt_pro_m", status: "active", metadata: meta, customer: { customer_id: "c" } });
    paymentRows = [{ kind: "plan", plan: "pro", cycle: "monthly", addon_key: null, total_amount: 12900, tax: 0, currency: "USD", status: "paid", user_id: null, dodo_subscription_id: "sub_1", created_at: "2026-10-04" }];
    await reportBillingToGa("payment.succeeded", { payment_id: "pay_1" });
    const [call] = sent();
    expect(call.body.events[0]).toMatchObject({ name: "purchase", params: { transaction_id: "pay_1", value: 129, currency: "USD", payment_type: "new_subscription", plan: "pro", campaign_source: "google", campaign_campaign: "launch" } });
  });
  it("labels a later payment on the same subscription a renewal", async () => {
    priorPayments = 1;
    dodo.payment.mockResolvedValue(payment);
    dodo.sub.mockResolvedValue({ subscription_id: "sub_1", product_id: "pdt_pro_m", status: "active", metadata: meta, customer: { customer_id: "c" } });
    paymentRows = [{ kind: "plan", plan: "pro", cycle: "monthly", total_amount: 12900, tax: 0, currency: "USD", status: "paid", dodo_subscription_id: "sub_1", created_at: "2026-11-04" }];
    await reportBillingToGa("payment.succeeded", { payment_id: "pay_2" });
    expect(sent()[0].body.events[0].params.payment_type).toBe("renewal");
  });
  it("sends nothing when the customer never consented (no client id), or the payment needs review", async () => {
    dodo.payment.mockResolvedValue({ ...payment, metadata: { account_id: "a" } });
    dodo.sub.mockResolvedValue({ subscription_id: "sub_1", product_id: "pdt_pro_m", status: "active", metadata: {}, customer: { customer_id: "c" } });
    paymentRows = [{ kind: "plan", plan: "pro", cycle: "monthly", total_amount: 12900, tax: 0, currency: "USD", status: "paid", dodo_subscription_id: "sub_1", created_at: "2026-10-04" }];
    await reportBillingToGa("payment.succeeded", { payment_id: "pay_1" });
    dodo.payment.mockResolvedValue(payment);
    paymentRows[0].status = "needs_review";
    await reportBillingToGa("payment.succeeded", { payment_id: "pay_1" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("reports a failed renewal with the monthly revenue at stake (annual plans divided by 12)", async () => {
    dodo.sub.mockResolvedValue({ subscription_id: "sub_1", product_id: "pdt_pro_m", status: "on_hold", metadata: meta, customer: { customer_id: "c" }, recurring_pre_tax_amount: 129000, payment_frequency_interval: "Year", currency: "USD" });
    await reportBillingToGa("subscription.on_hold", { subscription_id: "sub_1" });
    expect(sent()[0].body.events[0]).toMatchObject({ name: "payment_failed", params: { value: 107.5, plan: "pro", billing_cycle: "monthly", subscription_status: "on_hold" } });
  });
  it("maps cancel, refund and dispute events and ignores unrelated ones", async () => {
    dodo.sub.mockResolvedValue({ subscription_id: "sub_1", product_id: "pdt_pro_m", status: "cancelled", metadata: meta, customer: { customer_id: "c" }, recurring_pre_tax_amount: 12900, payment_frequency_interval: "Month", currency: "USD" });
    dodo.payment.mockResolvedValue(payment);
    dodo.refund.mockResolvedValue({ refund_id: "r1", payment_id: "pay_1", amount: 12900, status: "succeeded", currency: "USD" });
    await reportBillingToGa("subscription.cancelled", { subscription_id: "sub_1" });
    await reportBillingToGa("refund.succeeded", { refund_id: "r1" });
    await reportBillingToGa("dispute.opened", { payment_id: "pay_1" });
    await reportBillingToGa("subscription.active", { subscription_id: "sub_1" });
    expect(sent().map((s) => s.body.events[0].name)).toEqual(["subscription_cancelled", "refund", "payment_dispute"]);
  });
  it("does nothing, and calls nobody, when the API secret is not configured", async () => {
    vi.stubEnv("GA_API_SECRET", "");
    await reportBillingToGa("payment.succeeded", { payment_id: "pay_1" });
    expect(dodo.payment).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

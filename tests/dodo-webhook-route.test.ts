import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signDodoWebhook } from "@/server/billing/dodo/verify";

const ingestDodoPayment = vi.fn();
const recordDodoRefund = vi.fn();
const recordDodoDispute = vi.fn();
const syncDodoSubscription = vi.fn();
const logAdminAction = vi.fn();
vi.mock("@/server/billing/dodo/sync", () => ({ ingestDodoPayment, recordDodoRefund, recordDodoDispute, syncDodoSubscription }));
// Just enough of the service client for the webhook-id table.
const seenIds = new Set<string>();
const fakeDb = {
  from: () => ({
    select: () => ({ eq: (_c: string, id: string) => ({ maybeSingle: async () => ({ data: seenIds.has(id) ? { id } : null, error: null }) }) }),
    upsert: async (row: { id: string }) => {
      seenIds.add(row.id);
      return { error: null };
    },
  }),
};
vi.mock("@/server/supabase/service", () => ({ createServiceClient: () => fakeDb }));
vi.mock("@/server/staff/admin-audit", () => ({ logAdminAction }));

const SECRET = `whsec_${Buffer.from("route-test-secret-key").toString("base64")}`;

async function post(body: unknown, opts: { secret?: string; ts?: number; id?: string; signature?: string } = {}) {
  const { POST } = await import("@/app/api/dodo/webhook/route");
  const raw = typeof body === "string" ? body : JSON.stringify(body);
  const ts = opts.ts ?? Math.floor(Date.now() / 1000);
  const id = opts.id ?? "msg_1";
  const signature = opts.signature ?? signDodoWebhook(raw, id, ts, opts.secret ?? SECRET);
  return POST(new Request("http://x/api/dodo/webhook", { method: "POST", body: raw, headers: { "webhook-id": id, "webhook-timestamp": String(ts), "webhook-signature": signature } }));
}

beforeEach(() => {
  vi.stubEnv("DODO_PAYMENTS_WEBHOOK_SECRET", SECRET);
  for (const f of [ingestDodoPayment, recordDodoRefund, recordDodoDispute, syncDodoSubscription, logAdminAction]) f.mockReset();
  seenIds.clear();
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/dodo/webhook", () => {
  it("rejects a forged signature without touching anything", async () => {
    const res = await post({ type: "payment.succeeded", data: { payment_id: "pay_1" } }, { secret: `whsec_${Buffer.from("attacker").toString("base64")}` });
    expect(res.status).toBe(400);
    expect(ingestDodoPayment).not.toHaveBeenCalled();
  });

  it("rejects a replayed (stale) webhook", async () => {
    const res = await post({ type: "payment.succeeded", data: { payment_id: "pay_1" } }, { ts: Math.floor(Date.now() / 1000) - 3600 });
    expect(res.status).toBe(400);
    expect(ingestDodoPayment).not.toHaveBeenCalled();
  });

  it("rejects everything when no secret is configured (fail closed)", async () => {
    vi.stubEnv("DODO_PAYMENTS_WEBHOOK_SECRET", "");
    expect((await post({ type: "payment.succeeded", data: { payment_id: "pay_1" } })).status).toBe(400);
  });

  it("applies a payment by id only (the body's amounts are never used)", async () => {
    ingestDodoPayment.mockResolvedValue({ ok: true, result: "applied", kind: "plan" });
    const res = await post({ type: "payment.succeeded", data: { payment_id: "pay_1", total_amount: 1, status: "succeeded" } });
    expect(res.status).toBe(200);
    expect(ingestDodoPayment).toHaveBeenCalledWith(expect.anything(), "pay_1");
  });

  it("asks Dodo to retry (500) only on a transient failure", async () => {
    ingestDodoPayment.mockResolvedValue({ ok: false, reason: "error" });
    expect((await post({ type: "payment.succeeded", data: { payment_id: "pay_1" } })).status).toBe(500);
    ingestDodoPayment.mockResolvedValue({ ok: false, reason: "not_ours" });
    expect((await post({ type: "payment.succeeded", data: { payment_id: "pay_1" } })).status).toBe(200);
  });

  it("acknowledges a redelivered webhook id without handling it again, but retries a failed one in full", async () => {
    ingestDodoPayment.mockResolvedValue({ ok: false, reason: "error" });
    expect((await post({ type: "payment.succeeded", data: { payment_id: "pay_1" } }, { id: "msg_dup" })).status).toBe(500);
    ingestDodoPayment.mockResolvedValue({ ok: true, result: "applied", kind: "plan" });
    expect((await post({ type: "payment.succeeded", data: { payment_id: "pay_1" } }, { id: "msg_dup" })).status).toBe(200);
    expect(ingestDodoPayment).toHaveBeenCalledTimes(2);
    expect((await post({ type: "payment.succeeded", data: { payment_id: "pay_1" } }, { id: "msg_dup" })).status).toBe(200);
    expect(ingestDodoPayment).toHaveBeenCalledTimes(2);
  });

  it("asks Dodo to retry a refund or dispute that can't be processed yet", async () => {
    recordDodoRefund.mockRejectedValue(new Error("payment not applied yet"));
    expect((await post({ type: "refund.succeeded", data: { refund_id: "rfd_1", payment_id: "pay_1" } }, { id: "msg_r" })).status).toBe(500);
    recordDodoDispute.mockRejectedValue(new Error("db down"));
    expect((await post({ type: "dispute.lost", data: { payment_id: "pay_1" } }, { id: "msg_d" })).status).toBe(500);
    expect(seenIds.size).toBe(0);
  });

  it("routes refunds, disputes and subscription events", async () => {
    syncDodoSubscription.mockResolvedValue({ accountId: "a1", status: "on_hold" });
    await post({ type: "refund.succeeded", data: { refund_id: "rfd_1", payment_id: "pay_1" } }, { id: "msg_a" });
    expect(recordDodoRefund).toHaveBeenCalledWith(expect.anything(), { refundId: "rfd_1", paymentId: "pay_1" });
    await post({ type: "dispute.opened", data: { payment_id: "pay_1" } }, { id: "msg_b" });
    expect(recordDodoDispute).toHaveBeenCalledWith(expect.anything(), "pay_1", "opened");
    await post({ type: "subscription.on_hold", data: { subscription_id: "sub_1" } }, { id: "msg_c" });
    expect(syncDodoSubscription).toHaveBeenCalledWith(expect.anything(), "sub_1");
    expect(logAdminAction).toHaveBeenCalledWith("system", null, "dodo_subscription_on_hold", expect.objectContaining({ subscription: "sub_1" }));
  });

  it("acknowledges unknown events and junk bodies without acting", async () => {
    expect((await post({ type: "license_key.created", data: {} })).status).toBe(200);
    expect((await post("not json")).status).toBe(200);
    expect(ingestDodoPayment).not.toHaveBeenCalled();
  });
});

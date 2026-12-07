import { describe, expect, it } from "vitest";
import { signDodoWebhook, TOLERANCE_SECONDS, verifyDodoWebhook } from "@/server/billing/dodo/verify";

const secret = `whsec_${Buffer.from("super-secret-signing-key-0123456789").toString("base64")}`;
const body = JSON.stringify({ type: "payment.succeeded", data: { payment_id: "pay_123" } });
const now = 1_760_000_000;

const headers = (over: Partial<{ id: string | null; timestamp: string | null; signature: string | null }> = {}) => ({
  id: "msg_1",
  timestamp: String(now),
  signature: signDodoWebhook(body, "msg_1", now, secret),
  ...over,
});

describe("verifyDodoWebhook (Standard Webhooks)", () => {
  it("accepts a correctly signed, fresh webhook", () => {
    expect(verifyDodoWebhook(body, headers(), secret, now)).toBe(true);
  });
  it("accepts when one of several rotated signatures matches", () => {
    expect(verifyDodoWebhook(body, headers({ signature: `v1,bm90LXRoZS1yaWdodC1vbmU= ${signDodoWebhook(body, "msg_1", now, secret)}` }), secret, now)).toBe(true);
  });
  it("rejects a tampered body", () => {
    expect(verifyDodoWebhook(body.replace("pay_123", "pay_999"), headers(), secret, now)).toBe(false);
  });
  it("rejects a different message id (the id is signed)", () => {
    expect(verifyDodoWebhook(body, headers({ id: "msg_2" }), secret, now)).toBe(false);
  });
  it("rejects a stale or future timestamp (replay protection)", () => {
    expect(verifyDodoWebhook(body, headers(), secret, now + TOLERANCE_SECONDS + 1)).toBe(false);
    expect(verifyDodoWebhook(body, headers(), secret, now - TOLERANCE_SECONDS - 1)).toBe(false);
  });
  it("fails closed without a secret or headers", () => {
    expect(verifyDodoWebhook(body, headers(), undefined, now)).toBe(false);
    expect(verifyDodoWebhook(body, headers({ signature: null }), secret, now)).toBe(false);
    expect(verifyDodoWebhook(body, headers({ id: null }), secret, now)).toBe(false);
  });
  it("rejects a signature made with another secret", () => {
    const other = `whsec_${Buffer.from("another-key").toString("base64")}`;
    expect(verifyDodoWebhook(body, headers({ signature: signDodoWebhook(body, "msg_1", now, other) }), secret, now)).toBe(false);
  });
});

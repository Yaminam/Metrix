import { afterEach, describe, expect, it, vi } from "vitest";
import { createDodoCheckout, dodoApiBase, revertDodoPlan } from "@/server/billing/dodo/client";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("dodoApiBase", () => {
  it("only accepts the two named environments (fail closed)", () => {
    vi.stubEnv("DODO_PAYMENTS_ENVIRONMENT", "live_mode");
    expect(dodoApiBase()).toBe("https://live.dodopayments.com");
    vi.stubEnv("DODO_PAYMENTS_ENVIRONMENT", "");
    expect(() => dodoApiBase()).toThrow();
    vi.stubEnv("DODO_PAYMENTS_ENVIRONMENT", "LIVE_MODE");
    expect(() => dodoApiBase()).toThrow();
  });

  it("refuses test mode in production unless explicitly allowed", () => {
    vi.stubEnv("DODO_PAYMENTS_ENVIRONMENT", "test_mode");
    vi.stubEnv("NODE_ENV", "development");
    expect(dodoApiBase()).toBe("https://test.dodopayments.com");
    vi.stubEnv("NODE_ENV", "production");
    expect(() => dodoApiBase()).toThrow();
    vi.stubEnv("DODO_ALLOW_TEST_MODE", "1");
    expect(dodoApiBase()).toBe("https://test.dodopayments.com");
  });
});

describe("createDodoCheckout", () => {
  it("turns discount codes and currency switching off", async () => {
    vi.stubEnv("DODO_PAYMENTS_ENVIRONMENT", "live_mode");
    vi.stubEnv("DODO_PAYMENTS_API_KEY", "k");
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ session_id: "s", checkout_url: "https://x" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await createDodoCheckout({ productId: "prod_1", customerId: "cus_1", returnUrl: "https://r", metadata: {} });
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, { body: string }])[1].body);
    expect(body.feature_flags).toEqual({ allow_discount_code: false, allow_currency_selection: false });
  });
});

describe("revertDodoPlan", () => {
  it("switches the plan at once without billing or crediting anything", async () => {
    vi.stubEnv("DODO_PAYMENTS_ENVIRONMENT", "live_mode");
    vi.stubEnv("DODO_PAYMENTS_API_KEY", "k");
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({}), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await revertDodoPlan("sub_1", "prod_sm");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, { method: string; body: string }];
    expect(url).toBe("https://live.dodopayments.com/subscriptions/sub_1/change-plan");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ product_id: "prod_sm", quantity: 1, proration_billing_mode: "do_not_bill", effective_at: "immediately" });
  });
});

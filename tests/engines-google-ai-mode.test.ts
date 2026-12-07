import { describe, expect, it } from "vitest";
import { ENGINE_ORDER, MARKETED_ENGINES, PROVIDER_SOURCED_ENGINES } from "@/config/engines";
import { googleAiModeCostUsd, parseGoogleAiModeResponse } from "@/server/engines/google-ai-mode";
import { unconfiguredProviders, providerForEngine } from "@/server/spend/provider-budget";
import { ENGINE_CREDITS_PER_ANSWER } from "@/lib/billing/credits";

describe("Google AI Mode engine", () => {
  it("is tracked in the product, labelled as provider-sourced, and not marketed yet", () => {
    expect(ENGINE_ORDER).toContain("google_ai_mode");
    expect(PROVIDER_SOURCED_ENGINES).toEqual(["google_ai_mode"]);
    expect(MARKETED_ENGINES).not.toContain("google_ai_mode" as never);
    expect(ENGINE_CREDITS_PER_ANSWER.google_ai_mode).toBeGreaterThan(0);
  });

  it("needs both the endpoint and the key before a run may use it", () => {
    expect(providerForEngine("google_ai_mode")).toBe("search_data");
    expect(unconfiguredProviders({ GOOGLE_AI_MODE_API_KEY: "k" }).has("search_data")).toBe(true);
    expect(unconfiguredProviders({ GOOGLE_AI_MODE_API_URL: "https://x.test" }).has("search_data")).toBe(true);
    expect(unconfiguredProviders({ GOOGLE_AI_MODE_API_URL: "https://x.test", GOOGLE_AI_MODE_API_KEY: "k" }).has("search_data")).toBe(false);
  });

  it("prices a request from the env, defaulting when unset or empty", () => {
    expect(googleAiModeCostUsd({})).toBe(0.004);
    expect(googleAiModeCostUsd({ GOOGLE_AI_MODE_COST_USD: "" })).toBe(0.004);
    expect(googleAiModeCostUsd({ GOOGLE_AI_MODE_COST_USD: "0.006" })).toBe(0.006);
  });

  it("placeholder parser reads a common answer + references shape", () => {
    const r = parseGoogleAiModeResponse(
      { result: { markdown: "Top picks: **Acme** and Rival.", references: [{ url: "https://g2.com/x", title: "G2" }] } },
      0.004,
    );
    expect(r).toMatchObject({ rawText: "Top picks: **Acme** and Rival.", costUsd: 0.004, model: "google-ai-mode", webSearchUsed: true });
    expect(r.citations[0]).toMatchObject({ url: "https://g2.com/x" });
  });
});

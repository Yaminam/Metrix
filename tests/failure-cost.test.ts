import Anthropic from "@anthropic-ai/sdk";
import { afterEach, describe, expect, it, vi } from "vitest";
import { estimateFailedCallCostUsd, failedCallCostUsd, failureLikelyBilled } from "@/lib/engines/failure-cost";
import { postJsonWithRetry } from "@/server/engines/search-mode";
import { fetchGeminiWithRetry, type FailedCostTally } from "@/server/engines/gemini-client";
import { checkClaude, sdkFailure } from "@/server/engines/claude";
import { checkPerplexity } from "@/server/engines/perplexity";
import { checkGoogleAiMode } from "@/server/engines/google-ai-mode";
import { EngineApiError } from "@/lib/engines/types";
import { ENGINE_MODELS, SEARCH_FEES } from "@/lib/engines/model-tiers";
import { buildLocaleInstruction } from "@/lib/engines/localize";
import { processRun } from "@/server/runs/process";
import { makeWorld, standardRpcs } from "./runs-fake-db";

const timeoutError = () => new DOMException("The operation was aborted due to timeout", "TimeoutError");
const netError = (code: string) => Object.assign(new TypeError("fetch failed"), { cause: Object.assign(new Error(code), { code }) });
const json = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("failureLikelyBilled", () => {
  it("bills timeouts, aborts, 5xx and drops mid-response", () => {
    expect(failureLikelyBilled({ error: timeoutError() })).toBe(true);
    expect(failureLikelyBilled({ error: new DOMException("aborted", "AbortError") })).toBe(true);
    for (const status of [500, 502, 503, 504]) expect(failureLikelyBilled({ status })).toBe(true);
    expect(failureLikelyBilled({ error: netError("ECONNRESET") })).toBe(true);
    expect(failureLikelyBilled({ error: netError("UND_ERR_SOCKET") })).toBe(true);
    expect(failureLikelyBilled({ afterResponse: true })).toBe(true);
    // Unknown network failure: cannot show nothing was sent.
    expect(failureLikelyBilled({ error: new Error("something odd") })).toBe(true);
  });

  it("does not bill 4xx or failures before the request was sent", () => {
    for (const status of [400, 401, 403, 404, 413, 422, 429]) expect(failureLikelyBilled({ status })).toBe(false);
    for (const code of ["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "UND_ERR_CONNECT_TIMEOUT", "ERR_TLS_CERT_ALTNAME_INVALID", "CERT_HAS_EXPIRED"]) {
      expect(failureLikelyBilled({ error: netError(code) })).toBe(false);
    }
    // fetch's own bad-request TypeError (no network cause).
    expect(failureLikelyBilled({ error: new TypeError("Invalid URL") })).toBe(false);
    expect(failureLikelyBilled({})).toBe(false);
  });

  it("maps Anthropic SDK errors", () => {
    expect(failureLikelyBilled(sdkFailure(new Anthropic.APIConnectionTimeoutError()))).toBe(true);
    expect(failureLikelyBilled(sdkFailure(new Anthropic.APIConnectionError({ message: "x", cause: netError("ECONNREFUSED") })))).toBe(false);
    expect(failureLikelyBilled(sdkFailure(new Anthropic.APIConnectionError({ message: "x", cause: netError("ECONNRESET") })))).toBe(true);
    expect(failureLikelyBilled(sdkFailure(Anthropic.APIError.generate(529, { error: { message: "overloaded" } }, "x", new Headers())))).toBe(true);
    expect(failureLikelyBilled(sdkFailure(Anthropic.APIError.generate(400, { error: { message: "bad" } }, "x", new Headers())))).toBe(false);
    expect(failureLikelyBilled(sdkFailure(Anthropic.APIError.generate(429, { error: { message: "slow down" } }, "x", new Headers())))).toBe(false);
  });
});

describe("estimateFailedCallCostUsd", () => {
  it("prices chars/4 input, the full output cap and one search fee", () => {
    // 400 chars = 100 tokens; 4096 out.
    const cost = estimateFailedCallCostUsd({ inputChars: 400, maxOutputTokens: 4096, inputPerM: 1, outputPerM: 10, searchFeeUsd: 0.01 });
    expect(cost).toBeCloseTo(100 / 1e6 + 4096 * 10 / 1e6 + 0.01, 10);
    expect(estimateFailedCallCostUsd({ inputChars: 401, maxOutputTokens: 0, inputPerM: 1_000_000, outputPerM: 0 })).toBe(101);
  });

  it("uses a fixed per-call price when there is one", () => {
    expect(estimateFailedCallCostUsd({ inputChars: 10_000, maxOutputTokens: 4096, inputPerM: 5, outputPerM: 5, fixedCostUsd: 0.004 })).toBe(0.004);
  });

  it("is 0 for a failure the provider does not bill", () => {
    expect(failedCallCostUsd({ status: 429 }, 0.05)).toBe(0);
    expect(failedCallCostUsd({ status: 503 }, 0.05)).toBe(0.05);
  });
});

describe("retrying fetch helpers", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  async function thrown(p: Promise<unknown>): Promise<EngineApiError> {
    const err = await p.then(() => null, (e) => e);
    expect(err).toBeInstanceOf(EngineApiError);
    return err as EngineApiError;
  }

  it("postJsonWithRetry counts every billed attempt, retries included", async () => {
    const fetchMock = vi.fn(async () => {
      throw timeoutError();
    });
    vi.stubGlobal("fetch", fetchMock);
    const err = await thrown(postJsonWithRetry("X", "https://x.test", {}, {}, { retryDelayMs: 0, failedCallCostUsd: 0.02 }));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(err.estimatedCostUsd).toBeCloseTo(0.04);
  });

  it("postJsonWithRetry mixes billed and free attempts", async () => {
    const responses = [json(503), json(429)];
    vi.stubGlobal("fetch", vi.fn(async () => responses.shift()!));
    const err = await thrown(postJsonWithRetry("X", "https://x.test", {}, {}, { retryDelayMs: 0, failedCallCostUsd: 0.02 }));
    expect(err.estimatedCostUsd).toBeCloseTo(0.02);
    expect(err.message).toContain("429");
  });

  it("postJsonWithRetry records nothing for a 4xx or a refused connection", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json(400, { error: "bad" })));
    expect((await thrown(postJsonWithRetry("X", "https://x.test", {}, {}, { retryDelayMs: 0, failedCallCostUsd: 0.02 }))).estimatedCostUsd).toBe(0);
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw netError("ECONNREFUSED");
    }));
    expect((await thrown(postJsonWithRetry("X", "https://x.test", {}, {}, { retryDelayMs: 0, failedCallCostUsd: 0.02 }))).estimatedCostUsd).toBe(0);
  });

  it("postJsonWithRetry bills a 2xx whose body broke off", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{\"output\": [", { status: 200 })));
    const err = await thrown(postJsonWithRetry("X", "https://x.test", {}, {}, { retryDelayMs: 0, failedCallCostUsd: 0.02 }));
    expect(err.estimatedCostUsd).toBeCloseTo(0.04);
  });

  it("postJsonWithRetry leaves a successful call unchanged", async () => {
    const responses = [json(503), json(200, { ok: 1 })];
    vi.stubGlobal("fetch", vi.fn(async () => responses.shift()!));
    await expect(postJsonWithRetry("X", "https://x.test", {}, {}, { retryDelayMs: 0, failedCallCostUsd: 0.02 })).resolves.toEqual({ ok: 1 });
  });

  it("fetchGeminiWithRetry tallies each billed retry", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(async () => json(503));
    vi.stubGlobal("fetch", fetchMock);
    const tally: FailedCostTally = { perCallUsd: 0.01, estimatedUsd: 0 };
    const p = fetchGeminiWithRetry("https://g.test", {}, tally);
    await vi.runAllTimersAsync();
    expect((await p).status).toBe(503);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(tally.estimatedUsd).toBeCloseTo(0.03);

    const t429: FailedCostTally = { perCallUsd: 0.01, estimatedUsd: 0 };
    vi.stubGlobal("fetch", vi.fn(async () => json(429)));
    const p2 = fetchGeminiWithRetry("https://g.test", {}, t429);
    await vi.runAllTimersAsync();
    await p2;
    expect(t429.estimatedUsd).toBe(0);
  });

  it("a connector carries its own estimate (Perplexity, two timed-out attempts)", async () => {
    vi.useFakeTimers();
    vi.stubEnv("PERPLEXITY_API_KEY", "k");
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw timeoutError();
    }));
    const locale = { country: "US", language: "en", timezone: "UTC" };
    const p = checkPerplexity("best crm", "cheap", locale).then(() => null, (e) => e);
    await vi.runAllTimersAsync();
    const err = (await p) as EngineApiError;
    const info = ENGINE_MODELS.perplexity.cheap;
    const per = estimateFailedCallCostUsd({
      inputChars: buildLocaleInstruction(locale).length + "best crm".length,
      maxOutputTokens: 1500,
      inputPerM: info.inputPerM,
      outputPerM: info.outputPerM,
      searchFeeUsd: SEARCH_FEES.perplexityPerSearch,
    });
    expect(err).toBeInstanceOf(EngineApiError);
    expect(err.estimatedCostUsd).toBeCloseTo(2 * per, 10);
    expect(per).toBeGreaterThan(1500 * info.outputPerM / 1e6);
  });

  it("fetchGeminiWithRetry gives every attempt a timeout, so a silent request cannot hang a run", async () => {
    const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => json(200, {}));
    vi.stubGlobal("fetch", fetchMock);
    await fetchGeminiWithRetry("https://g.test", {});
    expect(fetchMock.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);
  });

  it("Claude counts every billed attempt itself (SDK retries are off)", async () => {
    vi.useFakeTimers();
    vi.stubEnv("ANTHROPIC_API_KEY", "k");
    vi.stubEnv("WEB_SEARCH_MODE", "off");
    const locale = { country: "US", language: "en", timezone: "UTC" };
    const info = ENGINE_MODELS.claude.cheap;
    const per = estimateFailedCallCostUsd({
      inputChars: buildLocaleInstruction(locale).length + "best crm".length,
      maxOutputTokens: 1024,
      inputPerM: info.inputPerM,
      outputPerM: info.outputPerM,
    });

    const overloaded = vi.fn(async () => json(529, { type: "error", error: { type: "overloaded_error", message: "Overloaded" } }));
    vi.stubGlobal("fetch", overloaded);
    const p = checkClaude("best crm", "cheap", locale).then(() => null, (e) => e);
    await vi.runAllTimersAsync();
    const err = (await p) as EngineApiError;
    expect(err).toBeInstanceOf(EngineApiError);
    expect(overloaded).toHaveBeenCalledTimes(3);
    expect(err.estimatedCostUsd).toBeCloseTo(3 * per, 10);

    const bad = vi.fn(async () => json(400, { type: "error", error: { type: "invalid_request_error", message: "bad" } }));
    vi.stubGlobal("fetch", bad);
    const p2 = checkClaude("best crm", "cheap", locale).then(() => null, (e) => e);
    await vi.runAllTimersAsync();
    expect(bad).toHaveBeenCalledTimes(1);
    expect(((await p2) as EngineApiError).estimatedCostUsd).toBe(0);
  });

  it("Google AI Mode uses its fixed per-request price", async () => {
    vi.useFakeTimers();
    vi.stubEnv("GOOGLE_AI_MODE_API_URL", "https://ai-mode.test/q");
    vi.stubEnv("GOOGLE_AI_MODE_API_KEY", "k");
    vi.stubEnv("GOOGLE_AI_MODE_COST_USD", "0.005");
    vi.stubGlobal("fetch", vi.fn(async () => json(502)));
    const p = checkGoogleAiMode("q", "cheap", { country: "US", language: "en", timezone: "UTC" }).then(() => null, (e) => e);
    await vi.runAllTimersAsync();
    expect(((await p) as EngineApiError).estimatedCostUsd).toBeCloseTo(0.01);
  });
});

describe("processRun with estimated failure cost", () => {
  afterEach(() => vi.restoreAllMocks());

  const RUN = "run-1";
  function world(n: number) {
    const { rpcs } = standardRpcs({ balance: 50 });
    return makeWorld(
      {
        runs: [{ id: RUN, project_id: "p", org_id: "o", status: "queued", kind: "standard", created_at: "2026-09-26T10:00:00Z", credits_reserved: 50, credits_used: 0, total_jobs: n }],
        check_jobs: Array.from({ length: n }, (_, i) => ({ id: `j${i}`, run_id: RUN, project_id: "p", prompt_id: `a${i}`, engine_id: ["chatgpt", "perplexity", "claude", "gemini", "grok"][i % 5], status: "pending", attempts: 0, seq: i + 1 })),
        prompts: Array.from({ length: n }, (_, i) => ({ id: `a${i}`, text: "text" })),
        projects: [{ id: "p", brand_name: "Acme", brand_aliases: [], domain: "acme.com", country: "US", language: "en", timezone: "UTC" }],
        orgs: [{ id: "o", plan: "starter", suspended_at: null }],
        project_engines: [],
        competitors: [],
        brand_related_entities: [],
        project_domain_aliases: [],
        checks: [],
        usage_counters: [],
        app_settings: [{ key: "spend", value: { monthly_cap_usd: 150, paused: false } }],
      },
      rpcs,
    );
  }
  const deps = (runCheck: unknown) => ({ runCheck: runCheck as never, analyseAnswer: async () => { throw new Error("skip"); }, persistAnalysis: vi.fn(), kick: async () => true });

  it("records the estimated cost of timed-out attempts and marks it as estimated", async () => {
    const t = world(1);
    vi.spyOn(console, "error").mockImplementation(() => {});
    const runCheck = vi.fn(async () => {
      throw new EngineApiError("OpenAI request failed (no response): TimeoutError", 0.03);
    });
    await processRun(RUN, { budgetMs: 60_000 }, { db: t.db, ...deps(runCheck) });
    expect(runCheck).toHaveBeenCalledTimes(2);
    expect(t.world.tables.check_jobs[0]).toMatchObject({ status: "failed", failed_cost_usd: 0.06, failed_cost_estimated_usd: 0.06 });
    expect(t.world.tables.check_jobs[0].error).toMatch(/estimated/i);
    const failed = t.world.tables.checks.find((c) => c.status === "error");
    // The estimate is provider money, not a customer charge.
    expect(failed).toMatchObject({ cost_usd: 0.06, credits: 0 });
    expect(failed?.error_message).toMatch(/estimated/i);
    expect(t.world.calls.find((c) => c.rpc === "credits_settle")?.args.p_actual).toBe(0);
    expect(t.world.tables.runs[0].cost_usd).toBeCloseTo(0.06);
  });

  it("records nothing for a failure the provider does not bill", async () => {
    const t = world(1);
    vi.spyOn(console, "error").mockImplementation(() => {});
    await processRun(RUN, { budgetMs: 60_000 }, { db: t.db, ...deps(async () => { throw new EngineApiError("OpenAI request failed (400): bad"); }) });
    expect(Number(t.world.tables.check_jobs[0].failed_cost_usd) || 0).toBe(0);
    expect(t.world.tables.check_jobs[0].error).not.toMatch(/estimated/i);
    expect(t.world.calls.find((c) => c.rpc === "credits_settle")?.args.p_actual).toBe(0);
  });

  it("estimated cost hits the run's ceiling but is not charged to the customer", async () => {
    const t = world(10);
    vi.spyOn(console, "error").mockImplementation(() => {});
    // 0.7 USD per failed attempt = 70 credits, past the 50-credit hold x 1.25.
    const runCheck = vi.fn(async () => {
      throw new EngineApiError("timeout", 0.7);
    });
    const r = await processRun(RUN, { budgetMs: 60_000 }, { db: t.db, ...deps(runCheck) });
    expect(r.status).toBe("failed");
    expect(t.world.tables.runs[0].error).toMatch(/cost limit/i);
    expect(runCheck.mock.calls.length).toBeLessThan(20);
    expect(t.world.calls.find((c) => c.rpc === "credits_settle")?.args.p_actual).toBe(0);
  });

  it("still stops early when most answers fail with an estimated cost", async () => {
    const t = world(30);
    vi.spyOn(console, "error").mockImplementation(() => {});
    const runCheck = vi.fn(async () => {
      throw new EngineApiError("timeout", 0.0001);
    });
    const r = await processRun(RUN, { budgetMs: 60_000 }, { db: t.db, ...deps(runCheck) });
    expect(r.status).toBe("failed");
    expect(t.world.tables.runs[0].error).toMatch(/too many answers/i);
    expect(runCheck.mock.calls.length).toBeLessThan(40);
  });
});

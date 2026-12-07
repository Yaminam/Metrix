import { describe, expect, it } from "vitest";
import type { ErrorEvent } from "@sentry/nextjs";
import { scrub, scrubDeep, scrubEvent } from "@/lib/sentry-options";

// Built from pieces so this file never contains a complete key-shaped string.
const fake = {
  openai: "sk-" + "proj-abcdefghijklmnop1234",
  anthropic: "sk-ant-" + "api03-abcdefghijklmnop",
  xai: "xai-" + "abcdefghijklmnopqrstuvwx",
  pplx: "pplx-" + "abcdefghijklmnopqrstuvwx",
  sbp: "sbp_" + "abcdefghijklmnopqrstuvwx",
  resend: "re_" + "abcdefghijklmnopqrstuv",
  google: "AIza" + "SyAbcdefghijklmnopqrstuvwxyz",
  aq: "AQ." + "Ab8RN6abcdefghijklmnop",
  jwt: "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdefghijklmnop",
};

describe("sentry scrub", () => {
  it("redacts provider keys, tokens, JWTs and emails in strings", () => {
    for (const value of Object.values(fake)) expect(scrub(`request failed with key ${value} at host`)).not.toContain(value);
    expect(scrub("Authorization: Bearer abcdefghijklmnop1234")).toBe("Authorization: [secret]");
    expect(scrub("contact person@example.com now")).toBe("contact [email] now");
    expect(scrub("plain message")).toBe("plain message");
  });

  it("filters sensitive keys and nested strings deeply", () => {
    const out = scrubDeep({ api_key: "abc", nested: { note: `key ${fake.xai}`, list: [`${fake.sbp}`] }, ok: 1 });
    expect(out).toEqual({ api_key: "[filtered]", nested: { note: "key [secret]", list: ["[secret]"] }, ok: 1 });
  });

  it("scrubs breadcrumbs, extra, contexts, frame vars and the request", () => {
    const event = {
      message: `oops ${fake.openai}`,
      user: { id: "u1", email: "a@b.io" },
      request: { url: `https://x.io/?k=${fake.google}`, headers: { authorization: "x", accept: "y" }, cookies: { a: "1" }, data: "body" },
      breadcrumbs: [{ message: `fetch https://api.x.ai with ${fake.xai}`, data: { url: `https://x/${fake.pplx}` } }],
      extra: { token: "t", detail: fake.resend },
      contexts: { c: { note: fake.aq } },
      exception: { values: [{ value: `boom ${fake.jwt}`, stacktrace: { frames: [{ vars: { secret: "s", msg: fake.anthropic } }] } }] },
    } as unknown as ErrorEvent;
    const json = JSON.stringify(scrubEvent(event));
    for (const value of Object.values(fake)) expect(json).not.toContain(value);
    expect(json).not.toContain("a@b.io");
    expect(json).not.toContain('"body"');
    expect(json).toContain("[secret]");
  });
});

import { scrubTransaction } from "@/lib/sentry-options";

describe("sentry scrub: path tokens (invite and share-report links are credentials)", () => {
  const tok = "AbCdEfGhIjKlMnOpQrStUvWxYz123456"; // 32 url-safe chars, the length of a real token

  it("redacts /reports/<token> and /invite/<token> wherever a URL appears", () => {
    expect(scrub(`GET https://visibilityos.ai/reports/${tok}`)).toBe("GET https://visibilityos.ai/reports/[token]");
    expect(scrub(`/invite/${tok}?x=1`)).toBe("/invite/[token]?x=1");
    expect(scrub(`Referer: https://visibilityos.ai/reports/${tok}/print`)).toBe("Referer: https://visibilityos.ai/reports/[token]/print");
  });

  it("leaves ordinary paths and short segments alone", () => {
    expect(scrub("/reports")).toBe("/reports");
    expect(scrub("/reports/print")).toBe("/reports/print");
    expect(scrub("/invite/short")).toBe("/invite/short");
    expect(scrub("/blog/what-is-ai-search-visibility")).toBe("/blog/what-is-ai-search-visibility");
  });

  it("errors: scrubs the URL, the Referer header and breadcrumb URLs", () => {
    const event = {
      request: { url: `https://x.io/invite/${tok}`, headers: { referer: `https://x.io/reports/${tok}`, accept: "y" } },
      breadcrumbs: [{ category: "navigation", data: { from: `/reports/${tok}`, to: "/dashboard", url: `https://x.io/invite/${tok}` } }],
    } as unknown as ErrorEvent;
    const json = JSON.stringify(scrubEvent(event));
    expect(json).not.toContain(tok);
    expect(json).toContain("[token]");
  });

  it("transactions: scrubs the transaction name, URL, headers, span descriptions and span data", () => {
    const event = {
      type: "transaction",
      transaction: `GET /reports/${tok}`,
      user: { id: "u1", email: "a@b.io" },
      request: { url: `https://x.io/reports/${tok}`, headers: { referer: `https://x.io/invite/${tok}`, cookie: "s=1" }, query_string: "a=b", cookies: { s: "1" } },
      spans: [
        { description: `GET https://x.io/invite/${tok}`, data: { "http.url": `https://x.io/invite/${tok}`, token: "abc", note: `key ${fake.xai}` } },
        { description: "select 1" },
      ],
      breadcrumbs: [{ data: { to: `/reports/${tok}` } }],
      extra: { path: `/reports/${tok}` },
    } as unknown as Parameters<typeof scrubTransaction>[0];
    const out = scrubTransaction(event)!;
    const json = JSON.stringify(out);
    expect(json).not.toContain(tok);
    expect(json).not.toContain("a@b.io");
    expect(json).not.toContain(fake.xai);
    expect(out.request?.headers).not.toHaveProperty("cookie");
    expect(out.request?.cookies).toBeUndefined();
    expect(out.request?.query_string).toBe("[filtered]");
    expect(out.spans?.[0].data).toMatchObject({ token: "[filtered]" });
    expect(out.spans?.[1].description).toBe("select 1");
  });

  it("the Sentry options wire scrubTransaction in", async () => {
    const { sentryOptions } = await import("@/lib/sentry-options");
    expect(sentryOptions.beforeSendTransaction).toBe(scrubTransaction);
    expect(sentryOptions.beforeSend).toBe(scrubEvent);
  });
});

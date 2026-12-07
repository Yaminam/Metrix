import { describe, expect, it, vi } from "vitest";
import { makeWorld } from "./runs-fake-db";

vi.mock("@/server/email/send", () => ({ emailConfigured: () => false, sendBranded: vi.fn() }));
const slackPosts: { url: string; body: { text: string; blocks: unknown[] } }[] = [];
const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
  slackPosts.push({ url, body: JSON.parse(String(init?.body)) });
  return new Response("ok", { status: 200 });
});
vi.stubGlobal("fetch", fetchMock);

import { buildSlackMessage, isSlackWebhook, notifySlack, postToSlack, slackEscape } from "@/server/integrations/slack";

const HOOK = "https://hooks.slack.com/services/T000/B000/XXXX";

describe("Slack delivery", () => {
  it("accepts only Slack incoming webhook URLs", () => {
    expect(isSlackWebhook(HOOK)).toBe(true);
    expect(isSlackWebhook("https://hooks.slack.com.evil.io/services/x")).toBe(false);
    expect(isSlackWebhook("http://hooks.slack.com/services/x")).toBe(false);
    expect(isSlackWebhook("https://169.254.169.254/latest")).toBe(false);
  });

  it("escapes Slack control characters and builds a fallback text", () => {
    expect(slackEscape("<@here> & co")).toBe("&lt;@here&gt; &amp; co");
    const m = buildSlackMessage({ title: "Acme: changed", lines: ["No longer mentioned for <b>x</b>"], link: { label: "Open", url: "https://visibilityos.ai/x" } });
    expect(m.text).toContain("Acme: changed");
    expect(JSON.stringify(m.blocks)).toContain("&lt;b&gt;");
  });

  it("reports a removed webhook in plain words", async () => {
    const f = vi.fn(async () => new Response("no_service", { status: 404 }));
    expect(await postToSlack(HOOK, buildSlackMessage({ title: "t", lines: [] }), f as never)).toMatchObject({ ok: false, error: expect.stringContaining("no longer works") });
    expect(await postToSlack("https://example.com/hook", buildSlackMessage({ title: "t", lines: [] }), f as never)).toMatchObject({ ok: false });
  });

  it("respects the per-kind switches and records the result", async () => {
    const { world: w, db } = makeWorld({ slack_destinations: [{ project_id: "p", webhook_url: HOOK, send_alerts: true, send_digest: false }] });
    expect(await notifySlack(db, "p", "digest", buildSlackMessage({ title: "t", lines: [] }))).toBeNull();
    expect(await notifySlack(db, "p", "alert", buildSlackMessage({ title: "t", lines: [] }))).toBe(true);
    expect(w.tables.slack_destinations[0].last_sent_at).toBeTruthy();
    expect(await notifySlack(db, "none", "alert", buildSlackMessage({ title: "t", lines: [] }))).toBeNull();
  });
});

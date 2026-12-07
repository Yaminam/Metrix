import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeWorld } from "./runs-fake-db";

const sent: { to: string[]; subject: string; cta?: { href: string } }[] = [];
vi.mock("@/server/email/send", () => ({
  emailConfigured: () => true,
  sendBranded: vi.fn(async (opts: { to: string[]; subject: string; cta?: { href: string } }) => {
    sent.push(opts);
    return { ok: true };
  }),
}));

import { cleanBranding } from "@/lib/reports/branding";
import { cleanRecipients } from "@/lib/reports/recipients";
import { previousMonth, sendMonthlySnapshotEmails } from "@/server/reports/snapshot-email";

describe("cleanBranding", () => {
  it("accepts a name, https logo and hex colour", () => {
    expect(cleanBranding({ displayName: "  Northwind  Digital ", logoUrl: "https://nw.example/logo.png", accentColor: "#1F6FEB", hidePlatformBranding: true })).toEqual({
      ok: true,
      value: { displayName: "Northwind Digital", logoUrl: "https://nw.example/logo.png", accentColor: "#1f6feb", hidePlatformBranding: true },
    });
  });
  it("rejects unsafe or invalid values", () => {
    expect(cleanBranding({ logoUrl: "http://nw.example/logo.png" })).toMatchObject({ ok: false });
    expect(cleanBranding({ logoUrl: "javascript:alert(1)" })).toMatchObject({ ok: false });
    expect(cleanBranding({ accentColor: "red; } body { display:none" })).toMatchObject({ ok: false });
    expect(cleanBranding({ hidePlatformBranding: true })).toMatchObject({ ok: false, error: expect.stringContaining("Add your name") });
  });
});

describe("cleanRecipients", () => {
  it("splits, lowercases and dedupes, with a limit of five", () => {
    expect(cleanRecipients("A@x.com, a@x.com\nb@y.in")).toEqual({ ok: true, value: ["a@x.com", "b@y.in"] });
    expect(cleanRecipients("not-an-email")).toMatchObject({ ok: false });
    expect(cleanRecipients("1@a.co 2@a.co 3@a.co 4@a.co 5@a.co 6@a.co")).toMatchObject({ ok: false });
  });
});

describe("monthly snapshot email", () => {
  beforeEach(() => {
    sent.length = 0;
  });
  const NOW = new Date("2026-10-01T21:30:00Z");

  it("reports on the previous month", () => {
    expect(previousMonth(NOW)).toEqual({ year: 2026, month0: 8, start: "2026-09-01" });
    expect(previousMonth(new Date("2026-01-01T00:00:00Z")).start).toBe("2025-12-01");
  });

  function world(over: { plan?: string; last?: string | null } = {}) {
    return makeWorld({
      projects: [{ id: "p", org_id: "o", brand_name: "Acme", snapshot_email_enabled: true, snapshot_recipients: ["client@acme.com"], last_snapshot_email_period: over.last ?? null }],
      orgs: [{ id: "o", plan: over.plan ?? "pro", suspended_at: null }],
      prompts: [],
      actions: [],
      report_snapshots: [],
      org_branding: [{ org_id: "o", display_name: "Northwind", logo_url: null, accent_color: null, hide_platform_branding: false }],
    });
  }

  it("freezes last month, emails its share link once, and marks the brand", async () => {
    const { world: w, db } = world();
    expect(await sendMonthlySnapshotEmails(db, NOW)).toEqual({ sent: 1, skipped: false });
    expect(w.tables.report_snapshots).toHaveLength(1);
    expect(w.tables.report_snapshots[0]).toMatchObject({ period_start: "2026-09-01", period_end: "2026-10-01" });
    const token = w.tables.report_snapshots[0].share_token as string;
    expect(token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(sent[0]).toMatchObject({ to: ["client@acme.com"], subject: "Acme: AI visibility report for September 2026" });
    expect(sent[0].cta!.href).toContain(`/reports/snapshot/${token}`);
    expect(w.tables.projects[0].last_snapshot_email_period).toBe("2026-09-01");

    expect(await sendMonthlySnapshotEmails(db, NOW)).toEqual({ sent: 0, skipped: false });
    expect(sent).toHaveLength(1);
  });

  it("skips the free trial", async () => {
    const { db } = world({ plan: "trial" });
    expect(await sendMonthlySnapshotEmails(db, NOW)).toEqual({ sent: 0, skipped: false });
  });
});

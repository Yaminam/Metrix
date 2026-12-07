import { describe, expect, it } from "vitest";
import { makeWorld } from "./runs-fake-db";
import { addAnswer, buildMonthlySnapshot, composeSnapshot, emptyStats, monthBounds } from "@/lib/reports/snapshot";

describe("monthBounds", () => {
  it("handles year boundaries", () => {
    expect(monthBounds(2026, 0)).toEqual({ start: "2026-01-01", end: "2026-02-01", prevStart: "2025-12-01" });
    expect(monthBounds(2026, 11)).toEqual({ start: "2026-12-01", end: "2027-01-01", prevStart: "2026-11-01" });
  });
});

describe("composeSnapshot", () => {
  it("compares the month with the one before", () => {
    const cur = emptyStats();
    const prev = emptyStats();
    addAnswer(prev, "Acme", { promptId: "p1", mentioned: false, position: null, competitorMentions: { Rival: true }, domains: ["old.com"] });
    addAnswer(prev, "Acme", { promptId: "p1", mentioned: false, position: null, competitorMentions: { Rival: true }, domains: ["g2.com"] });
    addAnswer(cur, "Acme", { promptId: "p1", mentioned: true, position: 1, competitorMentions: { Rival: { mentioned: true } }, domains: ["G2.com", "new.com"] });
    addAnswer(cur, "Acme", { promptId: "p1", mentioned: true, position: 3, competitorMentions: { Rival: false }, domains: ["g2.com"] });

    const s = composeSnapshot({
      brand: "Acme",
      start: "2026-09-01",
      end: "2026-10-01",
      cur,
      prev,
      promptText: () => "best crm",
      actions: [
        {
          title: "Get listed on G2",
          shippedAt: "2026-09-02T00:00:00Z",
          measurements: [
            { kind: "baseline", offset_days: 0, status: "done", result: { answers: 2, mentionRate: 0, competitorRate: 100, perPrompt: {} } },
            { kind: "remeasure", offset_days: 7, status: "done", result: { answers: 2, mentionRate: 100, competitorRate: 50, perPrompt: {} } },
          ],
        },
      ],
    });
    expect(s.period.label).toBe("September 2026");
    expect(s.visibility).toEqual({ current: 100, previous: 0, delta: 100 });
    expect(s.avgPosition).toEqual({ current: 2, previous: null });
    expect(s.shareOfVoice).toEqual([
      { name: "Acme", pct: 66.7, isBrand: true },
      { name: "Rival", pct: 33.3, isBrand: false },
    ]);
    expect(s.sources.top).toEqual([
      { domain: "g2.com", count: 2 },
      { domain: "new.com", count: 1 },
    ]);
    expect(s.sources.gained).toEqual(["new.com"]);
    expect(s.sources.lost).toEqual(["old.com"]);
    expect(s.prompts.won).toEqual([{ text: "best crm", before: 0, after: 100 }]);
    expect(s.actions).toEqual({ shipped: [{ title: "Get listed on G2", shippedAt: "2026-09-02T00:00:00Z", delta: { before: 0, after: 100, delta: 100, afterDays: 7 } }], improved: 1 });
  });
});

describe("buildMonthlySnapshot", () => {
  it("splits answers by month and leaves out measurements taken after the month ended", async () => {
    const { db } = makeWorld({
      prompts: [{ id: "p1", project_id: "proj", text: "best crm" }],
      checks: [
        { id: "a", prompt_id: "p1", status: "success", run_at: "2026-08-15T00:00:00Z" },
        { id: "b", prompt_id: "p1", status: "success", run_at: "2026-09-15T00:00:00Z" },
        { id: "c", prompt_id: "p1", status: "success", run_at: "2026-10-02T00:00:00Z" },
        { id: "d", prompt_id: "p1", status: "error", run_at: "2026-09-16T00:00:00Z" },
      ],
      check_results: [
        { check_id: "a", mentioned: false, position: null, competitor_mentions: {} },
        { check_id: "b", mentioned: true, position: 2, competitor_mentions: {} },
        { check_id: "c", mentioned: true, position: 1, competitor_mentions: {} },
      ],
      check_sources: [{ check_id: "b", domain: "g2.com" }],
      actions: [
        { id: "x", project_id: "proj", title: "Late action", status: "shipped", shipped_at: "2026-09-20T00:00:00Z" },
        { id: "y", project_id: "proj", title: "October action", status: "shipped", shipped_at: "2026-10-03T00:00:00Z" },
      ],
      action_measurements: [
        { action_id: "x", kind: "baseline", offset_days: 0, status: "done", measured_at: "2026-09-20T00:00:00Z", result: { answers: 1, mentionRate: 0, competitorRate: null, perPrompt: {} } },
        { action_id: "x", kind: "remeasure", offset_days: 7, status: "done", measured_at: "2026-09-27T00:00:00Z", result: { answers: 1, mentionRate: 100, competitorRate: null, perPrompt: {} } },
        { action_id: "x", kind: "remeasure", offset_days: 14, status: "done", measured_at: "2026-10-04T00:00:00Z", result: { answers: 1, mentionRate: 0, competitorRate: null, perPrompt: {} } },
      ],
    });
    const s = await buildMonthlySnapshot(db, { id: "proj", brand_name: "Acme" }, 2026, 8);
    expect(s.answers).toEqual({ current: 1, previous: 1 });
    expect(s.visibility).toEqual({ current: 100, previous: 0, delta: 100 });
    expect(s.actions.shipped.map((a) => a.title)).toEqual(["Late action"]);
    expect(s.actions.shipped[0].delta).toMatchObject({ after: 100, afterDays: 7 });
  });
});

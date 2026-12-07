import { describe, expect, it, vi } from "vitest";
import { makeWorld } from "./runs-fake-db";
import { actionDelta, defaultActionTitle, referenceMeasure, summarizeAnswers, type MeasurementLike } from "@/lib/action-items/rules";
import { buildBrief } from "@/lib/action-items/brief";
import { cancelPendingProof, completeMeasurementsForRun, processActionMeasurements, startActionProof } from "@/server/action-items/measure";

const NOW = new Date("2026-10-10T00:00:00Z");
const DAY = 86_400_000;
const m = (kind: "baseline" | "remeasure", offset: number, rate: number | null, answers = 4, status = "done"): MeasurementLike => ({
  kind,
  offset_days: offset,
  status,
  result: rate === null ? null : { answers, mentionRate: rate, competitorRate: null, perPrompt: {} },
});

describe("action rules", () => {
  it("summarises answers per prompt and overall", () => {
    const s = summarizeAnswers([
      { promptId: "a", mentioned: true, competitorMentioned: true },
      { promptId: "a", mentioned: false, competitorMentioned: true },
      { promptId: "b", mentioned: false, competitorMentioned: false },
    ]);
    expect(s).toEqual({ answers: 3, mentionRate: 33.3, competitorRate: 66.7, perPrompt: { a: { answers: 2, mentionRate: 50 }, b: { answers: 1, mentionRate: 0 } } });
  });

  it("compares the latest re-measure with the baseline", () => {
    expect(actionDelta([m("baseline", 0, 20), m("remeasure", 7, 30), m("remeasure", 14, 45), m("remeasure", 28, null, 0, "pending")])).toEqual({
      before: 20,
      after: 45,
      delta: 25,
      afterDays: 14,
    });
    expect(actionDelta([m("baseline", 0, 20), m("remeasure", 7, null, 0, "pending")])).toBeNull();
  });

  it("uses the first re-measure as the reference when the baseline had no answers", () => {
    const ms = [m("baseline", 0, null, 0), m("remeasure", 7, 10), m("remeasure", 14, 30)];
    expect(referenceMeasure(ms)?.offset).toBe(7);
    expect(actionDelta(ms)).toMatchObject({ before: 10, after: 30, delta: 20, afterDays: 14 });
  });

  it("titles an action from its gap", () => {
    expect(defaultActionTitle("best crm for startups", "Acme")).toBe('Close the gap with Acme on "best crm for startups"');
    expect(defaultActionTitle("x".repeat(120), null).length).toBeLessThan(110);
  });
});

describe("fix brief", () => {
  it("points at the sites cited where the competitor appears and you don't, and at your own site", () => {
    const answers = [
      { promptId: "p1", brandMentioned: false, competitorMentioned: true, sources: [{ domain: "g2.com", type: "review" }, { domain: "reddit.com", type: "ugc" }] },
      { promptId: "p1", brandMentioned: false, competitorMentioned: true, sources: [{ domain: "G2.com", type: "review" }] },
      { promptId: "p2", brandMentioned: true, competitorMentioned: true, sources: [{ domain: "forbes.com", type: "editorial" }] },
    ];
    const brief = buildBrief(answers, "Acme", (id) => `prompt ${id}`);
    expect(brief[0]).toMatchObject({ kind: "source", domain: "g2.com", count: 2, fixType: "get_listed" });
    expect(brief[0].text).toContain("2 of 2 answers where Acme appears and you don't");
    expect(brief[1]).toMatchObject({ domain: "reddit.com", count: 1, fixType: "content" });
    expect(brief.some((b) => b.domain === "forbes.com")).toBe(false);
    expect(brief.at(-1)).toMatchObject({ kind: "own_site", fixType: "page_change" });
    expect(brief.at(-1)!.text).toContain('"prompt p1"');
  });

  it("skips the own-site hint when your site is already cited, and is empty without answers", () => {
    const brief = buildBrief([{ promptId: "p", brandMentioned: false, competitorMentioned: true, sources: [{ domain: "you.com", type: "you" }] }], "Acme", () => "");
    expect(brief.find((b) => b.kind === "own_site")).toBeUndefined();
    expect(buildBrief([], "Acme", () => "")).toEqual([]);
  });
});

describe("proof pipeline", () => {
  function world() {
    return makeWorld({
      actions: [{ id: "a1", org_id: "o", project_id: "p", status: "shipped", prompt_ids: ["q1"], competitor: "Acme" }],
      project_engines: [
        { project_id: "p", engine_id: "chatgpt" },
        { project_id: "p", engine_id: "claude" },
      ],
      checks: [
        { id: "c1", prompt_id: "q1", engine_id: "chatgpt", status: "success", run_at: new Date(NOW.getTime() - 3 * DAY).toISOString(), run_id: "old" },
        { id: "c2", prompt_id: "q1", engine_id: "claude", status: "success", run_at: new Date(NOW.getTime() - 3 * DAY).toISOString(), run_id: "old" },
        { id: "c3", prompt_id: "q1", engine_id: "chatgpt", status: "success", run_at: new Date(NOW.getTime() - 60 * DAY).toISOString(), run_id: "older" },
      ],
      check_results: [
        { check_id: "c1", mentioned: false, competitor_mentions: { Acme: { mentioned: true } } },
        { check_id: "c2", mentioned: true, competitor_mentions: {} },
        { check_id: "c3", mentioned: true, competitor_mentions: {} },
      ],
      action_measurements: [],
      runs: [],
    });
  }
  const action = { id: "a1", org_id: "o", project_id: "p", status: "shipped", prompt_ids: ["q1"], competitor: "Acme" };

  it("records a baseline from the last 30 days on the re-measure engines, and queues three re-measures", async () => {
    const { world: w, db } = world();
    await startActionProof(db, action, NOW);
    await startActionProof(db, action, NOW); // idempotent
    const rows = w.tables.action_measurements;
    expect(rows).toHaveLength(4);
    const base = rows.find((r) => r.kind === "baseline")!;
    // Only c1 counts: claude is not a re-measure engine and c3 is older than 30 days.
    expect(base).toMatchObject({ status: "done", result: { answers: 1, mentionRate: 0, competitorRate: 100 } });
    expect(rows.filter((r) => r.kind === "remeasure").map((r) => r.offset_days)).toEqual([7, 14, 28]);
    expect(rows.find((r) => r.offset_days === 7)!.due_at).toBe(new Date(NOW.getTime() + 7 * DAY).toISOString());
  });

  it("starts due re-measures as Small runs of the action's prompts and completes them when the run ends", async () => {
    const { world: w, db } = world();
    await startActionProof(db, action, NOW);
    const create = vi.fn(async () => ({ ok: true as const, runId: "r-new", estCredits: 3.2, jobs: 2, promptCount: 1, engines: [] }));
    const start = vi.fn(async () => undefined);

    expect(await processActionMeasurements(db, { now: new Date(NOW.getTime() + 6 * DAY), create, start })).toMatchObject({ started: 0 });
    const s = await processActionMeasurements(db, { now: new Date(NOW.getTime() + 8 * DAY), create, start });
    expect(s).toMatchObject({ started: 1 });
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ projectId: "p", userId: null, kind: "small", selectedPromptIds: ["q1"], trigger: "remeasure" }), expect.anything());
    expect(start).toHaveBeenCalledWith("r-new");
    expect(w.tables.action_measurements.find((r) => r.offset_days === 7)).toMatchObject({ status: "running", run_id: "r-new" });

    w.tables.runs.push({ id: "r-new", status: "done" });
    w.tables.checks.push({ id: "c9", prompt_id: "q1", engine_id: "chatgpt", status: "success", run_at: NOW.toISOString(), run_id: "r-new" });
    w.tables.check_results.push({ check_id: "c9", mentioned: true, competitor_mentions: { Acme: false } });
    await completeMeasurementsForRun(db, "r-new");
    expect(w.tables.action_measurements.find((r) => r.offset_days === 7)).toMatchObject({ status: "done", result: { answers: 1, mentionRate: 100, competitorRate: 0 } });
  });

  it("waits on a busy brand, skips hard refusals, and skips actions that are no longer shipped", async () => {
    const { world: w, db } = world();
    await startActionProof(db, action, NOW);
    const later = new Date(NOW.getTime() + 30 * DAY);

    const busy = vi.fn(async () => ({ ok: false as const, code: "run_in_progress" as const, error: "busy" }));
    expect(await processActionMeasurements(db, { now: new Date(NOW.getTime() + 8 * DAY), create: busy, start: vi.fn() })).toMatchObject({ waiting: 1 });
    expect(w.tables.action_measurements.find((r) => r.offset_days === 7)!.status).toBe("pending");

    const broke = vi.fn(async () => ({ ok: false as const, code: "insufficient_credits" as const, error: "Not enough credits." }));
    await processActionMeasurements(db, { now: later, create: broke, start: vi.fn() });
    expect(w.tables.action_measurements.filter((r) => r.kind === "remeasure").every((r) => r.status === "skipped")).toBe(true);

    const other = world();
    await startActionProof(other.db, action, NOW);
    other.world.tables.actions[0].status = "doing";
    const create = vi.fn();
    await processActionMeasurements(other.db, { now: later, create, start: vi.fn() });
    expect(create).not.toHaveBeenCalled();
    expect(other.world.tables.action_measurements.find((r) => r.offset_days === 7)!.note).toMatch(/no longer marked shipped/);
  });

  it("drops pending re-measures when an action is reopened", async () => {
    const { world: w, db } = world();
    await startActionProof(db, action, NOW);
    await cancelPendingProof(db, "a1");
    expect(w.tables.action_measurements.map((r) => r.kind)).toEqual(["baseline"]);
  });
});

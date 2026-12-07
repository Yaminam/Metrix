import { describe, expect, it } from "vitest";
import { makeWorld } from "./runs-fake-db";
import { buildSnapshot, describeChanges, diffSnapshots, isSignificant, recordRunChanges, type RunSnapshot } from "@/server/runs/changes";


describe("change detection", () => {
  const snap = (over: Partial<RunSnapshot>): RunSnapshot => ({ answers: 10, mentionRate: 50, avgPosition: 2, prompts: {}, competitors: {}, domains: [], ...over });

  it("builds a snapshot from a run's answers", () => {
    const checks = new Map([
      ["c1", "p1"],
      ["c2", "p1"],
      ["c3", "p2"],
    ]);
    const s = buildSnapshot(
      checks,
      [
        { check_id: "c1", mentioned: true, position: 1, competitor_mentions: { Rival: { mentioned: true } } },
        { check_id: "c2", mentioned: false, position: null, competitor_mentions: { Rival: false } },
        { check_id: "c3", mentioned: true, position: 3, competitor_mentions: { Rival: true } },
        { check_id: "other", mentioned: true, position: 1, competitor_mentions: {} },
      ],
      [
        { check_id: "c1", domain: "G2.com" },
        { check_id: "c3", domain: "g2.com" },
        { check_id: "c3", domain: "reddit.com" },
      ],
    );
    expect(s).toEqual({ answers: 3, mentionRate: 66.7, avgPosition: 2, prompts: { p1: true, p2: true }, competitors: { Rival: 66.7 }, domains: ["g2.com", "reddit.com"] });
  });

  it("reports won and lost prompts, competitor moves and sources, and flags big changes", () => {
    const prev = snap({ mentionRate: 60, prompts: { a: true, b: false, gone: true }, competitors: { Rival: 20 }, domains: ["g2.com", "old.com"] });
    const cur = snap({ mentionRate: 40, prompts: { a: false, b: true, newp: true }, competitors: { Rival: 45 }, domains: ["g2.com", "new.com"] });
    const d = diffSnapshots(prev, cur, (id) => `prompt ${id}`);
    expect(d.visibility).toEqual({ before: 60, after: 40, delta: -20 });
    expect(d.promptsLost).toEqual([{ id: "a", text: "prompt a" }]);
    expect(d.promptsWon).toEqual([{ id: "b", text: "prompt b" }]);
    expect(d.competitorMoves).toEqual([{ name: "Rival", before: 20, after: 45, delta: 25 }]);
    expect(d.sourcesGained).toEqual(["new.com"]);
    expect(d.sourcesLost).toEqual(["old.com"]);
    expect(isSignificant(d)).toBe(true);
    expect(describeChanges(d)[0]).toBe("Visibility fell from 60% to 40% of answers.");
  });

  it("does not flag small moves", () => {
    const d = diffSnapshots(snap({ mentionRate: 50, prompts: { a: true } }), snap({ mentionRate: 55, prompts: { a: true } }), () => "");
    expect(isSignificant(d)).toBe(false);
  });

  it("records a run's changes once, compared with the previous run of the same kind", async () => {
    const { world: w, db } = makeWorld({
      runs: [
        { id: "old", project_id: "p", org_id: "o", kind: "standard", status: "done", done_jobs: 2, created_at: "2026-10-01T00:00:00Z", trigger: "manual" },
        { id: "quick", project_id: "p", org_id: "o", kind: "quick", status: "done", done_jobs: 1, created_at: "2026-10-02T00:00:00Z", trigger: "manual" },
        { id: "new", project_id: "p", org_id: "o", kind: "standard", status: "done", done_jobs: 2, created_at: "2026-10-03T00:00:00Z", trigger: "manual" },
      ],
      checks: [
        { id: "c-old", run_id: "old", prompt_id: "p1", status: "success" },
        { id: "c-new", run_id: "new", prompt_id: "p1", status: "success" },
      ],
      check_results: [
        { check_id: "c-old", mentioned: true, position: 1, competitor_mentions: {} },
        { check_id: "c-new", mentioned: false, position: null, competitor_mentions: {} },
      ],
      check_sources: [],
      prompts: [{ id: "p1", text: "best crm for startups" }],
      run_changes: [],
    });
    await recordRunChanges(db, "new");
    await recordRunChanges(db, "new");
    expect(w.tables.run_changes).toHaveLength(1);
    expect(w.tables.run_changes[0]).toMatchObject({ run_id: "new", previous_run_id: "old", significant: true });
    expect(w.tables.run_changes[0].summary.promptsLost).toEqual([{ id: "p1", text: "best crm for startups" }]);
  });
});

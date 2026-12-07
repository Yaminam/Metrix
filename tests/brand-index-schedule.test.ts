import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { dueRuns, nextWork } from "@/server/brand-index/schedule";

const niche = (id: string, over: Partial<{ status: string; question_version: number }> = {}) => ({ id, name: id, market: "IN", status: "published", question_version: 1, ...over });
const run = (niche_id: string, run_no: number, status: string, finished_at: string | null = null) => ({ id: `${niche_id}-${run_no}`, niche_id, run_no, status, finished_at });
const day = (d: number, hour = 12) => new Date(Date.UTC(2026, 10, d, hour));

describe("dueRuns", () => {
  it("is run 1 from the 1st and both runs from the 15th", () => {
    expect(dueRuns(1)).toEqual([1]);
    expect(dueRuns(14)).toEqual([1]);
    expect(dueRuns(15)).toEqual([1, 2]);
  });
});

describe("nextWork", () => {
  it("starts run 1 at the start of the month", () => {
    expect(nextWork([niche("crm-in")], [], new Set(), day(1))).toEqual({ nicheId: "crm-in", runNo: 1 });
  });

  it("waits for the 15th before run 2, then picks it up", () => {
    const runs = [run("crm-in", 1, "done")];
    expect(nextWork([niche("crm-in")], runs, new Set(), day(10))).toBeNull();
    expect(nextWork([niche("crm-in")], runs, new Set(), day(15))).toEqual({ nicheId: "crm-in", runNo: 2 });
  });

  it("finishes an unfinished run before anything else, in niche order", () => {
    const runs = [run("a-in", 1, "done"), run("b-in", 1, "running")];
    expect(nextWork([niche("c-in"), niche("b-in"), niche("a-in")], runs, new Set(), day(3))).toEqual({ nicheId: "b-in", runNo: 1 });
  });

  it("skips niches without approved questions, paused niches and published months", () => {
    const niches = [niche("a-in", { question_version: 0 }), niche("b-in", { status: "paused" }), niche("c-in"), niche("d-in")];
    expect(nextWork(niches, [], new Set(["c-in"]), day(2))).toEqual({ nicheId: "d-in", runNo: 1 });
  });

  it("waits 6 hours after a failed run before retrying it", () => {
    const failed = [run("crm-in", 1, "failed", day(2, 10).toISOString())];
    expect(nextWork([niche("crm-in")], failed, new Set(), day(2, 15))).toBeNull();
    expect(nextWork([niche("crm-in")], failed, new Set(), day(2, 17))).toEqual({ nicheId: "crm-in", runNo: 1 });
  });

  it("skips a niche at its spend cap and moves to the next", () => {
    expect(nextWork([niche("a-in"), niche("b-in")], [], new Set(), day(2), new Set(["a-in"]))).toEqual({ nicheId: "b-in", runNo: 1 });
  });
});

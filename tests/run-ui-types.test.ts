import { describe, expect, it } from "vitest";
import { isStale, normalizeProgress, relativeTime } from "@/features/runs/components/run-types";

describe("run ui helpers", () => {
  it("normalizes the engine progress shape", () => {
    const v = normalizeProgress({ runId: "r", status: "running", totalJobs: 10, doneJobs: 4, failedJobs: 1, creditsUsed: 6.4, creditsReserved: 16, error: null });
    expect(v).toMatchObject({ status: "running", total: 10, done: 4, failed: 1, creditsUsed: 6.4 });
    expect(normalizeProgress(null)).toBeNull();
    expect(normalizeProgress({ status: "weird" })).toBeNull();
  });

  it("flags stale or missing runs after 7 days", () => {
    const now = Date.parse("2026-09-26T12:00:00Z");
    expect(isStale(null, now)).toBe(true);
    expect(isStale("2026-09-24T12:00:00Z", now)).toBe(false);
    expect(isStale("2026-09-10T12:00:00Z", now)).toBe(true);
    expect(relativeTime("2026-09-23T12:00:00Z", now)).toBe("3 days ago");
  });
});

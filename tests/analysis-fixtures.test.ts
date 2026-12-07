import { describe, expect, it } from "vitest";
import { analyseAnswer } from "@/server/analysis";
import { FIXTURES } from "./analysis-fixtures-data";

// OFFLINE ACCURACY CHECK. The model output in each fixture is a recorded shape,
// so this measures the deterministic normalisation layer (merging, dropping
// AI products and directories, own-brand detection, ordering), not the model.
// Re-record modelBrands from a real key to measure end to end.
describe("offline brand extraction fixtures", () => {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  for (const f of FIXTURES) {
    it(f.id, async () => {
      const caller = async () => ({
        data: { mentioned: false, position: null, sentiment: null, competitor_mentions: [], brands: f.modelBrands },
        costUsd: 0,
      });
      const out = await analyseAnswer(
        { engineId: "chatgpt", rawText: f.text, citations: f.citations, own: f.own, trackedCompetitors: [], related: [] },
        { caller: caller as never, supabase: null },
      );
      const got = out.brands.map((b) => b.name.toLowerCase());
      const want = f.expected.map((n) => n.toLowerCase());
      tp += got.filter((g) => want.includes(g)).length;
      fp += got.filter((g) => !want.includes(g)).length;
      fn += want.filter((w) => !got.includes(w)).length;
      expect(got).toEqual(want);
    });
  }
  it("precision and recall are 1 on the labelled set", () => {
    expect(fp).toBe(0);
    expect(fn).toBe(0);
    expect(tp).toBeGreaterThan(10);
  });
});

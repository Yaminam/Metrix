import { describe, expect, it } from "vitest";
import { normalizeShareOfVoice } from "@/lib/metrics/real-metrics";

describe("share of voice = share of brand mentions", () => {
  it("weights each brand's rate by the answers it was measured on", () => {
    // Acme: 50% of 100 answers = 50 mentions. Rival (added late): 100% of 10 answers = 10 mentions.
    const sov = normalizeShareOfVoice([
      { name: "Acme", mention_rate: 50, sample_size: 100 },
      { name: "Rival", mention_rate: 100, sample_size: 10 },
    ]);
    expect(sov.map((s) => [s.name, s.pct])).toEqual([
      ["Acme", 83],
      ["Rival", 17],
    ]);
  });

  it("matches normalised rates when every brand was measured on the same answers", () => {
    const sov = normalizeShareOfVoice([
      { name: "Acme", mention_rate: 30, sample_size: 40 },
      { name: "Rival", mention_rate: 10, sample_size: 40 },
    ]);
    expect(sov.map((s) => s.pct)).toEqual([75, 25]);
  });
});

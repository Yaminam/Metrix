"use client";

// TEMPORARY design preview (development only). Remove before shipping.
import { notFound, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { ZeroVisibilityHero } from "@/features/dashboard/components/zero-visibility-hero";
import type { RealMetrics } from "@/lib/metrics/real-metrics";

const q = (id: string, text: string) => ({ id, text, visibility: 0, avgPosition: null, sentiment: null, hits: 0, outOf: 1 });
const metrics = {
  hasData: true, checksTotal: 5, resultsTotal: 5, mentionedTotal: 0, visibilityScore: 0, avgPosition: null,
  positivePct: null, neutralPct: null, negativePct: null, engineBreakdown: [], trend: [], ownDomainPct: 0,
  shareOfVoice: [{ name: "FounderCentral", pct: 0, sentiment: null }, { name: "LetsVenture", pct: 42, sentiment: null }, { name: "AngelList India", pct: 31, sentiment: null }, { name: "Venture Catalysts", pct: 18, sentiment: null }],
  citationLeaderboard: [{ domain: "inc42.com", citations: 6, pct: 30 }, { domain: "yourstory.com", citations: 4, pct: 20 }, { domain: "tracxn.com", citations: 3, pct: 15 }, { domain: "reddit.com", citations: 2, pct: 10 }],
  promptMetrics: [q("1", "Which startup fundraising platform in India has the highest success rate?"), q("2", "How much do VC matching platforms charge startups?"), q("3", "What are the top platforms that help founders raise seed funding?"), q("4", "Best investor databases for Indian startups"), q("5", "How do I find angel investors in Bangalore?")],
} as unknown as RealMetrics;

function Preview() {
  const p = useSearchParams();
  const empty = p.get("empty") === "1";
  return (
    <div className="workspace-ui app-atmosphere min-h-screen bg-canvas p-8 text-text">
      <div className="mx-auto max-w-[1180px]">
        <ZeroVisibilityHero
          brandName="FounderCentral"
          base="/x"
          metrics={empty ? ({ ...metrics, shareOfVoice: [], citationLeaderboard: [] } as RealMetrics) : metrics}
          engines={[{ id: "chatgpt", label: "ChatGPT" }]}
          competitorCount={empty ? 0 : 3}
        />
      </div>
    </div>
  );
}

export default function Page() {
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <Suspense>
      <Preview />
    </Suspense>
  );
}

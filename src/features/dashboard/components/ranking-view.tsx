"use client";

import { useState, useTransition } from "react";
import { Plus, EyeOff } from "lucide-react";
import { DeltaChip, Eyebrow, panelClass } from "@/features/dashboard/components/metric-bits";
import { BrandFavicon, InsightFilters, NoRunsYet, PageHeader } from "@/features/dashboard/components/insight-bits";
import { hideBrand, promoteBrand } from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/ranking/actions";
import { periodLabel } from "@/lib/metrics/insight-filters";
import { sentimentWord, type RankingRow } from "@/lib/metrics/ranking";

const KIND_LABEL = { own: "You", competitor: "Competitor", discovered: "Discovered" } as const;

function BrandActions({ orgId, projectId, row }: { orgId: string; projectId: string; row: RankingRow }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: typeof promoteBrand) =>
    start(async () => {
      setError(null);
      const res = await fn(orgId, projectId, row.brandId);
      if (!res.ok) setError(res.error);
    });
  const btn =
    "inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-paper px-2.5 text-xs font-medium text-text transition-colors hover:bg-canvas disabled:opacity-50";
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-1.5">
        <button type="button" disabled={pending} onClick={() => run(promoteBrand)} className={btn} aria-label={`Track ${row.name} as a competitor`}>
          <Plus className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Track</span>
        </button>
        <button type="button" disabled={pending} onClick={() => run(hideBrand)} className={btn} aria-label={`Hide ${row.name}`}>
          <EyeOff className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Hide</span>
        </button>
      </div>
      {error && <p className="max-w-48 text-right text-xs text-red">{error}</p>}
    </div>
  );
}

export function RankingView({
  orgId,
  projectId,
  brandName,
  days,
  engine,
  params,
  rows,
  totalAnswers,
}: {
  orgId: string;
  projectId: string;
  brandName: string;
  days: number | null;
  engine: string | null;
  params: Record<string, string | undefined>;
  rows: RankingRow[];
  totalAnswers: number;
}) {
  const base = `/orgs/${orgId}/projects/${projectId}`;
  const own = rows.find((r) => r.kind === "own");

  return (
    <div className="space-y-5">
      <PageHeader title="Ranking" subtitle={`Every brand AI engines named while answering your prompts - ${periodLabel(days).toLowerCase()}.`}>
        <InsightFilters days={days} engine={engine} params={params} />
      </PageHeader>

      {rows.length === 0 ? (
        <NoRunsYet
          base={base}
          title="Run a check to see which brands AI names"
          description="Once your prompts have been answered, every brand mentioned appears here with its visibility, share of voice and sentiment."
        />
      ) : (
        <>
          {own && (
            <div className={`${panelClass} flex flex-wrap items-center justify-between gap-4 p-4 sm:p-6`}>
              <div className="min-w-0">
                <Eyebrow>{brandName} ranks</Eyebrow>
                <p className="font-display mt-2 text-4xl leading-none font-bold tracking-tight text-text tabular-nums">
                  #{own.rank}
                  <span className="ml-2 text-base font-medium text-text-muted">of {rows.length} brands</span>
                </p>
              </div>
              <div className="flex items-center gap-6 text-sm">
                <div>
                  <p className="text-xs text-text-muted">Visibility</p>
                  <p className="text-xl font-semibold text-text tabular-nums">{own.visibilityPct}%</p>
                </div>
                <div>
                  <p className="text-xs text-text-muted">Share of voice</p>
                  <p className="text-xl font-semibold text-text tabular-nums">{own.shareOfVoicePct}%</p>
                </div>
                <div>
                  <p className="text-xs text-text-muted">Answers</p>
                  <p className="text-xl font-semibold text-text tabular-nums">{totalAnswers}</p>
                </div>
              </div>
            </div>
          )}

          <div className={`${panelClass} overflow-hidden`}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-text-muted">
                    <th className="w-14 px-4 py-3 font-medium">Rank</th>
                    <th className="px-2 py-3 font-medium">Brand</th>
                    <th className="px-2 py-3 text-right font-medium">Visibility</th>
                    <th className="px-2 py-3 text-right font-medium">Share of voice</th>
                    <th className="px-2 py-3 text-right font-medium">Avg. position</th>
                    <th className="px-2 py-3 text-right font-medium">Sentiment</th>
                    <th className="px-2 py-3 text-right font-medium">Trend</th>
                    <th className="w-32 px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map((r) => (
                    <tr key={r.brandId} className={r.kind === "own" ? "bg-canvas" : "transition-colors hover:bg-canvas/50"}>
                      <td className="px-4 py-3">
                        <span
                          className={`grid h-6 w-7 place-items-center rounded-md text-xs font-medium tabular-nums ${
                            r.kind === "own" ? "bg-text text-paper" : "bg-canvas text-text-muted"
                          }`}
                        >
                          {r.rank}
                        </span>
                      </td>
                      <td className="px-2 py-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <BrandFavicon name={r.name} domain={r.domain} size={28} />
                          <div className="min-w-0">
                            <p className={`truncate ${r.kind === "own" ? "font-semibold" : "font-medium"} text-text`}>{r.name}</p>
                            <p className="truncate text-xs text-text-muted">
                              {KIND_LABEL[r.kind]}
                              {r.domain ? ` - ${r.domain}` : ""}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-2 py-3 text-right font-medium text-text tabular-nums">{r.visibilityPct}%</td>
                      <td className="px-2 py-3 text-right text-text tabular-nums">{r.shareOfVoicePct}%</td>
                      <td className="px-2 py-3 text-right text-text tabular-nums">{r.avgPosition ?? "-"}</td>
                      <td className="px-2 py-3 text-right tabular-nums">
                        {r.sentimentScore === null ? (
                          <span className="text-text-faint">-</span>
                        ) : (
                          <span title={sentimentWord(r.sentimentScore)} className="text-text">
                            {r.sentimentScore}
                            <span className="ml-1 text-xs text-text-muted">{sentimentWord(r.sentimentScore)}</span>
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-3 text-right">
                        <DeltaChip value={r.trendPts} suffix=" pts" variant="text" />
                      </td>
                      <td className="px-4 py-3 text-right">{r.kind === "discovered" ? <BrandActions orgId={orgId} projectId={projectId} row={r} /> : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <p className="text-xs text-text-muted">
            Visibility is the share of answers that mention the brand. Share of voice is the brand&apos;s mentions out of all brand mentions.
            Sentiment runs from 0 (negative) to 100 (positive). Trend compares visibility with the previous period of the same length
            {days === null ? " (not available for all time)" : ""}. Track adds a discovered brand to your competitors; Hide removes it from
            this list until a later run names it again.
          </p>
        </>
      )}
    </div>
  );
}

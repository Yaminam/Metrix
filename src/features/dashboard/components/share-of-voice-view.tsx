"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Info, TrendingDown } from "lucide-react";
import { EmptyState } from "@/components/ui/app-kit";
import { LineChart } from "@/components/charts/line-chart";
import type { ShareOfVoicePageMetrics } from "@/lib/metrics/real-metrics";
import {
  BrandLogo,
  DeltaChip,
  Eyebrow,
  MONO_SHADES,
  SelectMenu,
  Sparkline,
  panelClass,
  secondaryButtonClass,
} from "@/features/dashboard/components/metric-bits";

type SortKey = "share" | "rate" | "name";
const SORT_LABELS: Record<SortKey, string> = { share: "Share of voice", rate: "Mention rate", name: "Name" };

export function ShareOfVoiceView({
  orgId,
  projectId,
  brandName,
  competitorCount,
  domains,
  days,
  windowOptions,
  previous,
  metrics,
}: {
  orgId: string;
  projectId: string;
  brandName: string;
  competitorCount: number;
  domains: Record<string, string | null>;
  days: number;
  windowOptions: number[];
  previous: Record<string, { rate: number; share: number | null }>;
  metrics: ShareOfVoicePageMetrics;
}) {
  const [sort, setSort] = useState<SortKey>("share");
  const base = `/orgs/${orgId}/projects/${projectId}`;
  const yours = metrics.shareOfVoice.find((s) => s.name === brandName);
  const labelFor = (name: string) => (name === brandName ? `${name} (you)` : name);

  const header = (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl leading-tight font-bold tracking-tight text-text">Share of Voice</h1>
        <p className="mt-1 text-sm text-text-muted">
          How often {brandName} is mentioned relative to its tracked competitors - last {days} days.
        </p>
      </div>
      <Link href={`${base}/competitors`} className={secondaryButtonClass}>
        Manage competitors
      </Link>
    </div>
  );

  if (competitorCount === 0) {
    return (
      <div className="space-y-5">
        {header}
        <div className={`${panelClass} p-4 sm:p-6`}>
          <EmptyState title="No competitors yet" description="Add competitors to see how you stack up in AI responses.">
            <Link href={`${base}/competitors`} className="inline-flex items-center gap-1 text-sm font-medium text-text hover:underline">
              Add competitors
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </EmptyState>
        </div>
      </div>
    );
  }

  // You are the solid graphite line; competitors get lighter greys.
  const colorByName = new Map<string, string>();
  let shade = 0;
  for (const s of metrics.trendSeries) {
    colorByName.set(s.name, s.name === brandName ? "var(--color-signal)" : MONO_SHADES[shade++ % MONO_SHADES.length]);
  }
  const trendByName = new Map(metrics.trendSeries.map((s) => [s.name, s.values]));

  const leaderboard = [...metrics.shareOfVoice].sort((a, b) =>
    sort === "name" ? a.name.localeCompare(b.name) : sort === "rate" ? b.rawRate - a.rawRate : b.pct - a.pct,
  );
  const mentionRows = [...metrics.shareOfVoice].sort((a, b) => b.rawRate - a.rawRate);
  const previousShare = previous[brandName]?.share ?? null;
  const shareDelta = yours && previousShare !== null ? yours.pct - previousShare : null;
  const checks = yours?.sampleSize ?? 0;

  return (
    <div className="space-y-5">
      {header}

      {!metrics.hasData ? (
        <div className={`${panelClass} p-4 sm:p-6`}>
          <EmptyState title="No visibility data yet" description="Run checks to see how you compare to competitors." />
        </div>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            {/* Your share */}
            <div className={`${panelClass} relative overflow-hidden p-4 sm:p-6`}>
              <div className="pointer-events-none absolute -right-10 -bottom-10 h-48 w-72 rotate-[-12deg] rounded-[40%] bg-canvas/80" />
              <div className="relative flex h-full flex-col">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <Eyebrow>Your share of voice</Eyebrow>
                    <p className="font-display mt-5 text-6xl leading-none font-bold tracking-tight text-text tabular-nums">{yours?.pct ?? 0}%</p>
                    <div className="mt-4 flex items-center gap-2">
                      <DeltaChip value={shareDelta} suffix=" pts" />
                    </div>
                    <p className="mt-1.5 text-[13px] text-text-muted">
                      {shareDelta !== null ? `vs. previous ${days} days` : `Across the last ${days} days`}
                    </p>
                  </div>
                  <BrandLogo name={brandName} domain={domains[brandName]} size="lg" />
                </div>
                <p className="mt-auto pt-8 text-sm text-text-muted">
                  <span className="font-medium text-text tabular-nums">{checks}</span> check{checks === 1 ? "" : "s"} analyzed
                </p>
              </div>
            </div>

            {/* Trend */}
            <div className={`${panelClass} p-4 sm:p-6`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Eyebrow>Share of voice trends ({days}d)</Eyebrow>
                <SelectMenu
                  label={`Last ${days} days`}
                  value={String(days)}
                  options={windowOptions.map((d) => ({ value: String(d), label: `Last ${d} days`, href: `?days=${d}` }))}
                />
              </div>
              {metrics.dates.length === 0 ? (
                <div className="mt-4">
                  <EmptyState title="No trend yet" description="Run checks on more than one day to see a trend." />
                </div>
              ) : (
                <>
                  <div className="mt-5">
                    <LineChart
                      dates={metrics.dates}
                      height={200}
                      series={[...metrics.trendSeries]
                        // Draw "you" last so it sits on top.
                        .sort((a, b) => Number(a.name === brandName) - Number(b.name === brandName))
                        .map((s) => ({
                          id: s.name,
                          label: labelFor(s.name),
                          color: colorByName.get(s.name) ?? "var(--color-text-faint)",
                          values: s.values,
                          emphasize: s.name === brandName,
                        }))}
                    />
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
                    {metrics.trendSeries.map((s) => (
                      <span
                        key={s.name}
                        className={`flex items-center gap-2 text-[13px] ${s.name === brandName ? "font-medium text-text" : "text-text-muted"}`}
                      >
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorByName.get(s.name) }} />
                        {labelFor(s.name)}
                      </span>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Leaderboard */}
          <div className={`${panelClass} p-4 sm:p-6`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Eyebrow>Share of voice leaderboard</Eyebrow>
              <SelectMenu
                label={
                  <span>
                    <span className="text-text-muted">Sort:</span> {SORT_LABELS[sort]}
                  </span>
                }
                value={sort}
                onSelect={(v) => setSort(v as SortKey)}
                options={(Object.keys(SORT_LABELS) as SortKey[]).map((k) => ({ value: k, label: SORT_LABELS[k] }))}
              />
            </div>
            <ol className="mt-5 space-y-1">
              {leaderboard.map((row, i) => {
                const isYou = row.name === brandName;
                return (
                  <li
                    key={row.name}
                    className={`grid grid-cols-[28px_32px_minmax(0,1fr)_56px] items-center gap-3 rounded-xl px-2 py-2 sm:grid-cols-[28px_32px_minmax(0,170px)_minmax(0,1fr)_56px] sm:gap-4 ${
                      isYou ? "bg-signal-wash/60" : ""
                    }`}
                  >
                    <span
                      className={`grid h-7 w-7 place-items-center rounded-full text-xs font-semibold tabular-nums ${
                        isYou ? "bg-signal text-white" : "bg-canvas text-text-muted"
                      }`}
                    >
                      {i + 1}
                    </span>
                    <BrandLogo name={row.name} domain={domains[row.name]} size="sm" />
                    <span className={`truncate text-sm ${isYou ? "font-semibold text-text" : "text-text"}`}>{labelFor(row.name)}</span>
                    <span className="col-span-4 col-start-2 h-2 overflow-hidden rounded-full bg-canvas sm:col-span-1 sm:col-start-auto">
                      <span
                        className={`block h-full rounded-full ${isYou ? "bg-signal" : "bg-text-faint/70"}`}
                        style={{ width: `${Math.min(100, row.pct)}%` }}
                      />
                    </span>
                    <span className="row-start-1 text-right text-sm font-semibold text-text tabular-nums sm:row-start-auto">{row.pct}%</span>
                  </li>
                );
              })}
            </ol>
          </div>

          {/* Brand mentions */}
          <div className={`${panelClass} p-4 sm:p-6`}>
            <Eyebrow>Brand mentions</Eyebrow>
            <div className="-mx-6 mt-4 overflow-x-auto px-6">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="bg-canvas/70 text-left text-xs text-text-muted">
                    <th className="rounded-l-lg px-3 py-2.5 font-medium">Brand</th>
                    <th className="px-3 py-2.5 font-medium">Mention rate</th>
                    <th className="px-3 py-2.5 font-medium">Sample size</th>
                    <th className="px-3 py-2.5 font-medium">Trend ({days}d)</th>
                    <th className="rounded-r-lg px-3 py-2.5 text-right font-medium">
                      <span className="sr-only">Change</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {mentionRows.map((row) => {
                    const isYou = row.name === brandName;
                    const prevRate = previous[row.name]?.rate;
                    const rateDelta = prevRate === undefined ? null : Math.round((row.rawRate - prevRate) * 10) / 10;
                    return (
                      <tr key={row.name} className="transition-colors hover:bg-canvas/50">
                        <td className="px-3 py-2.5">
                          <span className="flex items-center gap-3">
                            <BrandLogo name={row.name} domain={domains[row.name]} size="sm" />
                            <span className={isYou ? "font-semibold text-text" : "text-text"}>{labelFor(row.name)}</span>
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-medium text-text tabular-nums">{row.rawRate}%</td>
                        <td className="px-3 py-2.5 text-text-muted tabular-nums">{row.sampleSize}</td>
                        <td className="px-3 py-2.5">
                          <Sparkline
                            values={trendByName.get(row.name) ?? []}
                            fill={false}
                            stroke={isYou ? "var(--color-signal)" : "var(--color-text-faint)"}
                            strokeWidth={isYou ? 2 : 1.5}
                            className="h-7 w-32"
                          />
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <DeltaChip value={rateDelta} suffix="%" variant="text" />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mt-5 flex items-start gap-2.5 rounded-xl bg-canvas px-4 py-3 text-sm text-text">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-text-muted" />
              <span>
                Of all brand mentions in AI answers in this category, <span className="font-semibold">{yours?.pct ?? 0}%</span> are yours.
              </span>
            </div>
          </div>

          {metrics.opportunityPreview.length > 0 && (
            <div className={`${panelClass} p-4 sm:p-6`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Eyebrow>Where you&apos;re losing ground</Eyebrow>
                <Link href={`${base}/opportunities`} className="inline-flex items-center gap-1 text-[13px] font-medium text-text-muted hover:text-text">
                  View all opportunities
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="mt-4 divide-y divide-line">
                {metrics.opportunityPreview.map((o) => (
                  <div key={o.prompt_id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-chart-negative/10 text-chart-negative">
                      <TrendingDown className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-text">{o.prompt_text}</p>
                      <p className="mt-0.5 text-xs text-text-muted">
                        You <span className="font-medium text-text tabular-nums">{o.brand_mention_rate}%</span>
                        {o.top_competitor_name && (
                          <>
                            {" "}
                            · {o.top_competitor_name}{" "}
                            <span className="font-medium text-text tabular-nums">{o.top_competitor_rate ?? 0}%</span>
                          </>
                        )}
                      </p>
                    </div>
                    {o.gap !== null && (
                      <span className="shrink-0 text-xs font-semibold text-chart-negative tabular-nums">−{Math.abs(o.gap)} pts</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

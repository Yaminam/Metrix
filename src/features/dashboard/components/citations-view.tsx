"use client";

import { useState } from "react";
import Link from "next/link";
import { ExternalLink, TriangleAlert } from "lucide-react";
import { EmptyState } from "@/components/ui/app-kit";
import { ENGINE_META, type EngineId } from "@/config/engines";
import type { CitationsPageMetrics } from "@/lib/metrics/real-metrics";
import {
  BrandLogo,
  DeltaChip,
  Eyebrow,
  SelectMenu,
  Sparkline,
  panelClass,
  secondaryButtonClass,
} from "@/features/dashboard/components/metric-bits";
import { hostOf } from "@/lib/host";

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

const RECENT_STEP = 10;
const RECENT_MAX = 30;

export function CitationsView({
  orgId,
  projectId,
  brandName,
  domain,
  ownDomains,
  days,
  windowOptions,
  ownDomainDelta,
  metrics,
}: {
  orgId: string;
  projectId: string;
  brandName: string;
  domain: string | null;
  ownDomains: string[];
  days: number;
  windowOptions: number[];
  ownDomainDelta: number | null;
  metrics: CitationsPageMetrics;
}) {
  const [recentCount, setRecentCount] = useState(RECENT_STEP);
  const base = `/orgs/${orgId}/projects/${projectId}`;
  const own = new Set(ownDomains);
  const isOwn = (d: string) => own.has(hostOf(d) ?? "");
  const displayDomain = hostOf(domain) ?? "your own domain";

  // Daily own-domain share from the recent citation detail, for the hero sparkline.
  const byDay = new Map<string, { own: number; all: number }>();
  for (const d of metrics.detail) {
    const day = d.runAt.slice(0, 10);
    const agg = byDay.get(day) ?? { own: 0, all: 0 };
    agg.all++;
    if (isOwn(d.domain)) agg.own++;
    byDay.set(day, agg);
  }
  const ownTrend = Array.from(byDay.entries())
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([, v]) => (v.all ? (v.own / v.all) * 100 : 0));

  const top = metrics.leaderboard.slice(0, 10);
  const maxPct = Math.max(...metrics.leaderboard.map((c) => c.pct), 1);
  const recent = metrics.detail.slice(0, Math.min(recentCount, RECENT_MAX));
  const recentAvailable = Math.min(metrics.detail.length, RECENT_MAX);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl leading-tight font-bold tracking-tight text-text">Citations</h1>
          <p className="mt-1 text-sm text-text-muted">Every source AI engines cited when discussing this brand - last {days} days.</p>
        </div>
        <Link href={`${base}/engines`} className={secondaryButtonClass}>
          Manage engines
        </Link>
      </div>

      {!metrics.hasData ? (
        <div className={`${panelClass} p-4 sm:p-6`}>
          <EmptyState title="No checks have run yet" description="Run checks from the Overview page to start tracking citations." />
        </div>
      ) : metrics.leaderboard.length === 0 ? (
        <div className={`${panelClass} p-4 sm:p-6`}>
          <div className="flex items-start gap-2.5 rounded-xl bg-amber-wash px-4 py-3 text-sm text-amber">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              No citations found yet. Only some engines return source links for their answers - Perplexity is the most reliable for
              this.{" "}
              <Link href={`${base}/engines`} className="font-medium underline">
                Enable Perplexity
              </Link>{" "}
              to start tracking citations.
            </span>
          </div>
        </div>
      ) : (
        <>
          {metrics.ownDomainPct !== null && (
            <div className={`${panelClass} relative overflow-hidden p-4 sm:p-6`}>
              <div className="flex flex-wrap items-center justify-between gap-4 sm:gap-6">
                <div className="min-w-0">
                  <Eyebrow>Your domain&apos;s share of citations</Eyebrow>
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                    <p className="font-display text-5xl leading-none font-bold tracking-tight text-text tabular-nums">{metrics.ownDomainPct}%</p>
                    <div className="space-y-1">
                      <DeltaChip value={ownDomainDelta} suffix=" pts" />
                      <p className="text-[13px] text-text-muted">
                        of all citations point to <span className="font-medium text-text">{displayDomain}</span>
                      </p>
                    </div>
                  </div>
                  {metrics.ownDomainPct < 15 && (
                    <p className="mt-4 text-[13px] text-text-muted">
                      Consider building more authoritative content and backlinks so AI engines cite you directly more often.
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-4">
                  <Sparkline values={ownTrend} className="hidden h-16 w-56 sm:block" />
                  <BrandLogo name={brandName} domain={hostOf(domain)} size="lg" />
                </div>
              </div>
            </div>
          )}

          <div className={`${panelClass} p-4 sm:p-6`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Eyebrow>Citation leaderboard</Eyebrow>
              <SelectMenu
                label={`Last ${days} days`}
                value={String(days)}
                options={windowOptions.map((d) => ({ value: String(d), label: `Last ${d} days`, href: `?days=${d}` }))}
              />
            </div>

            <ol className="mt-5 space-y-0.5">
              {top.map((c, i) => {
                const mine = isOwn(c.domain);
                return (
                  <li
                    key={c.domain}
                    className={`grid grid-cols-[28px_minmax(0,1fr)_56px] items-center gap-x-3 gap-y-1.5 rounded-lg px-2 py-1.5 sm:grid-cols-[28px_minmax(0,180px)_minmax(0,1fr)_56px] sm:gap-4 ${
                      mine ? "bg-canvas" : ""
                    }`}
                  >
                    <span
                      className={`grid h-6 w-7 place-items-center rounded-md text-xs font-medium tabular-nums ${
                        mine ? "bg-text text-paper" : "bg-canvas text-text-muted"
                      }`}
                    >
                      {i + 1}
                    </span>
                    <span className={`truncate text-sm ${mine ? "font-semibold text-text" : "text-text"}`}>{c.domain}</span>
                    <span className="col-span-3 col-start-1 h-2 overflow-hidden rounded-full bg-canvas sm:col-span-1 sm:col-start-auto">
                      <span
                        className={`block h-full rounded-full ${mine ? "bg-signal" : i === 0 ? "bg-text" : "bg-text-faint/70"}`}
                        style={{ width: `${(c.pct / maxPct) * 100}%` }}
                      />
                    </span>
                    <span className="row-start-1 text-right text-sm font-medium text-text tabular-nums sm:row-start-auto">{c.pct}%</span>
                  </li>
                );
              })}
            </ol>

            <div className="-mx-6 mt-6 overflow-x-auto border-t border-line px-6 pt-4">
              <table className="w-full min-w-[480px] text-sm">
                <thead>
                  <tr className="text-left text-xs text-text-muted">
                    <th className="w-12 px-2 pb-2 font-medium">#</th>
                    <th className="px-2 pb-2 font-medium">Source</th>
                    <th className="w-28 px-2 pb-2 font-medium">Citations</th>
                    <th className="w-20 px-2 pb-2 text-right font-medium">%</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line border-t border-line">
                  {metrics.leaderboard.map((c, i) => {
                    const mine = isOwn(c.domain);
                    return (
                      <tr key={c.domain} className={`transition-colors ${mine ? "bg-canvas" : "hover:bg-canvas/50"}`}>
                        <td className="px-2 py-2.5 text-xs text-text-muted tabular-nums">{i + 1}</td>
                        <td className="px-2 py-2.5">
                          <a
                            href={`https://${c.domain}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`group inline-flex items-center gap-2 ${mine ? "font-semibold text-text" : "text-text"}`}
                          >
                            {c.domain}
                            <ExternalLink className="h-3.5 w-3.5 text-text-faint transition-colors group-hover:text-text" />
                          </a>
                        </td>
                        <td className="px-2 py-2.5 text-text tabular-nums">{c.citations}</td>
                        <td className="px-2 py-2.5 text-right text-text-muted tabular-nums">{c.pct}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className={`${panelClass} p-4 sm:p-6`}>
            <Eyebrow>Recent citations</Eyebrow>
            {recent.length === 0 ? (
              <div className="mt-4">
                <EmptyState title="No recent citations" description="Citations from new checks will appear here." />
              </div>
            ) : (
              <>
                <div className="mt-3 divide-y divide-line">
                  {recent.map((d, i) => {
                    const meta = d.engineId in ENGINE_META ? ENGINE_META[d.engineId as EngineId] : null;
                    return (
                      <div key={`${d.checkId}-${i}`} className="flex items-start gap-3 py-3.5">
                        <span className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${isOwn(d.domain) ? "bg-chart-positive" : "bg-text"}`} />
                        <div className="min-w-0 flex-1">
                          <a
                            href={d.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group inline-flex max-w-full items-center gap-1.5 text-sm font-medium text-text"
                          >
                            <span className="truncate underline-offset-4 group-hover:underline">{d.title || d.domain}</span>
                            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-text-faint transition-colors group-hover:text-text" />
                          </a>
                          <p className="mt-0.5 truncate text-xs text-text-muted">
                            cited answering &ldquo;{d.promptText}&rdquo; - {meta?.label ?? d.engineId}
                          </p>
                        </div>
                        <span suppressHydrationWarning className="shrink-0 pt-0.5 text-xs text-text-faint tabular-nums">
                          {formatDateTime(d.runAt)}
                        </span>
                      </div>
                    );
                  })}
                </div>
                {recentAvailable > recent.length && (
                  <button
                    type="button"
                    onClick={() => setRecentCount((n) => n + RECENT_STEP)}
                    className="mt-2 text-[13px] font-medium text-text-muted underline-offset-4 hover:text-text hover:underline"
                  >
                    Show more ({recentAvailable - recent.length} more)
                  </button>
                )}
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}

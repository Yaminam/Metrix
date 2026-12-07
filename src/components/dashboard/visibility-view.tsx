"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  ArrowRight,
  BarChart3,
  Check,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  Hash,
  History,
  ListChecks,
  MoreHorizontal,
  Search,
} from "lucide-react";
import { EmptyState } from "@/components/ui";
import { LineChart } from "@/components/charts/line-chart";
import { EntityAvatar } from "@/components/ui/entity-avatar";
import { LogoMark } from "@/components/brand/logo";
import { EngineLogo } from "@/components/landing/engine-logo";
import type { VisibilityPageMetrics } from "@/lib/metrics/real-metrics";
import type { VisibilityComparison } from "@/lib/metrics/visibility-comparison";
import { ENGINE_META, type EngineId } from "@/lib/engines";
import { RunButton } from "@/components/dashboard/run-dialog";
import { RunHost } from "@/components/dashboard/run-host";
import { SentimentDot } from "@/components/dashboard/run-history-list";
import {
  DeltaChip,
  SelectMenu,
  Sparkline,
  menuContentClass,
  menuItemClass,
  panelClass,
} from "@/components/dashboard/metric-bits";

const SENTIMENT_COLORS = {
  positive: "var(--color-chart-positive)",
  neutral: "var(--color-chart-neutral)",
  negative: "var(--color-chart-negative)",
} as const;

// Used only for an engine without a brand colour token.
const LINE_FALLBACKS = ["#e0913a", "#d9467a", "#5c6bc0", "#43a047"];

function formatLastChecked(iso: string | null) {
  if (!iso) return "Never checked yet";
  const hours = Math.round((Date.now() - new Date(iso).getTime()) / 3_600_000);
  if (hours < 1) return "Checked just now";
  if (hours < 24) return `Checked ${hours}h ago`;
  return `Checked ${Math.round(hours / 24)}d ago`;
}

function round1(n: number) {
  return Math.round(n * 10) / 10;
}

/** Change between the first and second half of a series - steadier than last minus first. */
function halfDelta(values: number[]) {
  if (values.length < 2) return null;
  const mid = Math.floor(values.length / 2);
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.round(avg(values.slice(mid)) - avg(values.slice(0, mid)));
}

// ---------------------------------------------------------------------------
// Sample data for "Preview with sample data" (deterministic, no Date.now()).

const SAMPLE_DATES = Array.from({ length: 28 }, (_, i) => new Date(Date.UTC(2026, 7, 17 + i)).toISOString().slice(0, 10));
const wave = (base: number, amp: number, phase: number, drift: number) =>
  SAMPLE_DATES.map((_, i) => Math.max(0, Math.min(100, Math.round(base + amp * Math.sin(i / 2.3 + phase) + drift * i))));

const SAMPLE_ENGINES: { id: EngineId; label: string; values: number[]; visibility: number }[] = [
  { id: "perplexity", label: "Perplexity", values: wave(62, 14, 0.4, 0.5), visibility: 74 },
  { id: "chatgpt", label: "ChatGPT", values: wave(60, 12, 1.6, 0.45), visibility: 72 },
  { id: "gemini", label: "Gemini", values: wave(55, 16, 2.6, 0.35), visibility: 64 },
  { id: "grok", label: "Grok", values: wave(45, 18, 3.4, 0.2), visibility: 50 },
  { id: "claude", label: "Claude", values: wave(44, 10, 4.8, 0.15), visibility: 48 },
];

const SAMPLE_PROMPTS: [string, number, number, number][] = [
  ["How do the top athletic footwear brands compare on durability?", 76, 1.7, 38],
  ["What are the best sportswear and apparel brands available right now?", 70, 1.5, 35],
  ["What should I look for when buying basketball shoes?", 64, 1.5, 32],
  ["What are some good alternatives to well-known sportswear brands?", 64, 1.4, 32],
  ["What are the top 10 sportswear and apparel brands in 2026?", 60, 2.0, 30],
  ["What's the best athletic apparel brand for everyday gym workouts?", 58, 1.8, 29],
  ["What's the difference between the leading sportswear options?", 58, 1.4, 29],
  ["Are premium running shoes worth the higher price?", 56, 1.5, 28],
];

function sampleMetrics(): VisibilityPageMetrics {
  return {
    hasData: true,
    checksTotal: 500,
    resultsTotal: 500,
    visibilityScore: 62,
    avgPosition: 1.6,
    engineBreakdown: SAMPLE_ENGINES.map((e) => ({ id: e.id, label: e.label, visibility: e.visibility, mentions: e.visibility, sampleSize: 100 })),
    dates: SAMPLE_DATES,
    trendAll: SAMPLE_DATES.map((date, i) => ({
      date,
      value: Math.round(SAMPLE_ENGINES.reduce((sum, e) => sum + e.values[i], 0) / SAMPLE_ENGINES.length),
    })),
    trendByEngine: SAMPLE_ENGINES.map((e) => ({ id: e.id, label: e.label, color: "", values: e.values })),
    promptMetrics: SAMPLE_PROMPTS.map(([text, visibility, avgPosition, hits], i) => ({
      id: `sample-${i}`,
      text,
      visibility,
      avgPosition,
      sentiment: i === 7 ? "neutral" : "positive",
      hits,
      outOf: 50,
    })),
  } as VisibilityPageMetrics;
}

const SAMPLE_COMPARISON: VisibilityComparison = {
  current: { visibility: 61.6, avgPosition: 1.6, checks: 500, successful: 500 },
  previous: { visibility: 49.6, avgPosition: 2.0, checks: 480, successful: 470 },
  positionTrend: [2.3, 2.1, 2.2, 1.9, 2.0, 1.8, 1.7, 1.8, 1.6, 1.6],
  lastCheckedAt: null,
};

// ---------------------------------------------------------------------------

function MiniBars({ ratio }: { ratio: number }) {
  const heights = [30, 45, 60, 78, 100];
  return (
    <span aria-hidden className="flex h-11 shrink-0 items-end gap-1">
      {heights.map((h, i) => (
        <span
          key={h}
          className={`w-2.5 rounded-[3px] ${(i + 1) / heights.length <= ratio + 0.001 ? (i >= 3 ? "bg-text-muted" : "bg-text-faint") : "bg-line"}`}
          style={{ height: `${h}%` }}
        />
      ))}
    </span>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  chip,
  caption,
  aside,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  chip?: React.ReactNode;
  caption: string;
  aside?: React.ReactNode;
}) {
  return (
    <div className={`${panelClass} p-5`}>
      <p className="flex items-center gap-2.5 text-[11px] font-semibold tracking-[0.12em] text-text-muted uppercase">
        <span className="grid h-7 w-7 place-items-center rounded-lg border border-line text-text">
          <Icon className="h-3.5 w-3.5" />
        </span>
        {label}
      </p>
      <div className="mt-3 flex items-end justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <p className="text-[34px] leading-none font-bold tracking-tight whitespace-nowrap text-text tabular-nums">{value}</p>
          <div className="min-w-0 space-y-1">
            {chip}
            <p className="text-xs text-text-muted">{caption}</p>
          </div>
        </div>
        {aside}
      </div>
    </div>
  );
}

function PanelTitle({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-3">
        <Icon className="mt-0.5 h-5 w-5 shrink-0 text-text" />
        <div className="min-w-0">
          <h2 className="text-[17px] leading-tight font-semibold tracking-tight text-text">{title}</h2>
          {description && <p className="mt-1 text-[13px] text-text-muted">{description}</p>}
        </div>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

function LegendLine({ color, dashed, bold }: { color: string; dashed?: boolean; bold?: boolean }) {
  return (
    <svg width="22" height="6" aria-hidden className="shrink-0">
      <line
        x1="1"
        x2="21"
        y1="3"
        y2="3"
        stroke={color}
        strokeWidth={bold ? 2.5 : 1.75}
        strokeDasharray={dashed ? "4 3" : undefined}
        strokeLinecap="round"
      />
    </svg>
  );
}

function PromptMenu({ href, text, disabled }: { href: string; text: string; disabled: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger
        aria-label="Prompt actions"
        className="grid h-8 w-8 place-items-center rounded-lg text-text-muted transition-colors hover:bg-paper hover:text-text data-[state=open]:bg-paper"
      >
        <MoreHorizontal className="h-4 w-4" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={4} className={menuContentClass}>
          {disabled ? (
            <p className="px-2.5 py-2 text-xs text-text-faint">Sample prompt - no details</p>
          ) : (
            <DropdownMenu.Item asChild className={menuItemClass}>
              <Link href={href}>
                <ArrowRight className="h-3.5 w-3.5 text-text-faint" />
                View prompt details
              </Link>
            </DropdownMenu.Item>
          )}
          <DropdownMenu.Item
            className={menuItemClass}
            onSelect={(e) => {
              e.preventDefault();
              navigator.clipboard?.writeText(text).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              });
            }}
          >
            {copied ? <Check className="h-3.5 w-3.5 text-chart-positive" /> : <Copy className="h-3.5 w-3.5 text-text-faint" />}
            {copied ? "Copied" : "Copy prompt"}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function VisibilityView({
  orgId,
  projectId,
  brandName,
  domain,
  country,
  promptsCount,
  days,
  windowOptions,
  metrics: realMetrics,
  comparison: realComparison,
}: {
  orgId: string;
  projectId: string;
  brandName: string;
  domain: string | null;
  country: string | null;
  promptsCount: number;
  days: number;
  windowOptions: number[];
  metrics: VisibilityPageMetrics;
  comparison: VisibilityComparison;
}) {
  const [preview, setPreview] = useState(false);
  const [engineFilter, setEngineFilter] = useState<"all" | string>("all");
  const [promptSearch, setPromptSearch] = useState("");
  const [sortDesc, setSortDesc] = useState(true);
  const base = `/orgs/${orgId}/projects/${projectId}`;

  // Every display value reads from these, never from props directly, so the
  // real and sample modes can't get mixed.
  const metrics = useMemo(() => (preview ? sampleMetrics() : realMetrics), [preview, realMetrics]);
  const comparison = preview ? SAMPLE_COMPARISON : realComparison;
  const windowDays = preview ? 30 : days;

  const series = useMemo(() => {
    const all = [
      { id: "all", label: "All engines", color: "var(--color-text)", emphasize: true, dash: undefined as string | undefined, values: metrics.trendAll.map((p) => p.value) },
      ...metrics.trendByEngine.map((e, i) => {
        // Each engine in its own brand colour; "All engines" stays the heavy graphite line.
        const color = ENGINE_META[e.id]?.colorVar ?? LINE_FALLBACKS[i % LINE_FALLBACKS.length];
        return { id: e.id as string, label: e.label, color, emphasize: false, dash: undefined as string | undefined, values: e.values };
      }),
    ];
    if (engineFilter === "all") return all;
    return all.filter((s) => s.id === "all" || s.id === engineFilter);
  }, [metrics, engineFilter]);

  const sortedPrompts = useMemo(() => {
    const filtered = metrics.promptMetrics.filter((p) => p.text.toLowerCase().includes(promptSearch.toLowerCase()));
    return [...filtered].sort((a, b) => {
      const av = a.visibility ?? -1;
      const bv = b.visibility ?? -1;
      return sortDesc ? bv - av : av - bv;
    });
  }, [metrics.promptMetrics, promptSearch, sortDesc]);

  const rankedEngines = [...metrics.engineBreakdown].sort((a, b) => b.visibility - a.visibility);
  const deltaByEngine = new Map(metrics.trendByEngine.map((t) => [t.id, halfDelta(t.values)]));
  const { current, previous } = comparison;
  const visibilityDelta = current.visibility !== null && previous.visibility !== null ? round1(current.visibility - previous.visibility) : null;
  const positionDelta = current.avgPosition !== null && previous.avgPosition !== null ? round1(current.avgPosition - previous.avgPosition) : null;
  const coverage = metrics.checksTotal ? metrics.resultsTotal / metrics.checksTotal : 0;
  const shownVisibility = current.visibility ?? metrics.visibilityScore;
  const selectedEngineLabel = engineFilter === "all" ? "All engines" : (rankedEngines.find((e) => e.id === engineFilter)?.label ?? "All engines");

  return (
    <div className="space-y-5">
      {/* Brand header band */}
      <div className="relative overflow-hidden page-heading-panel">
        <LogoMark accent={false} className="pointer-events-none absolute -right-8 -bottom-16 hidden h-72 w-auto text-text/[0.045] sm:block" />
        <div className="relative flex flex-wrap items-center justify-between gap-4 sm:gap-6 px-4 sm:px-6 py-6 sm:px-8 sm:py-7">
          <div className="flex min-w-0 items-center gap-4">
            {domain ? (
              <span className="grid h-16 w-16 shrink-0 place-items-center surface-panel shadow-[0_10px_24px_-16px_rgba(29,29,31,0.4)]">
                {/* eslint-disable-next-line @next/next/no-img-element -- remote favicon, not worth next/image's overhead */}
                <img
                  src={`https://www.google.com/s2/favicons?sz=128&domain=${domain}`}
                  alt=""
                  width={40}
                  height={40}
                  className="rounded-md object-contain"
                  onError={(e) => {
                    (e.target as HTMLImageElement).style.visibility = "hidden";
                  }}
                />
              </span>
            ) : (
              <EntityAvatar name={brandName} size="xl" />
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-[28px] leading-tight font-bold tracking-tight text-text">{brandName}</h1>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-0.5 text-xs font-medium text-text-muted">
                  <span className="h-1.5 w-1.5 rounded-full bg-chart-positive" />
                  Active
                </span>
              </div>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-text-muted">
                {domain && (
                  <>
                    <span className="text-text">{domain}</span>
                    <span className="text-text-faint">·</span>
                  </>
                )}
                <span>
                  {promptsCount} tracked prompt{promptsCount === 1 ? "" : "s"}
                </span>
                {country && (
                  <>
                    <span className="text-text-faint">·</span>
                    <span>{country}</span>
                  </>
                )}
                <span className="text-text-faint">·</span>
                <span suppressHydrationWarning>{formatLastChecked(realComparison.lastCheckedAt)}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPreview((v) => !v)}
              className={`inline-flex h-10 items-center gap-2 rounded-xl border px-3.5 text-sm font-medium text-text transition-colors ${
                preview ? "border-text bg-paper" : "border-line bg-paper hover:bg-canvas"
              }`}
            >
              <ExternalLink className="h-4 w-4" />
              {preview ? "Previewing sample data" : "Preview with sample data"}
            </button>
            <Link
              href={`${base}/runs`}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-paper px-4 text-sm font-medium text-text shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors hover:bg-canvas"
            >
              <History className="h-4 w-4" />
              Run history
            </Link>
            <RunButton label="Run a check" />
          </div>
        </div>
      </div>

      <RunHost orgId={orgId} projectId={projectId} />

      {!metrics.hasData ? (
        <div className={`${panelClass} p-4 sm:p-6`}>
          <EmptyState
            title={metrics.checksTotal === 0 ? "No checks have run yet" : "No visibility data yet"}
            description={
              metrics.checksTotal === 0
                ? "Use Run a check to start tracking visibility, or preview the page with sample data."
                : `${metrics.checksTotal} check${metrics.checksTotal === 1 ? "" : "s"} ran, but we couldn't analyse the answers yet. That's on our side - try running a check again in a few minutes, or contact us if it keeps happening.`
            }
          />
        </div>
      ) : (
        <>
          {/* Headline metrics */}
          <div className="grid gap-4 lg:grid-cols-3">
            <StatCard
              icon={Eye}
              label="Overall visibility"
              value={shownVisibility !== null ? `${shownVisibility}%` : "-"}
              chip={<DeltaChip value={visibilityDelta} suffix=" pts" />}
              caption={visibilityDelta !== null ? `vs. previous ${windowDays} days` : "Share of answers mentioning you"}
              aside={<Sparkline values={metrics.trendAll.map((t) => t.value)} />}
            />
            <StatCard
              icon={Hash}
              label="Average position"
              value={metrics.avgPosition !== null ? metrics.avgPosition.toFixed(1) : "-"}
              chip={<DeltaChip value={positionDelta} suffix="" lowerIsBetter />}
              caption="lower is better"
              aside={<Sparkline values={comparison.positionTrend} invert />}
            />
            <StatCard
              icon={ListChecks}
              label="Checks analyzed"
              value={`${metrics.resultsTotal} / ${metrics.checksTotal}`}
              caption={`${Math.round(coverage * 100)}% successful`}
              aside={<MiniBars ratio={coverage} />}
            />
          </div>

          {/* Trend */}
          <div className={`${panelClass} p-5 sm:p-6`}>
            <PanelTitle icon={BarChart3} title="Visibility over time" description={`Track how often ${brandName} is mentioned across each AI engine.`}>
              <SelectMenu
                label={selectedEngineLabel}
                value={engineFilter}
                onSelect={setEngineFilter}
                options={[{ value: "all", label: "All engines" }, ...rankedEngines.map((e) => ({ value: e.id, label: e.label }))]}
              />
            </PanelTitle>

            {metrics.dates.length === 0 ? (
              <div className="mt-5">
                <EmptyState title="No trend yet" description="Run checks on more than one day to see a trend." />
              </div>
            ) : (
              <>
                <div className="mt-6">
                  <LineChart dates={metrics.dates} series={series} />
                </div>
                <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line pt-4">
                  {series.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setEngineFilter(s.id === "all" || engineFilter === s.id ? "all" : s.id)}
                      className={`flex items-center gap-2 text-[13px] transition-colors ${
                        s.id === "all" ? "font-medium text-text" : "text-text-muted hover:text-text"
                      }`}
                    >
                      <LegendLine color={s.color} dashed={Boolean(s.dash)} bold={s.emphasize} />
                      {s.id !== "all" && <EngineLogo id={s.id as EngineId} variant="brand" className="h-3.5 w-3.5 text-text" />}
                      {s.label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* By engine */}
          <div className={`${panelClass} p-5 sm:p-6`}>
            <PanelTitle icon={BarChart3} title="Visibility by AI engine" description={`Share of checks where ${brandName} is mentioned.`}>
              <Link href={`${base}/engines`} className="px-2 text-[13px] font-medium text-text-muted hover:text-text">
                Manage engines
              </Link>
              <SelectMenu
                label={`Last ${windowDays} days`}
                value={String(windowDays)}
                options={windowOptions.map((d) => ({ value: String(d), label: `Last ${d} days`, href: `?days=${d}` }))}
              />
            </PanelTitle>
            {rankedEngines.length === 0 ? (
              <div className="mt-4">
                <EmptyState title="No data yet" description="Enable an engine and run checks to see per-engine visibility." />
              </div>
            ) : (
              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {rankedEngines.map((e, i) => (
                  <div
                    key={e.id}
                    className="rounded-xl border border-line bg-paper px-4 py-3.5 transition-shadow hover:shadow-[0_6px_18px_-12px_rgba(29,29,31,0.35)]"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-2.5 text-sm font-medium text-text">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line bg-paper">
                          <EngineLogo id={e.id} variant="brand" className="h-4 w-4 text-text" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate">{e.label}</span>
                          <span className="block text-[11px] font-normal text-text-faint">Rank #{i + 1}</span>
                        </span>
                      </span>
                      <span className="text-lg font-bold tracking-tight text-text tabular-nums">{e.visibility}%</span>
                    </div>
                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-canvas">
                      <div className="h-full rounded-full bg-text" style={{ width: `${e.visibility}%` }} />
                    </div>
                    <div className="mt-2.5 flex items-center justify-between gap-3">
                      <span className="truncate text-xs text-text-muted">
                        {e.mentions} of {e.sampleSize} checks mentioned {brandName}
                      </span>
                      <DeltaChip value={deltaByEngine.get(e.id) ?? null} suffix=" pts" />
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-3 text-xs text-text-muted">
                      <span>{e.avgPosition !== null ? `Avg. position ${e.avgPosition.toFixed(1)}` : "No position data"}</span>
                      <SentimentDot sentiment={e.sentiment} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* By prompt */}
          <div className={`${panelClass} p-5 sm:p-6`}>
            <PanelTitle icon={FileText} title="Visibility by prompt" description={`Top prompts and how ${brandName} performs across AI engines.`}>
              <Link href={`${base}/prompts`} className="px-2 text-[13px] font-medium text-text-muted hover:text-text">
                Manage prompts
              </Link>
              <SelectMenu
                label={`Sort: ${sortDesc ? "High → Low" : "Low → High"}`}
                value={sortDesc ? "desc" : "asc"}
                onSelect={(v) => setSortDesc(v === "desc")}
                options={[
                  { value: "desc", label: "High → Low" },
                  { value: "asc", label: "Low → High" },
                ]}
              />
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-text-faint" />
                <input
                  type="text"
                  placeholder="Search prompts…"
                  value={promptSearch}
                  onChange={(e) => setPromptSearch(e.target.value)}
                  className="h-9 w-full rounded-xl border border-line bg-paper pr-3 pl-8 text-[13px] text-text placeholder:text-text-faint focus:border-text-faint focus:outline-none sm:w-56"
                />
              </div>
            </PanelTitle>

            {sortedPrompts.length === 0 ? (
              <div className="mt-4">
                <EmptyState title="No prompts match" description="Try a different search." />
              </div>
            ) : (
              <div className="-mx-5 mt-5 overflow-x-auto sm:-mx-6">
                <table className="w-full min-w-[820px] text-sm">
                  <thead>
                    <tr className="text-left text-xs text-text-muted">
                      <th className="w-12 py-2.5 pr-2 pl-5 font-medium sm:pl-6">#</th>
                      <th className="px-3 py-2.5 font-medium">Prompt</th>
                      <th className="w-44 px-3 py-2.5 font-medium">Visibility</th>
                      <th className="w-28 px-3 py-2.5 font-medium">Avg. position</th>
                      <th className="w-28 px-3 py-2.5 font-medium">Sentiment</th>
                      <th className="w-24 px-3 py-2.5 font-medium">Mentions</th>
                      <th className="w-12 py-2.5 pr-5 pl-2 sm:pr-6">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line border-t border-line">
                    {sortedPrompts.map((p, i) => (
                      <tr key={p.id} className="group transition-colors hover:bg-canvas/60">
                        <td className="py-2 pr-2 pl-5 sm:pl-6">
                          <span className="grid h-6 w-6 place-items-center rounded-md bg-canvas text-xs font-medium text-text-muted tabular-nums group-hover:bg-paper">
                            {i + 1}
                          </span>
                        </td>
                        <td className="max-w-0 px-3 py-2">
                          {preview ? (
                            <span className="block truncate text-text" title={p.text}>
                              {p.text}
                            </span>
                          ) : (
                            <Link
                              href={`${base}/prompts/${p.id}`}
                              className="block truncate text-text underline-offset-4 hover:underline"
                              title={p.text}
                            >
                              {p.text}
                            </Link>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          {p.visibility === null ? (
                            <span className="text-xs text-text-faint">No data</span>
                          ) : (
                            <div className="flex items-center gap-3">
                              <div className="h-1.5 w-24 overflow-hidden rounded-full bg-canvas group-hover:bg-line">
                                <div className="h-full rounded-full bg-text" style={{ width: `${p.visibility}%` }} />
                              </div>
                              <span className="w-9 text-[13px] font-medium text-text tabular-nums">{p.visibility}%</span>
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2 font-mono text-[13px] text-text-muted">{p.avgPosition !== null ? p.avgPosition.toFixed(1) : "-"}</td>
                        <td className="px-3 py-2">
                          {p.sentiment ? (
                            <span className="inline-flex items-center gap-1.5 text-[13px] text-text capitalize">
                              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: SENTIMENT_COLORS[p.sentiment] }} />
                              {p.sentiment}
                            </span>
                          ) : (
                            <span className="text-[13px] text-text-faint">-</span>
                          )}
                        </td>
                        <td className="px-3 py-2 font-mono text-[13px] whitespace-nowrap text-text-muted">
                          {p.hits} <span className="text-text-faint">/</span> {p.outOf}
                        </td>
                        <td className="py-2 pr-5 pl-2 text-right sm:pr-6">
                          <PromptMenu href={`${base}/prompts/${p.id}`} text={p.text} disabled={preview} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* Footer */}
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-t border-line pt-5 text-[13px]">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <span className="font-medium text-text">MentionIndex</span>
          <span className="text-text-faint">Be seen. Be considered.</span>
        </div>
        <p className="text-text-faint">Your brand. Through the lens of AI.</p>
      </div>
    </div>
  );
}

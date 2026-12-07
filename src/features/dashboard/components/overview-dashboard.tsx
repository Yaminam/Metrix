"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  CalendarDays,
  Hash,
  History,
  Lightbulb,
  ListChecks,
  ListOrdered,
  Lock,
  Minus,
  Quote,
  Search,
  Smile,
  Sparkles,
  Target,
  TrendingUp,
  TriangleAlert,
} from "lucide-react";
import { EmptyState } from "@/components/ui/app-kit";
import { LineChart } from "@/components/charts/line-chart";
import type { RealMetrics } from "@/lib/metrics/real-metrics";
import type { OverviewExtras, RecentRun } from "@/lib/metrics/overview-extras";
import { RunButton, openRunDialog } from "@/features/runs/components/run-dialog";
import { RunHost } from "@/features/runs/components/run-host";
import { RUN_EVENT_FINISHED, RUN_EVENT_STARTED } from "@/features/runs/components/run-types";
import { ENGINE_META, type EngineId } from "@/config/engines";
import { EngineLogo } from "@/components/brand/engine-logo";
import { EntityAvatar } from "@/components/ui/entity-avatar";
import { LogoMark } from "@/components/brand/logo";
import { FirstCheckLaunchpad } from "@/features/dashboard/components/first-check-launchpad";
import { ZeroVisibilityHero } from "@/features/dashboard/components/zero-visibility-hero";
import { ImprovementPlanCard } from "@/features/dashboard/components/improvement-plan-card";
import { buildImprovementPlan, type PromptEvidence } from "@/lib/metrics/improvement-plan";

type EngineTrend = { id: EngineId; label: string; color: string; values: number[] };
type EngineWidgetRow = {
  id: EngineId;
  label: string;
  colorVar: string;
  model: string;
  enabled: boolean;
  locked: boolean;
  visibility: number | null;
};

function formatLastChecked(iso: string | null) {
  if (!iso) return "Never checked";
  const hours = Math.round((Date.now() - new Date(iso).getTime()) / 3_600_000);
  if (hours < 1) return "Checked just now";
  if (hours < 24) return `Checked ${hours}h ago`;
  return `Checked ${Math.round(hours / 24)}d ago`;
}

// UTC so server and client render the same string (no hydration mismatch).
function formatShortDate(iso: string) {
  const date = iso.length === 10 ? new Date(`${iso}T00:00:00Z`) : new Date(iso);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

const panel = "surface-panel";
const engineColor = (id: EngineId, fallback?: string) => ENGINE_META[id]?.colorVar ?? fallback ?? "var(--color-text-faint)";
const SENTIMENT = {
  positive: "var(--color-chart-positive)",
  neutral: "var(--color-chart-neutral)",
  negative: "var(--color-chart-negative)",
} as const;
const COMPETITOR_SHADES = [
  "color-mix(in srgb, var(--color-text) 55%, transparent)",
  "color-mix(in srgb, var(--color-text) 40%, transparent)",
  "color-mix(in srgb, var(--color-text) 28%, transparent)",
  "color-mix(in srgb, var(--color-text) 18%, transparent)",
];

function PanelTitle({
  icon: Icon,
  title,
  description,
  href,
  hrefLabel = "View all",
  children,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  href?: string;
  hrefLabel?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold tracking-tight text-text">
          {Icon && (
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-signal-wash text-signal-strong">
              <Icon className="h-3.5 w-3.5" />
            </span>
          )}
          {title}
        </h2>
        {description && <p className="mt-1 text-[13px] text-text-muted">{description}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {children}
        {href && (
          <Link href={href} className="group inline-flex items-center gap-1 text-[13px] font-medium text-text-muted transition-colors hover:text-signal-strong">
            {hrefLabel}
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </Link>
        )}
      </div>
    </div>
  );
}

/** Change in points, as a coloured pill. `invert` for metrics where lower is better (position). */
function DeltaPill({ value, suffix = " pts", invert = false, size = "sm" }: { value: number | null; suffix?: string; invert?: boolean; size?: "sm" | "md" }) {
  if (value === null) return null;
  const flat = Math.abs(value) < 0.05;
  const good = invert ? value < 0 : value > 0;
  const Icon = flat ? Minus : value > 0 ? ArrowUpRight : ArrowDownRight;
  // Gains wear the brand orange (the identity sheet's "+12 pp" pill); losses are rose.
  const tone = flat ? "bg-canvas text-text-muted" : good ? "bg-signal-wash text-signal-strong" : "bg-chart-negative/10 text-chart-negative";
  return (
    <span className={`inline-flex items-center gap-0.5 rounded-full font-semibold tabular-nums ${tone} ${size === "md" ? "px-2.5 py-1 text-[13px]" : "px-2 py-0.5 text-[11.5px]"}`}>
      <Icon className={size === "md" ? "h-3.5 w-3.5" : "h-3 w-3"} />
      {flat ? "0" : `${value > 0 ? "+" : ""}${Math.round(value * 10) / 10}`}
      {suffix}
    </span>
  );
}

/** Soft area sparkline; values 0-100. */
function Sparkline({ values, id, className = "h-16 w-full" }: { values: number[]; id: string; className?: string }) {
  if (values.length < 2) return null;
  const max = Math.max(...values, 10);
  const min = Math.min(...values, 0);
  const y = (v: number) => 36 - ((v - min) / (max - min || 1)) * 32;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 100},${y(v)}`);
  return (
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden className={className}>
      <defs>
        <linearGradient id={`spark-${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" style={{ stopColor: "var(--color-signal)", stopOpacity: 0.32 }} />
          <stop offset="100%" style={{ stopColor: "var(--color-signal)", stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      <path d={`M0,40 L${pts.join(" L")} L100,40 Z`} fill={`url(#spark-${id})`} />
      <path d={`M${pts.join(" L")}`} fill="none" stroke="var(--color-signal-strong)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Ring gauge for the headline visibility. */
function Gauge({ value }: { value: number }) {
  const r = 44;
  const c = 2 * Math.PI * r;
  const len = (Math.max(0, Math.min(100, value)) / 100) * c;
  return (
    <svg viewBox="0 0 100 100" className="h-28 w-28 -rotate-90 sm:h-32 sm:w-32" aria-hidden>
      <defs>
        <linearGradient id="gauge-stroke" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0%" style={{ stopColor: "var(--color-signal-strong)" }} />
          <stop offset="100%" style={{ stopColor: "var(--color-signal)" }} />
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r={r} fill="none" stroke="color-mix(in srgb, var(--color-signal) 12%, transparent)" strokeWidth="8" />
      <circle
        cx="50"
        cy="50"
        r={r}
        fill="none"
        stroke="url(#gauge-stroke)"
        strokeWidth="8"
        strokeLinecap="round"
        strokeDasharray={`${len} ${c - len}`}
        className="transition-[stroke-dasharray] duration-1000 ease-out"
      />
    </svg>
  );
}

function KpiTile({
  icon: Icon,
  label,
  value,
  unit,
  extra,
  children,
  href,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: React.ReactNode;
  unit?: string;
  extra?: React.ReactNode;
  children?: React.ReactNode;
  href?: string;
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-[12px] font-medium text-text-muted">
          <Icon className="h-3.5 w-3.5 text-text-faint" />
          {label}
        </p>
        {extra}
      </div>
      <p className="mt-3 flex items-baseline gap-1 font-display text-[32px] leading-none font-extrabold tracking-[-0.04em] text-text tabular-nums">
        {value}
        {unit && <span className="text-[15px] font-semibold text-text-muted">{unit}</span>}
      </p>
      {children && <div className="mt-auto pt-4">{children}</div>}
    </>
  );
  const cls = `${panel} group flex min-h-[148px] flex-col p-4 transition-[transform,box-shadow] duration-200 sm:p-5`;
  return href ? (
    <Link href={href} className={`${cls} hover:-translate-y-0.5 hover:border-signal/30 hover:shadow-[0_18px_40px_-28px_rgba(240,90,54,0.45)]`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** Tone of a "what changed" line, from its wording (see describeChanges in lib/runs/changes.ts). */
function changeTone(line: string, brandName: string): "up" | "down" | "neutral" {
  if (/^Visibility rose|^Now mentioned|^New sources/.test(line)) return "up";
  if (/^Visibility fell|^No longer mentioned|^Sources no longer/.test(line)) return "down";
  if (/now appears in/.test(line) && !line.startsWith(brandName)) return "down";
  if (/dropped to/.test(line) && !line.startsWith(brandName)) return "up";
  const pos = /^Average position moved from #([\d.]+) to #([\d.]+)/.exec(line);
  if (pos) return Number(pos[2]) < Number(pos[1]) ? "up" : "down";
  return "neutral";
}

function RunDot({ status }: { status: RecentRun["status"] }) {
  const cls = status === "completed" ? "bg-chart-positive" : status === "partial" ? "bg-amber" : "bg-red";
  return <span className={`relative z-10 h-2.5 w-2.5 shrink-0 rounded-full ring-4 ring-paper ${cls}`} />;
}

export function OverviewDashboard({
  orgId,
  projectId,
  brandName,
  domain,
  country,
  plan,
  promptsCount,
  metrics,
  dates,
  trendByEngine,
  trendAll,
  extras,
  trialDaysLeft,
  engineWidgetRows,
  maxEngines,
  competitorCount,
  evaluations30d,
  hasActiveRun = false,
  sinceLastRun = null,
  questions = [],
  promptEvidence = {},
}: {
  orgId: string;
  projectId: string;
  brandName: string;
  domain: string | null;
  country: string;
  plan: string;
  promptsCount: number;
  metrics: RealMetrics;
  dates: string[];
  trendByEngine: EngineTrend[];
  trendAll: { date: string; value: number }[];
  extras: OverviewExtras;
  trialDaysLeft: number | null;
  engineWidgetRows: EngineWidgetRow[];
  maxEngines: number;
  competitorCount: number;
  evaluations30d: number;
  /** A run for this brand is queued or running (e.g. the first run started when onboarding finished). */
  hasActiveRun?: boolean;
  /** Changes found by the latest run versus the previous comparable one. */
  sinceLastRun?: { at: string; lines: string[] } | null;
  /** A few of the brand's prompts, previewed on the first-check screen. */
  questions?: string[];
  /** What the assistants said for the weakest questions, so advice can name rivals and sources. */
  promptEvidence?: Record<string, PromptEvidence>;
}) {
  const [promptSearch, setPromptSearch] = useState("");
  const [runActive, setRunActive] = useState(hasActiveRun);
  const [chartMode, setChartMode] = useState<"total" | "byLlm">("byLlm");
  useEffect(() => {
    const onStarted = () => setRunActive(true);
    const onFinished = () => setRunActive(false);
    window.addEventListener(RUN_EVENT_STARTED, onStarted);
    window.addEventListener(RUN_EVENT_FINISHED, onFinished);
    return () => {
      window.removeEventListener(RUN_EVENT_STARTED, onStarted);
      window.removeEventListener(RUN_EVENT_FINISHED, onFinished);
    };
  }, []);
  const base = `/orgs/${orgId}/projects/${projectId}`;

  const visibility = metrics.visibilityScore;
  const sovPct = metrics.shareOfVoice.find((s) => s.name === brandName)?.pct ?? null;
  const rank = metrics.mentionedTotal === 0 ? null : (() => {
    // No rank until the brand actually appears in an answer.
    const idx = metrics.shareOfVoice.findIndex((s) => s.name === brandName);
    return idx === -1 ? null : idx + 1;
  })();
  const sentimentTotal = (metrics.positivePct ?? 0) + (metrics.neutralPct ?? 0) + (metrics.negativePct ?? 0);
  const dominant =
    metrics.positivePct === null || sentimentTotal === 0
      ? null
      : (
          [
            { key: "positive", label: "Positive", pct: metrics.positivePct ?? 0 },
            { key: "neutral", label: "Neutral", pct: metrics.neutralPct ?? 0 },
            { key: "negative", label: "Negative", pct: metrics.negativePct ?? 0 },
          ] as const
        ).reduce((a, b) => (b.pct > a.pct ? b : a));

  const trendValues = trendAll.map((t) => t.value);
  const periodDelta = trendValues.length > 1 ? trendValues[trendValues.length - 1] - trendValues[0] : null;
  const deltaByEngine = new Map(trendByEngine.map((t) => [t.id, t.values.length > 1 ? t.values[t.values.length - 1] - t.values[0] : null]));
  const platformRows = [...engineWidgetRows].sort((a, b) => {
    const tier = (r: EngineWidgetRow) => (r.locked ? 2 : r.enabled ? 0 : 1);
    return tier(a) - tier(b) || (b.visibility ?? -1) - (a.visibility ?? -1);
  });
  const trackedEngines = engineWidgetRows.filter((e) => e.enabled && !e.locked);
  const sov = metrics.shareOfVoice.slice(0, 5);
  const citations = metrics.citationLeaderboard.slice(0, 5);
  const maxCitationPct = Math.max(...citations.map((c) => c.pct), 1);
  const opportunities = [...metrics.promptMetrics]
    .filter((p) => p.visibility !== null)
    .sort((a, b) => (a.visibility ?? 0) - (b.visibility ?? 0))
    .slice(0, 5);
  const filteredPrompts = metrics.promptMetrics.filter((p) => p.text.toLowerCase().includes(promptSearch.toLowerCase()));
  const runs = extras.recentRuns;
  // Checks ran and were analysed, but no answer names the brand: show the baseline story instead of empty tiles.
  const zeroVisibility = metrics.hasData && visibility === 0;
  const improvementPlan = buildImprovementPlan({ brandName, domain, metrics, competitorCount, evidence: promptEvidence });

  return (
    <div className="space-y-5">
      {/* Brand header */}
      <header className="page-heading-panel relative overflow-hidden">
        <LogoMark className="pointer-events-none absolute -right-8 -bottom-24 hidden h-64 w-auto text-signal/[0.07] sm:block" />
        <div className="relative flex flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-7 sm:py-6">
          <div className="flex min-w-0 items-center gap-4">
            {domain ? (
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border border-line bg-paper shadow-[0_10px_24px_-16px_rgba(23,26,31,0.45)]">
                {/* eslint-disable-next-line @next/next/no-img-element -- remote favicon, not worth next/image's overhead */}
                <img
                  src={`https://www.google.com/s2/favicons?sz=128&domain=${domain}`}
                  alt=""
                  width={34}
                  height={34}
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
              <h1 className="font-display truncate text-[26px] leading-tight font-extrabold tracking-[-0.035em] text-text sm:text-[30px]">{brandName}</h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[12.5px] text-text-muted">
                {domain && <span className="rounded-full border border-line bg-paper/70 px-2.5 py-0.5 text-text">{domain}</span>}
                <span className="rounded-full border border-line bg-paper/70 px-2.5 py-0.5">{country}</span>
                <span className="rounded-full border border-line bg-paper/70 px-2.5 py-0.5">
                  {promptsCount} prompt{promptsCount === 1 ? "" : "s"}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper/70 px-2.5 py-0.5" suppressHydrationWarning>
                  <span className={`h-1.5 w-1.5 rounded-full ${extras.lastCheckedAt ? "bg-chart-positive" : "bg-text-faint"}`} />
                  {formatLastChecked(extras.lastCheckedAt)}
                </span>
                {trialDaysLeft !== null && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-wash px-2.5 py-0.5 font-medium text-amber">
                    <Sparkles className="h-3 w-3" />
                    Trial · {trialDaysLeft}d left
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`${base}/runs`}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-paper px-4 text-sm font-medium text-text transition-colors hover:bg-canvas"
            >
              <History className="h-4 w-4" />
              Run history
            </Link>
            <RunButton label="Run a check" />
          </div>
        </div>
      </header>

      <RunHost orgId={orgId} projectId={projectId} />

      {metrics.checksTotal === 0 ? (
        <FirstCheckLaunchpad
          brandName={brandName}
          promptsCount={promptsCount}
          engines={engineWidgetRows}
          maxEngines={maxEngines}
          competitorCount={competitorCount}
          base={base}
          isRunning={runActive}
          onRun={openRunDialog}
          questions={questions}
        />
      ) : (
        <>
          {!metrics.hasData && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber/30 bg-amber-wash px-4 py-3 text-sm text-text">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber" />
              <span>
                {metrics.checksTotal} check{metrics.checksTotal === 1 ? "" : "s"} ran, but we couldn&apos;t analyse the answers yet. That&apos;s a problem
                on our side, not something you set up wrong. Try again in a few minutes, and if it keeps happening,{" "}
                <Link href="/contact" className="font-medium underline underline-offset-4">
                  tell us
                </Link>
                .
              </span>
            </div>
          )}

          {zeroVisibility ? (
            <ZeroVisibilityHero brandName={brandName} base={base} metrics={metrics} engines={trackedEngines} competitorCount={competitorCount} />
          ) : (
          /* Hero: headline visibility + four supporting numbers */
          <section className="grid gap-4 lg:grid-cols-12">
            <div
              className={`${panel} hero-glow relative overflow-hidden p-5 sm:p-6 lg:col-span-5`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="inline-flex items-center gap-2 rounded-full border border-signal/20 bg-paper/70 px-2.5 py-1 text-[11px] font-semibold tracking-[0.12em] text-signal-strong uppercase backdrop-blur">
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-signal opacity-60" />
                      <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-signal" />
                    </span>
                    AI visibility
                  </p>
                  <p className="mt-4 flex items-baseline gap-1 font-display text-[68px] leading-none font-extrabold tracking-[-0.055em] text-text tabular-nums sm:text-[80px]">
                    {visibility !== null ? Math.round(visibility) : "–"}
                    {visibility !== null && <span className="font-display text-[28px] font-semibold tracking-tight text-text-muted">%</span>}
                  </p>
                  <p className="mt-2 max-w-[26ch] text-[13.5px] leading-snug text-text-muted">
                    of AI answers mention <span className="font-semibold text-text">{brandName}</span>
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <DeltaPill value={periodDelta} size="md" />
                    {dates.length > 1 && (
                      <span className="text-[12px] text-text-faint">
                        since {formatShortDate(dates[0])}
                      </span>
                    )}
                  </div>
                </div>
                {visibility !== null && (
                  <div className="relative hidden shrink-0 sm:block">
                    <Gauge value={visibility} />
                    <span className="absolute inset-0 grid place-items-center text-center">
                      <span>
                        <span className="block text-[11px] font-medium text-text-faint">Rank</span>
                        <span className="block font-display text-2xl font-extrabold tracking-[-0.03em] text-text tabular-nums">{rank !== null ? `#${rank}` : "–"}</span>
                      </span>
                    </span>
                  </div>
                )}
              </div>
              <div className="mt-5 -mx-1">
                <Sparkline values={trendValues} id="hero" className="h-20 w-full" />
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-3 text-[12px] text-text-muted">
                <span>
                  <span className="font-semibold text-text tabular-nums">{evaluations30d.toLocaleString("en-IN")}</span> answers analysed · last 30 days
                </span>
                <Link href={`${base}/visibility`} className="group inline-flex items-center gap-1 font-medium hover:text-signal-strong">
                  Details
                  <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                </Link>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
              <KpiTile
                icon={Target}
                label="Share of voice"
                value={sovPct !== null ? sovPct : "–"}
                unit={sovPct !== null ? "%" : undefined}
                href={`${base}/share-of-voice`}
                extra={
                  rank !== null ? (
                    <span className="rounded-full bg-signal-wash px-2 py-0.5 text-[11.5px] font-semibold text-signal-strong tabular-nums">
                      #{rank} of {metrics.shareOfVoice.length}
                    </span>
                  ) : undefined
                }
              >
                {sov.length > 0 ? (
                  <div className="flex h-2 overflow-hidden rounded-full bg-canvas" title={sov.map((s) => `${s.name} ${s.pct}%`).join(" · ")}>
                    {sov.map((s, i) => {
                      const isBrand = s.name === brandName;
                      const ci = sov.slice(0, i).filter((r) => r.name !== brandName).length;
                      return <span key={s.name} style={{ width: `${s.pct}%`, backgroundColor: isBrand ? "var(--color-signal)" : COMPETITOR_SHADES[ci] ?? COMPETITOR_SHADES[3] }} />;
                    })}
                  </div>
                ) : (
                  <p className="text-[12px] text-text-faint">Add competitors to compare.</p>
                )}
                <p className="mt-2 text-[12px] text-text-muted">Your share of all brand mentions</p>
              </KpiTile>

              <KpiTile
                icon={Hash}
                label="Average position"
                value={metrics.avgPosition !== null ? `#${metrics.avgPosition.toFixed(1)}` : "–"}
                href={`${base}/ranking`}
              >
                <div className="flex items-center justify-between text-[12px]">
                  <span className="text-text-muted">Named in the top 3</span>
                  <span className="font-semibold text-text tabular-nums">{extras.top3Rate !== null ? `${extras.top3Rate}%` : "–"}</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-canvas">
                  <div className="h-full rounded-full bg-signal transition-[width] duration-700" style={{ width: `${extras.top3Rate ?? 0}%` }} />
                </div>
              </KpiTile>

              <KpiTile icon={Smile} label="Sentiment" value={dominant ? dominant.label : "–"} extra={dominant ? <span className="text-[12px] font-semibold text-text-muted tabular-nums">{dominant.pct}%</span> : undefined}>
                {dominant ? (
                  <>
                    <div className="flex h-2 gap-0.5 overflow-hidden rounded-full">
                      {(["positive", "neutral", "negative"] as const).map((k) => {
                        const pct = (k === "positive" ? metrics.positivePct : k === "neutral" ? metrics.neutralPct : metrics.negativePct) ?? 0;
                        return pct > 0 ? <span key={k} className="h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${pct}%`, backgroundColor: SENTIMENT[k] }} /> : null;
                      })}
                    </div>
                    <p className="mt-2 flex gap-3 text-[11.5px] text-text-muted tabular-nums">
                      <span>{metrics.positivePct ?? 0}% positive</span>
                      <span>{metrics.neutralPct ?? 0}% neutral</span>
                      <span>{metrics.negativePct ?? 0}% negative</span>
                    </p>
                  </>
                ) : (
                  <p className="text-[12px] text-text-faint">Appears once AI answers mention you.</p>
                )}
              </KpiTile>

              <KpiTile
                icon={CalendarClock}
                label="Coverage"
                value={promptsCount}
                unit={`prompt${promptsCount === 1 ? "" : "s"}`}
                href={`${base}/prompts`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex -space-x-1.5">
                    {trackedEngines.map((e) => (
                      <span key={e.id} title={e.label} className="grid h-7 w-7 place-items-center rounded-full border-2 border-paper bg-canvas">
                        <EngineLogo id={e.id} variant="brand" className="h-3.5 w-3.5 text-text" />
                      </span>
                    ))}
                  </div>
                  <span className="text-[12px] text-text-muted">
                    {trackedEngines.length} engine{trackedEngines.length === 1 ? "" : "s"}
                  </span>
                </div>
              </KpiTile>
            </div>
          </section>
          )}

          {/* What changed since the previous check */}
          {sinceLastRun && (
            <section className={`${panel} p-4 sm:p-5`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-[14px] font-semibold text-text">
                  <span className="grid h-7 w-7 place-items-center rounded-lg bg-signal-wash text-signal-strong">
                    <Sparkles className="h-3.5 w-3.5" />
                  </span>
                  What changed since the previous check
                </p>
                <span className="text-[12px] text-text-faint" suppressHydrationWarning>
                  {new Date(sinceLastRun.at).toLocaleDateString()}
                </span>
              </div>
              {sinceLastRun.lines.length ? (
                <ul className="mt-3 flex flex-wrap gap-2">
                  {sinceLastRun.lines.slice(0, 8).map((line) => {
                    const tone = changeTone(line, brandName);
                    const Icon = tone === "up" ? ArrowUpRight : tone === "down" ? ArrowDownRight : Minus;
                    const cls =
                      tone === "up"
                        ? "border-signal/25 bg-signal-wash/70 text-text"
                        : tone === "down"
                          ? "border-chart-negative/25 bg-chart-negative/8 text-text"
                          : "border-line bg-canvas text-text";
                    const iconCls = tone === "up" ? "text-signal-strong" : tone === "down" ? "text-chart-negative" : "text-text-faint";
                    return (
                      <li key={line} className={`inline-flex max-w-full items-start gap-1.5 rounded-xl border px-3 py-1.5 text-[13px] leading-snug ${cls}`}>
                        <Icon className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${iconCls}`} />
                        <span className="min-w-0">{line}</span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="mt-2 text-[13px] text-text-muted">Nothing moved: visibility, prompts, competitors and sources are all the same as last time.</p>
              )}
            </section>
          )}

          {improvementPlan && <ImprovementPlanCard plan={improvementPlan} base={base} />}

          {!zeroVisibility && (
          <>
          {/* Trend + engine leaderboard */}
          <section className={`${panel} p-5 sm:p-6`}>
            <PanelTitle icon={TrendingUp} title="Visibility over time" description="How often each AI engine mentions you, day by day.">
              <div className="inline-flex rounded-xl border border-line bg-canvas p-0.5">
                {(["total", "byLlm"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setChartMode(mode)}
                    className={`rounded-[10px] px-3 py-1.5 text-[13px] font-medium transition-colors ${
                      chartMode === mode ? "bg-paper text-text shadow-[0_1px_2px_rgba(0,0,0,0.06)]" : "text-text-muted hover:text-text"
                    }`}
                  >
                    {mode === "total" ? "All engines" : "By engine"}
                  </button>
                ))}
              </div>
              {dates.length > 0 && (
                <span className="inline-flex h-9 items-center gap-2 rounded-xl border border-line bg-paper px-3 text-[13px] text-text-muted">
                  <CalendarDays className="h-4 w-4 text-text-faint" />
                  {formatShortDate(dates[0])} – {formatShortDate(dates[dates.length - 1])}
                </span>
              )}
            </PanelTitle>
            <div className="mt-5">
              {dates.length === 0 ? (
                <EmptyState title="No trend yet" description="Run a check to start building this brand's visibility trend.">
                  <RunButton variant="link" label="Run a check" />
                </EmptyState>
              ) : (
                <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
                  <div className="min-w-0">
                    {chartMode === "total" ? (
                      <LineChart dates={dates} series={[{ id: "all", label: "All engines", color: "var(--color-signal-strong)", values: trendValues, emphasize: true }]} />
                    ) : (
                      <LineChart dates={dates} series={trendByEngine.map((e) => ({ id: e.id, label: e.label, color: engineColor(e.id, e.color), values: e.values }))} />
                    )}
                  </div>
                  <ul className="space-y-2 self-start lg:border-l lg:border-line lg:pl-6">
                    {platformRows.map((e, i) => (
                      <li key={e.id} className="rounded-xl px-2 py-2 transition-colors hover:bg-canvas">
                        <div className="flex items-center gap-2.5">
                          <span className="w-4 text-[11px] font-medium text-text-faint tabular-nums">{e.enabled && !e.locked ? i + 1 : ""}</span>
                          <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-line bg-paper ${e.locked ? "opacity-50" : ""}`}>
                            <EngineLogo id={e.id} variant="brand" className="h-3.5 w-3.5 text-text" />
                          </span>
                          <span className={`min-w-0 flex-1 truncate text-[13.5px] ${e.locked ? "text-text-faint" : "font-medium text-text"}`}>{e.label}</span>
                          {e.locked ? (
                            <Link href={`/orgs/${orgId}/billing`} className="inline-flex items-center gap-1 text-[12px] text-text-faint hover:text-text">
                              <Lock className="h-3 w-3" />
                              Upgrade
                            </Link>
                          ) : !e.enabled ? (
                            <Link href={`${base}/engines`} className="text-[12px] font-medium text-text-muted hover:text-signal-strong">
                              Enable
                            </Link>
                          ) : (
                            <>
                              <span className="text-[13.5px] font-semibold text-text tabular-nums">{e.visibility !== null ? `${e.visibility}%` : "–"}</span>
                              <DeltaPill value={deltaByEngine.get(e.id) ?? null} />
                            </>
                          )}
                        </div>
                        {e.enabled && !e.locked && (
                          <div className="mt-1.5 ml-[62px] h-1.5 overflow-hidden rounded-full bg-canvas">
                            <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${e.visibility ?? 0}%`, backgroundColor: engineColor(e.id) }} />
                          </div>
                        )}
                      </li>
                    ))}
                    <li className="px-2 pt-1 text-[12px] text-text-faint">
                      Your {plan} plan tracks up to {maxEngines} engine{maxEngines === 1 ? "" : "s"}.
                    </li>
                  </ul>
                </div>
              )}
            </div>
          </section>

          {/* Competition · sources · positions */}
          <section className="grid gap-4 lg:grid-cols-3">
            <div className={`${panel} p-5`}>
              <PanelTitle icon={Target} title="Share of voice" href={`${base}/share-of-voice`} />
              <div className="mt-4">
                {competitorCount === 0 ? (
                  <EmptyState title="No competitors yet" description="Add competitors to see who AI recommends instead of you.">
                    <Link href={`${base}/competitors`} className="text-sm font-medium text-signal-strong underline-offset-4 hover:underline">
                      Add competitors
                    </Link>
                  </EmptyState>
                ) : !metrics.hasData ? (
                  <EmptyState title="No data yet" description="Run checks to see how you compare." />
                ) : (
                  <ol className="space-y-3">
                    {sov.map((row, i) => {
                      const isBrand = row.name === brandName;
                      const ci = sov.slice(0, i).filter((r) => r.name !== brandName).length;
                      return (
                        <li key={row.name} className={isBrand ? "-mx-2 rounded-xl bg-signal-wash px-2 py-1.5" : ""}>
                          <div className="mb-1.5 flex items-center justify-between gap-3 text-[13.5px]">
                            <span className="flex min-w-0 items-center gap-2">
                              <span className="w-4 text-[11px] font-medium text-text-faint tabular-nums">{i + 1}</span>
                              <span className={`truncate ${isBrand ? "font-semibold text-text" : "text-text-muted"}`}>{isBrand ? `${row.name} (you)` : row.name}</span>
                            </span>
                            <span className="font-semibold text-text tabular-nums">{row.pct}%</span>
                          </div>
                          <div className="ml-6 h-1.5 overflow-hidden rounded-full bg-canvas">
                            <div
                              className="h-full rounded-full transition-[width] duration-700"
                              style={{ width: `${Math.max(2, row.pct)}%`, backgroundColor: isBrand ? "var(--color-signal)" : COMPETITOR_SHADES[ci] ?? COMPETITOR_SHADES[3] }}
                            />
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>
            </div>

            <div className={`${panel} p-5`}>
              <PanelTitle icon={Quote} title="Sources AI cites" href={`${base}/citations`} />
              <div className="mt-4">
                {citations.length === 0 ? (
                  <EmptyState title="No citations yet" description="Engines that search the web (e.g. Perplexity) list their sources." />
                ) : (
                  <ol className="space-y-3">
                    {citations.map((c, i) => (
                      <li key={c.domain} className="flex items-center gap-2.5">
                        <span className="w-4 shrink-0 text-[11px] font-medium text-text-faint tabular-nums">{i + 1}</span>
                        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-line bg-paper">
                          {/* eslint-disable-next-line @next/next/no-img-element -- remote favicon, not worth next/image's overhead */}
                          <img
                            src={`https://www.google.com/s2/favicons?sz=32&domain=${c.domain}`}
                            alt=""
                            width={14}
                            height={14}
                            className="rounded-sm"
                            onError={(e) => {
                              (e.target as HTMLImageElement).style.visibility = "hidden";
                            }}
                          />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13.5px] text-text">{c.domain}</span>
                          <span className="mt-1 block h-1 overflow-hidden rounded-full bg-canvas">
                            <span className="block h-full rounded-full bg-text/60" style={{ width: `${(c.pct / maxCitationPct) * 100}%` }} />
                          </span>
                        </span>
                        <span className="w-10 shrink-0 text-right text-[13px] font-medium text-text-muted tabular-nums">{c.pct}%</span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>

            <div className={`${panel} p-5`}>
              <PanelTitle icon={ListOrdered} title="Where you're named" description="Your position when AI mentions you." />
              {!extras.positionDistribution ? (
                <div className="mt-4">
                  <EmptyState title="No positions yet" description="Positions appear once your brand is ranked in answers." />
                </div>
              ) : (
                <div className="mt-5 flex h-36 items-end gap-3">
                  {extras.positionDistribution.map((b, i) => (
                    <div key={b.label} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                      <span className="text-[12px] font-semibold text-text tabular-nums">{b.pct}%</span>
                      <div
                        className="w-full rounded-t-lg transition-[height] duration-700"
                        style={{
                          height: `${Math.max(4, b.pct)}%`,
                          backgroundColor: `color-mix(in srgb, var(--color-signal) ${100 - i * 22}%, transparent)`,
                        }}
                      />
                      <span className="text-[11.5px] text-text-muted tabular-nums">{b.label}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
          </>
          )}

          {/* Opportunities · recent runs */}
          <section className="grid gap-4 lg:grid-cols-5">
            <div className={`${panel} p-5 lg:col-span-3`}>
              <PanelTitle icon={Lightbulb} title="Biggest opportunities" description="Prompts where you're mentioned least. Turn one into an action." href={`${base}/opportunities`} />
              {opportunities.length === 0 ? (
                <div className="mt-4">
                  <EmptyState title="No opportunities yet" description="Run checks to find prompts with room to grow." />
                </div>
              ) : (
                <ol className="mt-3 divide-y divide-line">
                  {opportunities.map((o) => {
                    const v = o.visibility ?? 0;
                    const tone = v < 34 ? "text-chart-negative" : v < 67 ? "text-amber" : "text-chart-positive";
                    return (
                      <li key={o.id}>
                        <Link href={`${base}/opportunities`} className="group -mx-2 flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-canvas">
                          <span className={`w-11 shrink-0 text-right text-[15px] font-bold tabular-nums ${tone}`}>{Math.round(v)}%</span>
                          <span className="min-w-0 flex-1 truncate text-[13.5px] text-text" title={o.text}>
                            {o.text}
                          </span>
                          <span className="hidden shrink-0 text-[12px] text-text-faint sm:inline tabular-nums">
                            {o.hits}/{o.outOf} answers
                          </span>
                          <ArrowRight className="h-4 w-4 shrink-0 text-text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-signal-strong" />
                        </Link>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>

            <div className={`${panel} p-5 lg:col-span-2`}>
              <PanelTitle icon={History} title="Recent checks" href={`${base}/runs`} />
              {runs.length === 0 ? (
                <div className="mt-4">
                  <EmptyState title="No checks yet" description="Your checks will be listed here." />
                </div>
              ) : (
                <ol className="relative mt-4 space-y-3 before:absolute before:top-1.5 before:bottom-1.5 before:left-[4px] before:w-px before:bg-line">
                  {runs.map((run) => (
                    <li key={run.id} className="flex items-center gap-3">
                      <RunDot status={run.status} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13.5px] font-medium text-text">{formatShortDate(run.runAt)}</span>
                        <span className="block text-[12px] text-text-muted capitalize">
                          {run.status} · {run.prompts} prompt{run.prompts === 1 ? "" : "s"}
                        </span>
                      </span>
                      {run.visibility !== null && <span className="text-[13px] font-semibold text-text tabular-nums">{run.visibility}%</span>}
                      <DeltaPill value={run.change} />
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </section>

          {/* Tracked prompts */}
          <section className={`${panel} p-5 sm:p-6`}>
            <PanelTitle icon={ListChecks} title="Tracked prompts" description="The buyer questions you track, and how each one performs.">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-text-faint" />
                <input
                  type="text"
                  placeholder="Search prompts…"
                  value={promptSearch}
                  onChange={(e) => setPromptSearch(e.target.value)}
                  className="h-9 w-52 rounded-xl border border-line bg-paper pr-3 pl-8 text-[13px] text-text placeholder:text-text-faint focus:border-signal/50 focus:outline-none"
                />
              </div>
              <Link
                href={`${base}/prompts/new`}
                className="inline-flex h-9 items-center rounded-xl bg-signal px-4 text-[13px] font-semibold text-white shadow-[0_6px_16px_-8px_rgba(240,90,54,0.8)] transition-colors hover:bg-signal-strong"
              >
                Add prompt
              </Link>
            </PanelTitle>

            {metrics.promptMetrics.length === 0 ? (
              <div className="mt-4">
                <EmptyState title="No prompts tracked yet" description="Add the questions your customers actually ask AI assistants.">
                  <Link href={`${base}/prompts/new`} className="text-sm font-medium text-signal-strong underline-offset-4 hover:underline">
                    Add your first prompt
                  </Link>
                </EmptyState>
              </div>
            ) : (
              <>
                <div className="-mx-5 mt-4 overflow-x-auto sm:-mx-6">
                  <table className="w-full min-w-[640px] text-sm">
                    <thead>
                      <tr className="border-y border-line bg-canvas/50 text-left text-[12px] font-medium text-text-faint">
                        <th className="px-5 py-2.5 font-medium sm:px-6">Prompt</th>
                        <th className="px-3 py-2.5 font-medium">Visibility</th>
                        <th className="px-3 py-2.5 font-medium">Avg. position</th>
                        <th className="px-3 py-2.5 font-medium">Sentiment</th>
                        <th className="px-5 py-2.5 text-right font-medium sm:px-6">Mentions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {filteredPrompts.slice(0, 6).map((p) => (
                        <tr key={p.id} className="transition-colors hover:bg-canvas/60">
                          <td className="px-5 py-3 text-text sm:px-6">
                            <Link href={`${base}/prompts/${p.id}`} className="block max-w-md truncate hover:text-signal-strong" title={p.text}>
                              {p.text}
                            </Link>
                          </td>
                          <td className="px-3 py-3">
                            {p.visibility === null ? (
                              <span className="text-[13px] text-text-faint">No data yet</span>
                            ) : (
                              <div className="flex items-center gap-2.5">
                                <div className="h-1.5 w-20 overflow-hidden rounded-full bg-canvas">
                                  <div className="h-full rounded-full bg-signal" style={{ width: `${p.visibility}%` }} />
                                </div>
                                <span className="text-[13px] font-medium text-text tabular-nums">{p.visibility}%</span>
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3 text-text-muted tabular-nums">{p.avgPosition !== null ? `#${p.avgPosition.toFixed(1)}` : "–"}</td>
                          <td className="px-3 py-3">
                            {p.sentiment ? (
                              <span className="inline-flex items-center gap-1.5 text-[13px] text-text-muted capitalize">
                                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: SENTIMENT[p.sentiment] }} />
                                {p.sentiment}
                              </span>
                            ) : (
                              <span className="text-[13px] text-text-faint">–</span>
                            )}
                          </td>
                          <td className="px-5 py-3 text-right text-text-muted tabular-nums sm:px-6">
                            {p.hits} / {p.outOf}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="mt-4 flex items-center justify-between text-[13px] text-text-faint">
                  <span>
                    Showing {Math.min(6, filteredPrompts.length)} of {metrics.promptMetrics.length} prompts
                  </span>
                  <Link href={`${base}/prompts`} className="group inline-flex items-center gap-1 font-medium text-text-muted hover:text-signal-strong">
                    All prompts
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </div>
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}

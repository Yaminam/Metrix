"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import {
  ArrowDownWideNarrow,
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Eye,
  Loader2,
  MessageSquare,
  Plus,
  Radar,
  Search,
  Star,
  Trash2,
  TrendingDown,
} from "lucide-react";
import { EmptyState } from "@/components/ui/app-kit";
import { Switch } from "@/components/ui/switch";
import { CategoryDonut } from "@/features/dashboard/components/category-donut";
import { Sparkline } from "@/components/charts/sparkline";
import { EngineLogo } from "@/components/brand/engine-logo";
import { toggleActivePrompt, deletePrompt, setPromptPriority } from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/actions";
import { getRunPanelState } from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/run-panel-actions";
import { ALL_PROMPT_CATEGORIES, CATEGORY_COLORS } from "@/lib/prompts/templates";
import type { EngineId } from "@/config/engines";
import type { PromptsPageMetrics } from "@/lib/metrics/prompts-page";
import { hostOf } from "@/lib/host";
import { PRIORITY_EXPLAINER } from "@/lib/metrics/priority-score";
import { isPlanLimitMessage, openUpgradePrompt } from "@/components/billing/upgrade-prompt";
import { RunButton } from "@/features/runs/components/run-dialog";
import { RunHost } from "@/features/runs/components/run-host";
import { BrandLogo, Eyebrow, SelectMenu, panelClass } from "@/features/dashboard/components/metric-bits";

const PAGE_SIZE = 10;

const WINDOW_OPTIONS = [
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
];

function TrackingToggle({
  orgId,
  projectId,
  promptId,
  isActive,
}: {
  orgId: string;
  projectId: string;
  promptId: string;
  isActive: boolean;
}) {
  const [prevActive, setPrevActive] = useState(isActive);
  const [checked, setChecked] = useState(isActive);
  const [pending, startTransition] = useTransition();

  // Resync the optimistic value whenever the server-confirmed prop changes
  // (e.g. after revalidation) - the React-documented way to adjust state in
  // response to a prop change without the cascading-render effect pattern.
  if (isActive !== prevActive) {
    setPrevActive(isActive);
    setChecked(isActive);
  }

  return (
    <Switch
      checked={checked}
      disabled={pending}
      aria-label={checked ? "Pause tracking" : "Resume tracking"}
      onCheckedChange={(next) => {
        setChecked(next);
        startTransition(() => {
          toggleActivePrompt(orgId, projectId, promptId, isActive);
        });
      }}
    />
  );
}

function PriorityStar({
  isPriority,
  pending,
  onToggle,
}: {
  isPriority: boolean;
  pending: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={pending}
      aria-pressed={isPriority}
      aria-label={isPriority ? "Remove from priority prompts" : "Mark as priority prompt"}
      title={isPriority ? "Priority prompt. Quick runs check it." : "Mark as priority so Quick runs check it"}
      className="grid h-10 w-10 place-items-center rounded-lg text-text-faint transition-colors hover:bg-canvas sm:h-8 sm:w-8 hover:text-text focus-visible:ring-2 focus-visible:ring-text/30 focus-visible:outline-none disabled:cursor-wait"
    >
      <Star className={`h-4 w-4 ${isPriority ? "fill-current text-amber" : ""}`} aria-hidden />
    </button>
  );
}

function DeleteButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-label="Delete prompt"
      title="Delete prompt"
      className="grid h-8 w-8 place-items-center rounded-lg text-text-muted transition-colors hover:bg-red-wash hover:text-red disabled:cursor-wait"
    >
      {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
    </button>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  caption,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  caption: string;
}) {
  return (
    <div className={`${panelClass} p-5`}>
      <p className="flex items-center gap-2.5 text-[11px] font-semibold tracking-[0.12em] text-text-muted uppercase">
        <span className="grid h-7 w-7 place-items-center rounded-lg border border-line text-text">
          <Icon className="h-3.5 w-3.5" />
        </span>
        {label}
      </p>
      <p className="font-display mt-3 text-[32px] leading-none font-bold tracking-tight text-text tabular-nums">{value}</p>
      <p className="mt-2 text-xs text-text-muted">{caption}</p>
    </div>
  );
}

const GSC_DEMAND_EXPLAINER = "Monthly impressions in Google Search for queries similar to this prompt, from the Search Console export you uploaded. It is not AI search volume.";

function PriorityCell({ row }: { row: PromptsPageMetrics["prompts"][number] }) {
  if (row.priorityScore === null) return <span className="text-text-faint">-</span>;
  const breakdown = row.priorityParts.map((p) => `${p.label}: ${Math.round(p.points)}/${p.max}`).join("\n");
  return (
    <span className="inline-flex items-center gap-2" title={`Priority score ${row.priorityScore}/100\n${breakdown}\n\nDerived from your own runs. Not search volume.`}>
      <span className="h-1.5 w-10 overflow-hidden rounded-full bg-canvas">
        <span className="block h-full rounded-full bg-text" style={{ width: `${row.priorityScore}%` }} />
      </span>
      <span className="w-7 font-medium text-text tabular-nums">{row.priorityScore}</span>
    </span>
  );
}

function CategoryPill({ category }: { category: string | null }) {
  if (!category) return <span className="text-xs text-text-faint">-</span>;
  const color = CATEGORY_COLORS[category] ?? "var(--color-text-faint)";
  return (
    <span
      className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap"
      style={{ color, backgroundColor: `color-mix(in srgb, ${color} 12%, transparent)` }}
    >
      {category}
    </span>
  );
}

export function PromptsView({
  orgId,
  projectId,
  brandName,
  domain,
  metrics,
  enabledEngines,
  isTrial,
  atLimit,
  effectiveLimit,
  orgPromptCount,
  windowDays,
}: {
  orgId: string;
  projectId: string;
  brandName: string;
  domain: string | null;
  metrics: PromptsPageMetrics;
  enabledEngines: { id: EngineId; label: string; colorVar: string }[];
  isTrial: boolean;
  atLimit: boolean;
  effectiveLimit: number | undefined;
  orgPromptCount: number;
  windowDays: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const [activeTopic, setActiveTopic] = useState<string | null>(null);
  const [activePlatform, setActivePlatform] = useState<EngineId | null>(null);
  const [page, setPage] = useState(0);
  const [sortByPriority, setSortByPriority] = useState(false);
  const base = `/orgs/${orgId}/projects/${projectId}`;

  // Priority prompts: loaded on demand (the page metrics do not carry them), toggled optimistically.
  const [priorityIds, setPriorityIds] = useState<Set<string>>(new Set());
  const [priorityLimit, setPriorityLimit] = useState<number | null>(null);
  const [priorityPendingId, setPriorityPendingId] = useState<string | null>(null);
  const [priorityError, setPriorityError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    getRunPanelState(orgId, projectId)
      .then((s) => {
        if (!alive || !s) return;
        setPriorityIds(new Set(s.prompts.filter((p) => p.isPriority).map((p) => p.id)));
        setPriorityLimit(s.priorityLimit);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [orgId, projectId]);

  async function togglePriority(promptId: string) {
    const next = !priorityIds.has(promptId);
    setPriorityError(null);
    setPriorityPendingId(promptId);
    setPriorityIds((cur) => {
      const copy = new Set(cur);
      if (next) copy.add(promptId);
      else copy.delete(promptId);
      return copy;
    });
    const res = await setPromptPriority(orgId, projectId, promptId, next);
    setPriorityPendingId(null);
    if (!res.ok) {
      setPriorityIds((cur) => {
        const copy = new Set(cur);
        if (next) copy.delete(promptId);
        else copy.add(promptId);
        return copy;
      });
      if (isPlanLimitMessage(res.error)) openUpgradePrompt(res.error);
      else setPriorityError(res.error);
    }
  }

  const topics = useMemo(
    () => [
      ...ALL_PROMPT_CATEGORIES.map((c) => ({
        label: c as string,
        count: metrics.categoryDistribution.find((d) => d.category === c)?.count ?? 0,
      })),
      {
        label: "No topic",
        count: metrics.categoryDistribution.find((d) => d.category === "No topic")?.count ?? 0,
      },
    ],
    [metrics.categoryDistribution],
  );

  const filtered = metrics.prompts.filter((p) => {
    if (query && !p.text.toLowerCase().includes(query.toLowerCase())) return false;
    if (activeTopic) {
      if (activeTopic === "No topic" ? p.category : p.category !== activeTopic) return false;
    }
    if (activePlatform && !p.engineCoverage.includes(activePlatform)) return false;
    return true;
  });

  // Highest priority first; prompts without a score (no answers yet) sink to the bottom.
  const ordered = sortByPriority
    ? [...filtered].sort((a, b) => (b.priorityScore ?? -1) - (a.priorityScore ?? -1))
    : filtered;

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const pageRows = ordered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);
  const usagePct = effectiveLimit ? Math.min(100, Math.round((orgPromptCount / effectiveLimit) * 100)) : null;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl leading-tight font-bold tracking-tight text-text">Prompts</h1>
          <p className="mt-1 text-sm text-text-muted">
            Manage and monitor prompts tracked for <span className="font-medium text-text">{brandName}</span>.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <BrandLogo name={brandName} domain={hostOf(domain)} size="md" />
          <RunButton variant="secondary" label="Run a check" />
          <Link
            href={`${base}/prompts/new`}
            aria-disabled={atLimit}
            onClick={(e) => {
              if (!atLimit) return;
              // At the plan limit the click is an upgrade moment, not a dead button.
              e.preventDefault();
              openUpgradePrompt(
                isTrial
                  ? `Free workspaces are limited to ${effectiveLimit} prompts in total. Upgrade to track more.`
                  : `Your plan allows up to ${effectiveLimit} prompts across all brands. Upgrade to add more.`,
              );
            }}
            className={`inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-medium whitespace-nowrap transition-opacity ${
              atLimit
                ? "cursor-pointer border border-line bg-paper text-text-muted hover:bg-canvas"
                : "bg-text text-paper shadow-[0_8px_20px_-10px_rgba(23,26,31,0.6)] hover:opacity-90"
            }`}
          >
            <Plus className="h-4 w-4" />
            Add prompt
          </Link>
        </div>
      </div>

      <RunHost orgId={orgId} projectId={projectId} showLastRun={false} />

      {/* Usage */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="inline-flex items-center gap-3 rounded-full border border-line bg-paper py-1.5 pr-3.5 pl-3.5 text-[13px] text-text-muted">
          <span>
            Tracked <span className="font-semibold text-text tabular-nums">{orgPromptCount}</span>
            {effectiveLimit !== undefined && <span className="text-text-faint tabular-nums"> / {effectiveLimit}</span>}
          </span>
          {usagePct !== null && (
            <span className="h-1.5 w-16 overflow-hidden rounded-full bg-canvas">
              <span className={`block h-full rounded-full ${atLimit ? "bg-amber" : "bg-text"}`} style={{ width: `${usagePct}%` }} />
            </span>
          )}
          <span className="text-text-faint">·</span>
          <span>
            Total prompts: <span className="font-semibold text-text tabular-nums">{metrics.totalPrompts}</span>
          </span>
        </span>
        {priorityLimit !== null && (
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-paper px-3.5 py-1.5 text-[13px] text-text-muted" aria-live="polite">
            <Star className="h-3.5 w-3.5 fill-current text-amber" aria-hidden />
            {priorityLimit > 0 ? (
              <span>
                <span className="font-semibold text-text tabular-nums">{priorityIds.size}</span> of {priorityLimit} priority prompts
              </span>
            ) : (
              <span>Priority prompts come with a paid plan</span>
            )}
          </span>
        )}
        {priorityError && (
          <span role="alert" className="text-xs text-red">
            {priorityError}
          </span>
        )}
        {atLimit && isTrial && <span className="text-xs text-text-muted">Trial workspaces are limited to {effectiveLimit} prompts total.</span>}
        {atLimit && (
          <Link
            href={`/orgs/${orgId}/billing`}
            className="inline-flex items-center gap-1 rounded-full border border-text bg-paper px-3 py-1.5 text-xs font-medium text-text transition-colors hover:bg-canvas"
          >
            Upgrade to track more
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={MessageSquare} label="Total prompts" value={String(metrics.totalPrompts)} caption="All tracked" />
        <StatCard
          icon={Eye}
          label="Avg visibility"
          value={metrics.avgVisibility !== null ? `${metrics.avgVisibility}%` : "-"}
          caption="Across all prompts"
        />
        <StatCard icon={Radar} label="Responding" value={String(metrics.respondingCount)} caption={`${metrics.respondingPct}% have run data`} />
        <StatCard icon={TrendingDown} label="Gap" value={String(metrics.gapCount)} caption="Prompts never mention you" />
      </div>

      {metrics.totalPrompts === 0 ? (
        <div className={`${panelClass} p-4 sm:p-6`}>
          <EmptyState title="No prompts tracked" description="Add the questions your clients' customers actually ask AI engines." />
        </div>
      ) : (
        <>
          {/* Toolbar */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-text-faint" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(0);
                }}
                placeholder="Search prompts…"
                className="h-10 w-full rounded-xl border border-line bg-paper pr-3 pl-10 text-sm text-text placeholder:text-text-faint focus:border-text-faint focus:outline-none"
              />
            </div>
            <SelectMenu
              label={
                <span className="flex items-center gap-2">
                  {activePlatform && <EngineLogo id={activePlatform} variant="brand" className="h-3.5 w-3.5 text-text" />}
                  {activePlatform ? (enabledEngines.find((e) => e.id === activePlatform)?.label ?? "All platforms") : "All platforms"}
                </span>
              }
              value={activePlatform ?? "all"}
              onSelect={(v) => {
                setActivePlatform(v === "all" ? null : (v as EngineId));
                setPage(0);
              }}
              options={[{ value: "all", label: "All platforms" }, ...enabledEngines.map((e) => ({ value: e.id, label: e.label }))]}
            />
            <SelectMenu
              label={
                <span className="flex items-center gap-2">
                  <CalendarDays className="h-4 w-4 text-text-faint" />
                  {WINDOW_OPTIONS.find((w) => w.value === String(windowDays))?.label}
                </span>
              }
              value={String(windowDays)}
              onSelect={(v) => router.push(`${pathname}?window=${v}`)}
              options={WINDOW_OPTIONS}
            />
          </div>

          {/* Topics + distribution */}
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
            <div className={`${panelClass} p-5`}>
              <Eyebrow>Topics</Eyebrow>
              <div className="mt-3 flex flex-wrap gap-2">
                {[{ label: null as string | null, text: "All prompts", count: metrics.totalPrompts }, ...topics.map((t) => ({ label: t.label, text: t.label, count: t.count }))].map(
                  (t) => {
                    const active = activeTopic === t.label;
                    return (
                      <button
                        key={t.text}
                        type="button"
                        onClick={() => {
                          setActiveTopic(t.label === null || active ? null : t.label);
                          setPage(0);
                        }}
                        className={`inline-flex h-8 items-center gap-2 rounded-full border px-3 text-[13px] font-medium transition-colors ${
                          active ? "border-text bg-text text-paper" : "border-line bg-paper text-text hover:bg-canvas"
                        } ${t.count === 0 && !active ? "text-text-faint" : ""}`}
                      >
                        {t.label && t.label !== null && (
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: active ? "currentColor" : CATEGORY_COLORS[t.label] }} />
                        )}
                        {t.text}
                        <span className={`tabular-nums ${active ? "text-paper/70" : "text-text-faint"}`}>{t.count}</span>
                      </button>
                    );
                  },
                )}
              </div>
            </div>

            <div className={`${panelClass} p-5`}>
              <Eyebrow>Category distribution</Eyebrow>
              <div className="mt-4">
                <CategoryDonut segments={metrics.categoryDistribution} total={metrics.totalPrompts} />
              </div>
            </div>
          </div>

          {metrics.categoryLeaderboard.length > 0 && (
            <div className={`${panelClass} p-5`}>
              <Eyebrow>Who wins each topic</Eyebrow>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-sm">
                  <thead>
                    <tr className="text-xs text-text-faint">
                      <th className="pb-2 font-medium">Topic</th>
                      <th className="pb-2 font-medium">#1</th>
                      <th className="pb-2 font-medium">#2</th>
                      <th className="pb-2 font-medium">#3</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metrics.categoryLeaderboard.map((row) => (
                      <tr key={row.category} className="border-t border-line">
                        <td className="py-2.5 pr-3 font-medium text-text">{row.category}</td>
                        {[1, 2, 3].map((rank) => {
                          const entry = row.entries.find((e) => e.rank === rank);
                          return (
                            <td key={rank} className="py-2.5 pr-3 text-text-muted">
                              {entry ? (
                                <>
                                  <span className="text-text">{entry.name}</span>{" "}
                                  <span className="text-xs tabular-nums text-text-faint">{entry.mentionRate}%</span>
                                </>
                              ) : (
                                "-"
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Table */}
          <div className={`${panelClass} overflow-hidden`}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1240px] text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-[11px] font-semibold tracking-[0.08em] text-text-muted uppercase">
                    <th className="px-3 py-3 text-center">
                      <span className="sr-only">Priority</span>
                      <Star className="mx-auto h-3.5 w-3.5" aria-hidden />
                    </th>
                    <th className="px-2 py-3">Prompt</th>
                    <th className="px-3 py-3">Category</th>
                    <th className="px-3 py-3" aria-sort={sortByPriority ? "descending" : "none"}>
                      <button
                        type="button"
                        onClick={() => {
                          setSortByPriority((v) => !v);
                          setPage(0);
                        }}
                        title={PRIORITY_EXPLAINER}
                        className={`inline-flex min-h-10 items-center gap-1 uppercase transition-colors hover:text-text sm:min-h-0 ${sortByPriority ? "text-text" : ""}`}
                      >
                        Priority score
                        <ArrowDownWideNarrow className="h-3 w-3" aria-hidden />
                      </button>
                    </th>
                    {metrics.gscQueryCount > 0 && (
                      <th className="px-3 py-3 text-right" title={GSC_DEMAND_EXPLAINER}>
                        Search Console demand
                      </th>
                    )}
                    <th className="px-3 py-3">Tracking</th>
                    <th className="px-3 py-3">Trend</th>
                    <th className="px-3 py-3">LLMs</th>
                    <th className="px-3 py-3 text-right">Visibility</th>
                    <th className="px-3 py-3 text-right">Detection</th>
                    <th className="px-3 py-3 text-right">Top 3</th>
                    <th className="px-3 py-3 text-right">Avg pos</th>
                    <th className="px-3 py-3 text-right">Cits</th>
                    <th className="px-3 py-3 text-right">Runs</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {pageRows.map((p) => {
                    const remove = deletePrompt.bind(null, orgId, projectId, p.id);
                    const top3 = p.avgPosition === null ? null : p.avgPosition <= 3;
                    return (
                      <tr key={p.id} className={`align-middle transition-colors hover:bg-canvas/40 ${p.isActive ? "" : "opacity-60"}`}>
                        <td className="w-12 px-3 py-3 text-center">
                          <PriorityStar isPriority={priorityIds.has(p.id)} pending={priorityPendingId === p.id} onToggle={() => togglePriority(p.id)} />
                        </td>
                        <td className="max-w-[300px] px-2 py-3">
                          <Link href={`${base}/prompts/${p.id}`} className="block truncate text-text underline-offset-4 hover:underline" title={p.text}>
                            {p.text}
                          </Link>
                        </td>
                        <td className="px-3 py-3">
                          <CategoryPill category={p.category} />
                        </td>
                        <td className="px-3 py-3">
                          <PriorityCell row={p} />
                        </td>
                        {metrics.gscQueryCount > 0 && (
                          <td className="px-3 py-3 text-right tabular-nums text-text-muted" title={GSC_DEMAND_EXPLAINER}>
                            {p.gscDemand === null ? <span className="text-text-faint">-</span> : `${p.gscDemand.toLocaleString("en-IN")}/mo`}
                          </td>
                        )}
                        <td className="px-3 py-3">
                          <TrackingToggle orgId={orgId} projectId={projectId} promptId={p.id} isActive={p.isActive} />
                        </td>
                        <td className="w-28 px-3 py-3">
                          {p.trend.length > 1 ? (
                            <span
                              className="block w-24"
                              title={`${Math.round(Math.min(...p.trend))}%–${Math.round(Math.max(...p.trend))}% over the window`}
                            >
                              <Sparkline values={p.trend} color="var(--color-text-muted)" height={26} maxPoints={10} />
                            </span>
                          ) : (
                            <span className="text-xs text-text-faint">-</span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-1">
                            {enabledEngines.map((e) => {
                              const covered = p.engineCoverage.includes(e.id);
                              return (
                                <span
                                  key={e.id}
                                  title={`${e.label}${covered ? "" : " - no runs in this window"}`}
                                  className={`grid h-6 w-6 place-items-center rounded-md border border-line bg-paper ${covered ? "" : "opacity-35 grayscale"}`}
                                >
                                  <EngineLogo id={e.id} variant="brand" className="h-3 w-3 text-text" />
                                </span>
                              );
                            })}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right">
                          {p.visibility !== null ? (
                            <span className="inline-flex items-center justify-end gap-2">
                              <span className="h-1.5 w-10 overflow-hidden rounded-full bg-canvas">
                                <span className="block h-full rounded-full bg-signal" style={{ width: `${p.visibility}%` }} />
                              </span>
                              <span className="w-9 font-medium text-text tabular-nums">{p.visibility}%</span>
                            </span>
                          ) : (
                            <span className="text-text-faint">-</span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right">
                          {p.detected === null ? (
                            <span className="text-text-faint">-</span>
                          ) : (
                            <span className={p.detected ? "font-medium text-chart-positive" : "text-chart-negative"}>{p.detected ? "Yes" : "No"}</span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right">
                          {top3 === null ? <span className="text-text-faint">-</span> : <span className={top3 ? "text-text" : "text-text-muted"}>{top3 ? "Yes" : "No"}</span>}
                        </td>
                        <td className="px-3 py-3 text-right text-text tabular-nums">{p.avgPosition ?? "-"}</td>
                        <td className="px-3 py-3 text-right text-text tabular-nums">{p.citations}</td>
                        <td className="px-3 py-3 text-right text-text tabular-nums">{p.runs}</td>
                        <td className="px-5 py-3 text-right">
                          <form action={remove} className="inline-flex">
                            <DeleteButton />
                          </form>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {filtered.length === 0 && <p className="px-5 py-10 text-center text-sm text-text-muted">No prompts match your filters.</p>}

            <p className="border-t border-line px-5 py-2.5 text-[12px] text-text-faint">
              Priority score ranks which prompts to work on first, using only your own runs. It is not search volume.
              {metrics.gscQueryCount > 0 && <> Search Console demand is the monthly impressions of similar queries from your own site data. It is not how often AI assistants are asked this prompt.</>}
            </p>

            <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3 text-[13px] text-text-muted">
              <span className="tabular-nums">
                {filtered.length === 0
                  ? `0 of ${metrics.totalPrompts}`
                  : `${currentPage * PAGE_SIZE + 1}–${Math.min((currentPage + 1) * PAGE_SIZE, filtered.length)} of ${filtered.length}`}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPage(Math.max(0, currentPage - 1))}
                  disabled={currentPage === 0}
                  aria-label="Previous page"
                  className="grid h-8 w-8 place-items-center rounded-lg border border-line bg-paper text-text transition-colors hover:bg-canvas disabled:cursor-not-allowed disabled:text-text-faint"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setPage(Math.min(pageCount - 1, currentPage + 1))}
                  disabled={currentPage >= pageCount - 1}
                  aria-label="Next page"
                  className="grid h-8 w-8 place-items-center rounded-lg border border-line bg-paper text-text transition-colors hover:bg-canvas disabled:cursor-not-allowed disabled:text-text-faint"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

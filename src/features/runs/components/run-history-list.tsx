"use client";

import { csvLine } from "@/lib/csv";
import { Fragment, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  BarChart3,
  Calendar,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Globe,
  MoreHorizontal,
  Search,
  TriangleAlert,
  X,
} from "lucide-react";
import { EmptyState } from "@/components/ui/app-kit";
import { EngineLogo } from "@/components/brand/engine-logo";
import { ENGINE_META, ENGINE_ORDER, type EngineId } from "@/config/engines";
import { FormattedResponse } from "@/components/answer/formatted-response";
import { RunButton } from "@/features/runs/components/run-dialog";
import { RunHost } from "@/features/runs/components/run-host";
import { SelectMenu, menuContentClass, menuItemClass, panelClass } from "@/features/dashboard/components/metric-bits";
import { isCompetitorMentioned, competitorMentionSentiment } from "@/lib/competitor-mentions";

export type RunItem = {
  checkId: string;
  promptId: string;
  promptText: string;
  engineId: string;
  status: string;
  errorMessage: string | null;
  rawText: string | null;
  citations: { url: string; title?: string }[];
  costUsd: number | null;
  mentioned: boolean | null;
  position: number | null;
  sentiment: "positive" | "neutral" | "negative" | null;
  competitorMentions: Record<string, boolean | { mentioned: boolean; sentiment: string | null }>;
};

export type RunGroup = {
  key: string;
  runAt: string;
  items: RunItem[];
};

type RunStatus = "completed" | "partial" | "failed";

type RunSummary = {
  group: RunGroup;
  dayKey: string;
  status: RunStatus;
  engines: string[];
  prompts: number;
  succeeded: number;
  mentioned: number;
  analyzed: number;
};

const RECENT_DAYS_OPEN = 5;
const GRID = "grid grid-cols-[36px_112px_minmax(0,1fr)_116px_minmax(0,190px)_72px_88px_44px] items-center gap-x-3";

const STATUS_META: Record<RunStatus, { label: string; badge: string; dot: string }> = {
  completed: { label: "Completed", badge: "bg-chart-positive/10", dot: "bg-chart-positive" },
  partial: { label: "Partial", badge: "bg-amber-wash", dot: "bg-amber" },
  failed: { label: "Failed", badge: "bg-red-wash", dot: "bg-red" },
};

// Dates are grouped and labelled in the viewer's own timezone, so the list
// renders only after hydration (server and browser timezones can differ).
const noopSubscribe = () => () => {};

function localDayKey(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatDay(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

function dayHeading(iso: string) {
  const key = localDayKey(iso);
  const today = localDayKey(new Date().toISOString());
  const yesterday = localDayKey(new Date(Date.now() - 86_400_000).toISOString());
  if (key === today) return `Today, ${formatDay(iso)}`;
  if (key === yesterday) return `Yesterday, ${formatDay(iso)}`;
  return formatDay(iso);
}

function engineLabel(id: string) {
  return id in ENGINE_META ? ENGINE_META[id as EngineId].label : id;
}

function summarize(group: RunGroup): RunSummary {
  const statuses = group.items.map((i) => i.status);
  const status: RunStatus = statuses.every((s) => s === "success")
    ? "completed"
    : statuses.every((s) => s === "error")
      ? "failed"
      : "partial";
  const engineSet = new Set(group.items.map((i) => i.engineId));
  const engines = [
    ...ENGINE_ORDER.filter((id) => engineSet.has(id)),
    ...Array.from(engineSet).filter((id) => !(ENGINE_ORDER as readonly string[]).includes(id)),
  ];
  const analyzed = group.items.filter((i) => i.mentioned !== null);
  return {
    group,
    dayKey: localDayKey(group.runAt),
    status,
    engines,
    prompts: new Set(group.items.map((i) => i.promptId)).size,
    succeeded: group.items.filter((i) => i.status === "success").length,
    mentioned: analyzed.filter((i) => i.mentioned).length,
    analyzed: analyzed.length,
  };
}

function downloadCsv(groups: RunGroup[], filename: string) {
  // Prompts and error text can be written by teammates: every cell goes through the shared formula-safe escaper.
  const lines = [csvLine(["run_at", "prompt", "engine", "status", "mentioned", "position", "sentiment", "error"])];
  for (const g of groups) {
    for (const i of g.items) {
      lines.push(csvLine([g.runAt, i.promptText, engineLabel(i.engineId), i.status, String(i.mentioned ?? ""), i.position, i.sentiment, i.errorMessage]));
    }
  }
  // BOM so Excel reads non-Latin prompt text as UTF-8.
  const url = URL.createObjectURL(new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// ---------------------------------------------------------------------------

function StatusBadge({ status }: { status: RunStatus }) {
  const meta = STATUS_META[status];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-text ${meta.badge}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
      {meta.label}
    </span>
  );
}

function MentionBadge({ mentioned }: { mentioned: boolean | null }) {
  if (mentioned === null) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-line px-2 py-0.5 text-xs font-medium text-text-faint">
        Not analyzed
      </span>
    );
  }
  if (mentioned) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-chart-positive/10 px-2 py-0.5 text-xs font-medium text-chart-positive">
        <Check className="h-3 w-3" />
        Mentioned
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-red-wash px-2 py-0.5 text-xs font-medium text-red">
      <X className="h-3 w-3" />
      Not mentioned
    </span>
  );
}

export function SentimentDot({ sentiment }: { sentiment: "positive" | "neutral" | "negative" | null }) {
  if (!sentiment) return null;
  const color =
    sentiment === "positive"
      ? "var(--color-chart-positive)"
      : sentiment === "neutral"
        ? "var(--color-chart-neutral)"
        : "var(--color-chart-negative)";
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-text-muted">
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
      <span className="capitalize">{sentiment}</span>
    </span>
  );
}

function EngineTile({ id }: { id: string }) {
  return (
    <span title={engineLabel(id)} className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-line bg-paper">
      {id in ENGINE_META ? (
        <EngineLogo id={id as EngineId} variant="brand" className="h-3.5 w-3.5 text-text" />
      ) : (
        <span className="text-[10px] font-semibold text-text-muted uppercase">{id.slice(0, 2)}</span>
      )}
    </span>
  );
}

function RunItemRow({
  item,
  brandNames,
  competitorNames: allCompetitorNames,
  orgId,
  projectId,
}: {
  item: RunItem;
  brandNames: string[];
  competitorNames: string[];
  orgId: string;
  projectId: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const competitorNames = Object.keys(item.competitorMentions);

  return (
    <div className="border-t border-line py-3.5 first:border-t-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <EngineTile id={item.engineId} />
          <div className="min-w-0">
            <p className="text-sm font-medium text-text">{item.promptText}</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <span className="text-xs text-text-muted">{engineLabel(item.engineId)}</span>
              {item.status === "error" ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-red-wash px-2 py-0.5 text-xs font-medium text-red">
                  <TriangleAlert className="h-3 w-3" />
                  Failed
                </span>
              ) : (
                <>
                  <MentionBadge mentioned={item.mentioned} />
                  {item.position !== null && <span className="text-xs text-text-faint tabular-nums">position {item.position}</span>}
                  <SentimentDot sentiment={item.sentiment} />
                </>
              )}
            </div>
            {item.status === "error" && item.errorMessage && <p className="mt-2 text-xs text-red">{item.errorMessage}</p>}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Link
            href={`/orgs/${orgId}/projects/${projectId}/prompts/${item.promptId}`}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-text-muted transition-colors hover:bg-paper hover:text-text"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Analysis
          </Link>
          {item.status !== "error" && item.rawText && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-text-muted transition-colors hover:bg-paper hover:text-text"
            >
              {expanded ? "Hide response" : "View response"}
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${expanded ? "rotate-180" : ""}`} />
            </button>
          )}
        </div>
      </div>

      {expanded && item.rawText && (
        <div className="mt-3 space-y-3 rounded-xl border border-line bg-paper p-4 sm:ml-10">
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-text-faint">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded bg-signal-wash" />
              Your brand
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded bg-amber-wash" />
              Competitor
            </span>
          </div>
          <FormattedResponse text={item.rawText} brandNames={brandNames} competitorNames={allCompetitorNames} />

          {item.citations.length > 0 && (
            <div className="border-t border-line pt-3">
              <p className="mb-1.5 text-xs font-medium text-text-muted">Citations</p>
              <ul className="space-y-1">
                {item.citations.map((c, i) => (
                  <li key={i} className="flex items-center gap-1.5 text-xs text-text-muted">
                    <Globe className="h-3 w-3 shrink-0 text-text-faint" />
                    <a href={c.url} target="_blank" rel="noopener noreferrer" className="truncate hover:text-text hover:underline">
                      {c.title ?? c.url}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {competitorNames.length > 0 && (
            <div className="border-t border-line pt-3">
              <p className="mb-1.5 text-xs font-medium text-text-muted">Competitor mentions</p>
              <div className="flex flex-wrap gap-1.5">
                {competitorNames.map((name) => {
                  const value = item.competitorMentions[name];
                  const mentioned = isCompetitorMentioned(value);
                  const sentiment = mentioned ? (competitorMentionSentiment(value) as "positive" | "neutral" | "negative" | null) : null;
                  return (
                    <span
                      key={name}
                      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${
                        mentioned ? "bg-amber-wash text-amber" : "border border-line text-text-faint"
                      }`}
                    >
                      {name} {mentioned ? "mentioned" : "not mentioned"}
                      {sentiment && <SentimentDot sentiment={sentiment} />}
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function RunMenu({ onToggle, open, onExport, runKey }: { onToggle: () => void; open: boolean; onExport: () => void; runKey: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger
        aria-label="Run actions"
        onClick={(e) => e.stopPropagation()}
        className="grid h-8 w-8 place-items-center rounded-lg text-text-muted transition-colors hover:bg-canvas hover:text-text data-[state=open]:bg-canvas"
      >
        <MoreHorizontal className="h-4 w-4" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={4} className={menuContentClass} onClick={(e) => e.stopPropagation()}>
          <DropdownMenu.Item className={menuItemClass} onSelect={onToggle}>
            <ChevronRight className={`h-3.5 w-3.5 text-text-faint transition-transform ${open ? "rotate-90" : ""}`} />
            {open ? "Hide checks" : "View checks"}
          </DropdownMenu.Item>
          <DropdownMenu.Item className={menuItemClass} onSelect={onExport}>
            <Download className="h-3.5 w-3.5 text-text-faint" />
            Export CSV
          </DropdownMenu.Item>
          <DropdownMenu.Item
            className={menuItemClass}
            onSelect={(e) => {
              e.preventDefault();
              navigator.clipboard?.writeText(runKey).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              });
            }}
          >
            {copied ? <Check className="h-3.5 w-3.5 text-chart-positive" /> : <Copy className="h-3.5 w-3.5 text-text-faint" />}
            {copied ? "Copied" : "Copy run ID"}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

// ---------------------------------------------------------------------------

export function RunHistoryList({
  runGroups,
  brandName,
  brandNames,
  competitorNames,
  orgId,
  projectId,
}: {
  runGroups: RunGroup[];
  brandName: string;
  brandNames: string[];
  competitorNames: string[];
  orgId: string;
  projectId: string;
}) {
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const [engineFilter, setEngineFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | RunStatus>("all");
  const [rangeFilter, setRangeFilter] = useState<"all" | "7" | "30">("all");
  // Captured when the range is picked (an event), so rendering stays pure.
  const [rangeCutoff, setRangeCutoff] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [openRuns, setOpenRuns] = useState<Set<string>>(new Set());
  const [dayOverrides, setDayOverrides] = useState<Record<string, boolean>>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const summaries = useMemo(() => runGroups.map(summarize), [runGroups]);
  const engineOptions = useMemo(() => {
    const ids = new Set(summaries.flatMap((s) => s.engines));
    return [...ENGINE_ORDER.filter((id) => ids.has(id)), ...Array.from(ids).filter((id) => !(ENGINE_ORDER as readonly string[]).includes(id))];
  }, [summaries]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return summaries.filter(
      (s) =>
        (engineFilter === "all" || s.engines.includes(engineFilter)) &&
        (statusFilter === "all" || s.status === statusFilter) &&
        (rangeCutoff === null || new Date(s.group.runAt).getTime() >= rangeCutoff) &&
        (!q || s.group.items.some((i) => i.promptText.toLowerCase().includes(q) || engineLabel(i.engineId).toLowerCase().includes(q))),
    );
  }, [summaries, engineFilter, statusFilter, rangeCutoff, search]);

  const days = useMemo(() => {
    const map = new Map<string, RunSummary[]>();
    for (const s of filtered) map.set(s.dayKey, [...(map.get(s.dayKey) ?? []), s]);
    return Array.from(map.entries());
  }, [filtered]);

  function toggleSet(setter: React.Dispatch<React.SetStateAction<Set<string>>>, key: string) {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const visibleKeys = filtered.map((s) => s.group.key);
  const allSelected = visibleKeys.length > 0 && visibleKeys.every((k) => selected.has(k));
  const rangeStart = filtered.at(-1)?.group.runAt;
  const rangeEnd = filtered[0]?.group.runAt;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl leading-tight font-bold tracking-tight text-text">Run History</h1>
          <p className="mt-1 text-sm text-text-muted">
            Every check run for {brandName} - what was asked, what each engine said, and whether you were mentioned.
          </p>
        </div>
        <RunButton label="Run a check" />
      </div>

      <RunHost orgId={orgId} projectId={projectId} />

      {runGroups.length === 0 ? (
        <div className={`${panelClass} p-4 sm:p-6`}>
          <EmptyState title="No runs yet" description="Run your first check to see what each AI engine says about your brand." />
        </div>
      ) : (
        <>
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <SelectMenu
                label={engineFilter === "all" ? "All engines" : engineLabel(engineFilter)}
                value={engineFilter}
                onSelect={setEngineFilter}
                options={[{ value: "all", label: "All engines" }, ...engineOptions.map((id) => ({ value: id, label: engineLabel(id) }))]}
              />
              <SelectMenu
                label={statusFilter === "all" ? "All statuses" : STATUS_META[statusFilter].label}
                value={statusFilter}
                onSelect={(v) => setStatusFilter(v as "all" | RunStatus)}
                options={[
                  { value: "all", label: "All statuses" },
                  ...(Object.keys(STATUS_META) as RunStatus[]).map((k) => ({ value: k, label: STATUS_META[k].label })),
                ]}
              />
              <SelectMenu
                label={
                  <span className="flex items-center gap-2">
                    <CalendarDays className="h-4 w-4 text-text-faint" />
                    {mounted && rangeStart && rangeEnd ? (
                      <>
                        {formatDay(rangeStart)}
                        <span className="text-text-faint">→</span>
                        {formatDay(rangeEnd)}
                      </>
                    ) : (
                      "All time"
                    )}
                  </span>
                }
                value={rangeFilter}
                onSelect={(v) => {
                  setRangeFilter(v as "all" | "7" | "30");
                  setRangeCutoff(v === "all" ? null : Date.now() - Number(v) * 86_400_000);
                }}
                options={[
                  { value: "all", label: "All time" },
                  { value: "7", label: "Last 7 days" },
                  { value: "30", label: "Last 30 days" },
                ]}
              />
            </div>
            <div className="relative w-full sm:w-60">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-text-faint" />
              <input
                type="text"
                placeholder="Search runs…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 w-full rounded-xl border border-line bg-paper pr-3 pl-8 text-[13px] text-text placeholder:text-text-faint focus:border-text-faint focus:outline-none"
              />
            </div>
          </div>

          {selected.size > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-paper px-4 py-2.5 text-sm">
              <span className="font-medium text-text">
                {selected.size} run{selected.size === 1 ? "" : "s"} selected
              </span>
              <span className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv(
                      runGroups.filter((g) => selected.has(g.key)),
                      `run-history-${brandName.toLowerCase().replace(/\s+/g, "-")}.csv`,
                    )
                  }
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-text transition-colors hover:bg-canvas"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={() => setSelected(new Set())}
                  className="inline-flex h-8 items-center rounded-lg px-2.5 text-[13px] font-medium text-text-muted transition-colors hover:bg-canvas hover:text-text"
                >
                  Clear
                </button>
              </span>
            </div>
          )}

          {/* Runs */}
          <div className={`${panelClass} overflow-hidden`}>
            <div className="overflow-x-auto">
              <div className="min-w-[960px]">
                <div className={`${GRID} border-b border-line px-4 py-3 text-xs text-text-muted`}>
                  <input
                    type="checkbox"
                    aria-label="Select all runs"
                    checked={allSelected}
                    onChange={() => setSelected(allSelected ? new Set() : new Set(visibleKeys))}
                    className="h-4 w-4 cursor-pointer rounded accent-text"
                  />
                  <span>Date &amp; time</span>
                  <span>Run</span>
                  <span>Status</span>
                  <span>Engines</span>
                  <span>Prompts</span>
                  <span>Results</span>
                  <span className="text-right">Actions</span>
                </div>

                {!mounted ? (
                  <div className="space-y-3 p-4" aria-hidden>
                    {Array.from({ length: 6 }, (_, i) => (
                      <div key={i} className="h-10 animate-pulse rounded-lg bg-canvas" />
                    ))}
                  </div>
                ) : days.length === 0 ? (
                  <div className="p-4 sm:p-6">
                    <EmptyState title="No runs match" description="Try a different filter or search." />
                  </div>
                ) : (
                  days.map(([dayKey, runs], dayIndex) => {
                    const open = dayOverrides[dayKey] ?? dayIndex < RECENT_DAYS_OPEN;
                    const toggleDay = () => setDayOverrides((prev) => ({ ...prev, [dayKey]: !open }));

                    if (!open) {
                      return (
                        <button
                          key={dayKey}
                          type="button"
                          onClick={toggleDay}
                          className="flex w-full items-center justify-between gap-3 border-b border-line px-4 py-3 text-left text-sm transition-colors last:border-b-0 hover:bg-canvas/60"
                        >
                          <span className="flex items-center gap-3 font-medium text-text">
                            <Calendar className="h-4 w-4 text-text-muted" />
                            {dayHeading(runs[0].group.runAt)}
                          </span>
                          <span className="flex items-center gap-3 text-[13px] text-text-muted">
                            {runs.length} run{runs.length === 1 ? "" : "s"}
                            <ChevronRight className="h-4 w-4" />
                          </span>
                        </button>
                      );
                    }

                    return (
                      <Fragment key={dayKey}>
                        <button
                          type="button"
                          onClick={toggleDay}
                          className="flex w-full items-center justify-between gap-3 border-b border-line bg-canvas/70 px-4 py-2.5 text-left text-sm font-semibold text-text"
                        >
                          {dayHeading(runs[0].group.runAt)}
                          <ChevronDown className="h-4 w-4 text-text-muted" />
                        </button>
                        {runs.map((s) => {
                          const key = s.group.key;
                          const isOpen = openRuns.has(key);
                          const multi = s.prompts > 1;
                          return (
                            <div key={key} className="border-b border-line last:border-b-0">
                              <div
                                role="button"
                                tabIndex={0}
                                aria-expanded={isOpen}
                                onClick={() => toggleSet(setOpenRuns, key)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    toggleSet(setOpenRuns, key);
                                  }
                                }}
                                className={`${GRID} cursor-pointer px-4 py-3 transition-colors hover:bg-canvas/50 ${isOpen ? "bg-canvas/40" : ""}`}
                              >
                                <input
                                  type="checkbox"
                                  aria-label="Select run"
                                  checked={selected.has(key)}
                                  onClick={(e) => e.stopPropagation()}
                                  onChange={() => toggleSet(setSelected, key)}
                                  className="h-4 w-4 cursor-pointer rounded accent-text"
                                />
                                <span className="min-w-0">
                                  <span className="block text-sm font-medium text-text tabular-nums">{formatTime(s.group.runAt)}</span>
                                  <span className="block text-xs text-text-muted">{formatDay(s.group.runAt)}</span>
                                </span>
                                <span className="min-w-0">
                                  <span className="block truncate text-sm font-medium text-text">
                                    {multi ? `${brandName} visibility check` : s.group.items[0].promptText}
                                  </span>
                                  <span className="block truncate text-xs text-text-muted">
                                    {multi ? `${s.prompts} prompts` : "Single prompt"}
                                    {s.analyzed > 0 && ` · ${s.mentioned}/${s.analyzed} mentioned ${brandName}`}
                                  </span>
                                </span>
                                <span>
                                  <StatusBadge status={s.status} />
                                </span>
                                <span className="flex flex-wrap items-center gap-1.5">
                                  {s.engines.map((id) => (
                                    <EngineTile key={id} id={id} />
                                  ))}
                                </span>
                                <span className="text-sm text-text tabular-nums">{s.prompts}</span>
                                <span className="text-sm whitespace-nowrap text-text-muted tabular-nums">
                                  <span className={s.succeeded === 0 ? "text-red" : "text-text"}>{s.succeeded}</span>
                                  <span className="text-text-faint"> / </span>
                                  {s.group.items.length}
                                </span>
                                <span className="flex justify-end">
                                  <RunMenu
                                    open={isOpen}
                                    runKey={key}
                                    onToggle={() => toggleSet(setOpenRuns, key)}
                                    onExport={() => downloadCsv([s.group], `run-${formatDay(s.group.runAt).replace(/[ ,]+/g, "-")}.csv`)}
                                  />
                                </span>
                              </div>

                              {isOpen && (
                                <div className="border-t border-line bg-canvas/40 px-4 py-1 sm:pl-[60px]">
                                  {s.group.items.map((item) => (
                                    <RunItemRow
                                      key={item.checkId}
                                      item={item}
                                      brandNames={brandNames}
                                      competitorNames={competitorNames}
                                      orgId={orgId}
                                      projectId={projectId}
                                    />
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </Fragment>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

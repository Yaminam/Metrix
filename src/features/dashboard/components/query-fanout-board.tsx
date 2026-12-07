"use client";

import { PlanLimitWatcher } from "@/components/billing/upgrade-prompt";
import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  CircleCheck,
  CircleDashed,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  PlusCircle,
  RefreshCw,
  Search,
  Sparkles,
  TrendingDown,
  TriangleAlert,
} from "lucide-react";
import { generateFanOut } from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/fanout-actions";
import { EmptyState } from "@/components/ui/app-kit";
import { LogoMark } from "@/components/brand/logo";
import { EngineLogo } from "@/components/brand/engine-logo";
import { ENGINE_META, type EngineId } from "@/config/engines";
import type { CitationsPageMetrics } from "@/lib/metrics/real-metrics";
import { hostOf } from "@/lib/host";
import { BrandLogo, Eyebrow, SelectMenu, panelClass } from "@/features/dashboard/components/metric-bits";

type Prompt = { id: string; text: string };
export type FanoutEntry = { queries: string[]; updatedAt: string | null };
type Status = "generated" | "missing" | "failed";

const PAGE_SIZE = 10;

const STATUS_META: Record<Status, { label: string; className: string; icon: React.ComponentType<{ className?: string }> }> = {
  generated: { label: "Generated", className: "bg-chart-positive/10 text-chart-positive", icon: CircleCheck },
  missing: { label: "Not generated", className: "bg-canvas text-text-muted", icon: CircleDashed },
  failed: { label: "Failed", className: "bg-red-wash text-red", icon: TriangleAlert },
};

// UTC so server and client render the same string (no hydration mismatch).
function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() =>
        navigator.clipboard?.writeText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        })
      }
      className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-text-faint transition-colors hover:bg-canvas hover:text-text"
    >
      {copied ? <Check className="h-3.5 w-3.5 text-chart-positive" /> : <Copy className="h-3.5 w-3.5" />}
    </button>
  );
}

export function QueryFanoutBoard({
  orgId,
  projectId,
  brandName,
  domain,
  isTrial,
  generator,
  prompts,
  fanoutByPrompt,
  recentSources,
  ownDomainPct,
  opportunityCount,
}: {
  orgId: string;
  projectId: string;
  brandName: string;
  domain: string | null;
  isTrial: boolean;
  generator: { id: EngineId; label: string } | null;
  prompts: Prompt[];
  fanoutByPrompt: Record<string, FanoutEntry>;
  recentSources: CitationsPageMetrics["detail"];
  ownDomainPct: number | null;
  opportunityCount: number;
}) {
  const base = `/orgs/${orgId}/projects/${projectId}`;
  const host = hostOf(domain);
  const [results, setResults] = useState(fanoutByPrompt);
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const [batch, setBatch] = useState<{ done: number; total: number } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [, startTransition] = useTransition();
  const [open, setOpen] = useState<Set<string>>(() => {
    const first = prompts.find((p) => fanoutByPrompt[p.id]?.queries.length);
    return new Set(first ? [first.id] : []);
  });
  const [statusFilter, setStatusFilter] = useState<"all" | Status>("all");
  const [range, setRange] = useState<{ key: "all" | "7" | "30"; cutoff: number | null }>({ key: "all", cutoff: null });
  const [search, setSearch] = useState("");
  const [visible, setVisible] = useState(PAGE_SIZE);

  function statusOf(id: string): Status {
    if (errors[id]) return "failed";
    return results[id]?.queries.length ? "generated" : "missing";
  }

  async function runOne(promptId: string) {
    setPendingIds((prev) => new Set(prev).add(promptId));
    setErrors((prev) => ({ ...prev, [promptId]: "" }));
    const res = await generateFanOut(orgId, projectId, promptId);
    if (res.ok) {
      setResults((prev) => ({ ...prev, [promptId]: { queries: res.queries, updatedAt: new Date().toISOString() } }));
      setOpen((prev) => new Set(prev).add(promptId));
    } else {
      setErrors((prev) => ({ ...prev, [promptId]: res.error }));
    }
    setPendingIds((prev) => {
      const next = new Set(prev);
      next.delete(promptId);
      return next;
    });
  }

  function handleGenerate(promptId: string) {
    startTransition(() => runOne(promptId));
  }

  function handleGenerateMissing() {
    const missing = prompts.filter((p) => !results[p.id]?.queries.length).map((p) => p.id);
    if (!missing.length) return;
    setBatch({ done: 0, total: missing.length });
    startTransition(async () => {
      // One at a time - each call hits an AI engine.
      for (const [i, id] of missing.entries()) {
        await runOne(id);
        setBatch({ done: i + 1, total: missing.length });
      }
      setBatch(null);
    });
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return prompts.filter((p) => {
      const entry = results[p.id];
      const status: Status = errors[p.id] ? "failed" : entry?.queries.length ? "generated" : "missing";
      if (statusFilter !== "all" && status !== statusFilter) return false;
      if (range.cutoff !== null && !(entry?.updatedAt && new Date(entry.updatedAt).getTime() >= range.cutoff)) return false;
      if (q && !p.text.toLowerCase().includes(q) && !entry?.queries.some((s) => s.toLowerCase().includes(q))) return false;
      return true;
    });
  }, [prompts, results, errors, statusFilter, range, search]);

  const generatedCount = prompts.filter((p) => results[p.id]?.queries.length).length;
  const subQueryCount = prompts.reduce((s, p) => s + (results[p.id]?.queries.length ?? 0), 0);
  const missingCount = prompts.length - generatedCount;
  const shown = filtered.slice(0, visible);
  const hidden = filtered.length - shown.length;
  const updatedDates = prompts.map((p) => results[p.id]?.updatedAt).filter((d): d is string => Boolean(d)).sort();

  return (
    <div className="space-y-5">
      {/* Header band */}
      <div className="relative overflow-hidden page-heading-panel">
        <LogoMark accent={false} className="pointer-events-none absolute -right-8 -bottom-16 hidden h-72 w-auto text-text/[0.045] sm:block" />
        <div className="relative flex flex-wrap items-end justify-between gap-4 sm:gap-6 px-4 sm:px-6 py-6 sm:px-8 sm:py-7">
          <div className="min-w-0 max-w-2xl">
            <Eyebrow>Insights</Eyebrow>
            <div className="mt-2 flex items-center gap-3">
              <h1 className="font-display text-2xl sm:text-3xl leading-tight font-bold tracking-tight text-text">Query Fan-Out</h1>
              <BrandLogo name={brandName} domain={host} size="sm" />
            </div>
            <p className="mt-1.5 text-sm text-text-muted">
              The sub-queries a search-grounded AI assistant would run behind the scenes before answering each of {brandName}&apos;s tracked
              prompts - the searches you need to show up in.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2 text-[13px]">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-1 text-text-muted">
                <span className="font-semibold text-text tabular-nums">{generatedCount}</span> of {prompts.length} prompts mapped
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-1 text-text-muted">
                <span className="font-semibold text-text tabular-nums">{subQueryCount}</span> sub-queries
              </span>
              {generator && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-1 text-text-muted">
                  <EngineLogo id={generator.id} variant="brand" className="h-3.5 w-3.5 text-text" />
                  Generated with {generator.label}
                </span>
              )}
            </div>
          </div>

          {isTrial ? (
            <div className="flex flex-col items-start gap-2 sm:items-end">
              <Link
                href={`/orgs/${orgId}/billing`}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-text px-4 text-sm font-medium text-paper shadow-[0_8px_20px_-10px_rgba(23,26,31,0.6)] transition-opacity hover:opacity-90"
              >
                <Sparkles className="h-4 w-4" />
                Upgrade to generate
              </Link>
              <p className="text-xs text-text-muted">Query fan-out is available on paid plans.</p>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleGenerateMissing}
              disabled={batch !== null || missingCount === 0 || prompts.length === 0}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-text px-4 text-sm font-medium text-paper shadow-[0_8px_20px_-10px_rgba(23,26,31,0.6)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {batch ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {batch
                ? `Generating ${Math.min(batch.done + 1, batch.total)} of ${batch.total}…`
                : missingCount === 0
                  ? "All prompts mapped"
                  : `Generate missing (${missingCount})`}
            </button>
          )}
        </div>
      </div>

      {prompts.length === 0 ? (
        <div className={`${panelClass} p-4 sm:p-6`}>
          <EmptyState title="No prompts tracked yet" description="Add prompts before generating fan-out queries.">
            <Link href={`${base}/prompts`} className="inline-flex items-center gap-1 text-sm font-medium text-text hover:underline">
              Add prompts
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </EmptyState>
        </div>
      ) : (
        <>
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <SelectMenu
                label={statusFilter === "all" ? "All statuses" : STATUS_META[statusFilter].label}
                value={statusFilter}
                onSelect={(v) => {
                  setStatusFilter(v as "all" | Status);
                  setVisible(PAGE_SIZE);
                }}
                options={[
                  { value: "all", label: "All statuses" },
                  ...(Object.keys(STATUS_META) as Status[]).map((k) => ({ value: k, label: STATUS_META[k].label })),
                ]}
              />
              <SelectMenu
                label={
                  <span className="flex items-center gap-2">
                    <CalendarDays className="h-4 w-4 text-text-faint" />
                    {range.key === "all" && updatedDates.length ? (
                      <>
                        {formatDate(updatedDates[0])}
                        <span className="text-text-faint">→</span>
                        {formatDate(updatedDates[updatedDates.length - 1])}
                      </>
                    ) : range.key === "all" ? (
                      "All time"
                    ) : (
                      `Updated in last ${range.key} days`
                    )}
                  </span>
                }
                value={range.key}
                onSelect={(v) => {
                  setRange({ key: v as "all" | "7" | "30", cutoff: v === "all" ? null : Date.now() - Number(v) * 86_400_000 });
                  setVisible(PAGE_SIZE);
                }}
                options={[
                  { value: "all", label: "All time" },
                  { value: "7", label: "Updated in last 7 days" },
                  { value: "30", label: "Updated in last 30 days" },
                ]}
              />
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-text-faint" />
              <input
                type="text"
                placeholder="Search prompts and sub-queries…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setVisible(PAGE_SIZE);
                }}
                className="h-9 w-full rounded-xl border border-line bg-paper pr-3 pl-8 text-[13px] text-text placeholder:text-text-faint focus:border-text-faint focus:outline-none"
              />
            </div>
          </div>

          {/* Prompt list */}
          {filtered.length === 0 ? (
            <div className={`${panelClass} p-4 sm:p-6`}>
              <EmptyState title="No prompts match" description="Try a different filter or search." />
            </div>
          ) : (
            <div className="space-y-2.5">
              {shown.map((prompt) => {
                const entry = results[prompt.id];
                const queries = entry?.queries ?? [];
                const isOpen = open.has(prompt.id);
                const isPending = pendingIds.has(prompt.id);
                const error = errors[prompt.id];
                const status = statusOf(prompt.id);
                const meta = STATUS_META[status];
                const toggle = () =>
                  setOpen((prev) => {
                    const next = new Set(prev);
                    if (next.has(prompt.id)) next.delete(prompt.id);
                    else next.add(prompt.id);
                    return next;
                  });

                return (
                  <div key={prompt.id} className={`${panelClass} overflow-hidden transition-shadow ${isOpen ? "shadow-[0_10px_30px_-20px_rgba(23,26,31,0.35)]" : ""}`}>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3.5 sm:px-5">
                      <button type="button" onClick={toggle} aria-expanded={isOpen} className="flex min-w-0 flex-1 items-center gap-3.5 text-left">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line bg-canvas/60 text-text-muted">
                          <Search className="h-4 w-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-medium text-text">{prompt.text}</span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-text-muted">
                            {entry?.updatedAt ? <span>Last updated {formatDate(entry.updatedAt)}</span> : <span>Not generated yet</span>}
                            <span className="text-text-faint">·</span>
                            <span className="tabular-nums">
                              {queries.length} sub-quer{queries.length === 1 ? "y" : "ies"}
                            </span>
                          </span>
                        </span>
                      </button>

                      <div className="flex shrink-0 items-center gap-3 pl-[54px] sm:pl-0">
                        {isPending ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-canvas px-2.5 py-1 text-xs font-medium text-text">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            Generating
                          </span>
                        ) : (
                          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${meta.className}`}>
                            <meta.icon className="h-3 w-3" />
                            {meta.label}
                          </span>
                        )}
                        <Link
                          href={`${base}/prompts/${prompt.id}`}
                          className="hidden items-center gap-1 text-[13px] font-medium text-text-muted transition-colors hover:text-text sm:inline-flex"
                        >
                          View prompt
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          type="button"
                          onClick={toggle}
                          aria-label={isOpen ? "Collapse" : "Expand"}
                          className="grid h-8 w-8 place-items-center rounded-lg text-text-muted transition-colors hover:bg-canvas hover:text-text"
                        >
                          <ChevronDown className={`h-4 w-4 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                        </button>
                      </div>
                    </div>

                    {isOpen && (
                      <div className="border-t border-line bg-canvas/40 px-4 py-4 sm:px-5 sm:pl-[74px]">
                        {error && <PlanLimitWatcher message={error} />}
                        {error && (
                          <p className="mb-3 flex items-start gap-2 rounded-lg bg-red-wash px-3 py-2 text-xs text-red">
                            <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            {error}
                          </p>
                        )}

                        {queries.length > 0 ? (
                          <ol className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-paper">
                            {queries.map((q, i) => (
                              <li key={i} className="group flex items-center gap-3 px-3 py-2">
                                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-canvas text-[11px] font-medium text-text-muted tabular-nums">
                                  {i + 1}
                                </span>
                                <span className="min-w-0 flex-1 text-sm text-text">{q}</span>
                                <span className="flex items-center opacity-60 transition-opacity group-hover:opacity-100">
                                  <CopyButton text={q} label="Copy sub-query" />
                                  <a
                                    href={`https://www.google.com/search?q=${encodeURIComponent(q)}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    aria-label="Search this on Google"
                                    title="Search this on Google"
                                    className="grid h-7 w-7 place-items-center rounded-md text-text-faint transition-colors hover:bg-canvas hover:text-text"
                                  >
                                    <ExternalLink className="h-3.5 w-3.5" />
                                  </a>
                                </span>
                              </li>
                            ))}
                          </ol>
                        ) : (
                          <p className="text-sm text-text-muted">
                            {isTrial
                              ? "Upgrade to a paid plan to map the searches behind this prompt."
                              : "No sub-queries yet - generate them to see what an AI assistant searches for before answering."}
                          </p>
                        )}

                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          {!isTrial && (
                            <button
                              type="button"
                              onClick={() => handleGenerate(prompt.id)}
                              disabled={isPending || batch !== null}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-paper px-3 text-xs font-medium text-text transition-colors hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              {isPending ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : queries.length ? (
                                <RefreshCw className="h-3.5 w-3.5" />
                              ) : (
                                <Sparkles className="h-3.5 w-3.5" />
                              )}
                              {isPending ? "Generating…" : queries.length ? "Regenerate" : "Generate"}
                            </button>
                          )}
                          {queries.length > 1 && (
                            <button
                              type="button"
                              onClick={() => navigator.clipboard?.writeText(queries.join("\n"))}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-text-muted transition-colors hover:bg-paper hover:text-text"
                            >
                              <Copy className="h-3.5 w-3.5" />
                              Copy all
                            </button>
                          )}
                          <Link
                            href={`${base}/prompts/${prompt.id}`}
                            className="inline-flex h-8 items-center gap-1 rounded-lg px-3 text-xs font-medium text-text-muted transition-colors hover:bg-paper hover:text-text sm:hidden"
                          >
                            View prompt
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {hidden > 0 && (
                <button
                  type="button"
                  onClick={() => setVisible((v) => v + PAGE_SIZE)}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-canvas/60 px-5 py-3.5 text-sm font-medium text-text transition-colors hover:bg-canvas"
                >
                  <span className="flex items-center gap-2.5">
                    <PlusCircle className="h-4 w-4 text-text-muted" />
                    View older queries ({hidden})
                  </span>
                  <ChevronDown className="h-4 w-4 text-text-muted" />
                </button>
              )}
            </div>
          )}
        </>
      )}

      {/* Recent sources */}
      {recentSources.length > 0 && (
        <div className={`${panelClass} p-4 sm:p-6`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Eyebrow>Recent sources AI engines cited</Eyebrow>
            <Link href={`${base}/citations`} className="inline-flex items-center gap-1 text-[13px] font-medium text-text-muted hover:text-text">
              All citations
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="mt-3 divide-y divide-line">
            {recentSources.map((d, i) => {
              const engine = d.engineId in ENGINE_META ? (d.engineId as EngineId) : null;
              return (
                <div key={`${d.checkId}-${i}`} className="flex items-start gap-3 py-3">
                  <BrandLogo name={d.domain} domain={hostOf(d.domain)} size="sm" />
                  <div className="min-w-0 flex-1">
                    <a
                      href={d.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group inline-flex max-w-full items-center gap-1.5 text-sm font-medium text-text"
                    >
                      <span className="truncate underline-offset-4 group-hover:underline">{d.title || d.domain}</span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0 text-text-faint group-hover:text-text" />
                    </a>
                    <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-text-muted">
                      <span className="truncate">cited answering &ldquo;{d.promptText}&rdquo;</span>
                      <span className="text-text-faint">-</span>
                      {engine && <EngineLogo id={engine} variant="brand" className="h-3 w-3 shrink-0 text-text" />}
                      <span className="shrink-0">{engine ? ENGINE_META[engine].label : d.engineId}</span>
                    </p>
                  </div>
                  <span suppressHydrationWarning className="shrink-0 pt-0.5 text-xs text-text-faint tabular-nums">
                    {new Date(d.runAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Next steps */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className={`${panelClass} flex items-start gap-4 p-5`}>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line text-text">
            <FileText className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold text-text">Content &amp; citations</h3>
            <p className="mt-1 text-sm text-text-muted">
              {ownDomainPct === null ? (
                "No citations tracked yet - only some engines (e.g. Perplexity) return them."
              ) : (
                <>
                  <span className="text-text">{host ?? "Your domain"}</span> appears in{" "}
                  <span className="font-semibold text-text">{ownDomainPct}%</span> of tracked citations.
                  {ownDomainPct < 15 && " Publishing content that answers these sub-queries directly would help."}
                </>
              )}
            </p>
            <Link href={`${base}/citations`} className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-text hover:underline">
              View citations
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
        <div className={`${panelClass} flex items-start gap-4 p-5`}>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line text-text">
            {opportunityCount > 0 ? <TrendingDown className="h-4 w-4" /> : <Globe className="h-4 w-4" />}
          </span>
          <div className="min-w-0">
            <h3 className="flex items-center gap-2 text-[15px] font-semibold text-text">
              Competitor gaps
              {opportunityCount > 0 && (
                <span className="rounded-full bg-red-wash px-2 py-0.5 text-xs font-semibold text-red tabular-nums">{opportunityCount}</span>
              )}
            </h3>
            <p className="mt-1 text-sm text-text-muted">
              {opportunityCount === 0
                ? "No prompts where a competitor is meaningfully ahead of you right now."
                : `${opportunityCount} prompt${opportunityCount === 1 ? "" : "s"} where a competitor currently outranks you.`}
            </p>
            <Link href={`${base}/opportunities`} className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-text hover:underline">
              View opportunities
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

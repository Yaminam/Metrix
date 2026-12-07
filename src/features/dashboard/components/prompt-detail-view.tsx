"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ChevronDown, ExternalLink } from "lucide-react";
import { Card, EmptyState, SectionEyebrow, StatCard } from "@/components/ui/app-kit";
import { LineChart } from "@/components/charts/line-chart";
import { CATEGORY_COLORS } from "@/lib/prompts/templates";
import { ENGINE_META, type EngineId } from "@/config/engines";
import { FormattedResponse } from "@/components/answer/formatted-response";
import type { PromptDetailMetrics, PromptRun } from "@/lib/metrics/prompt-detail";

const WINDOW_OPTIONS = [
  { value: 7, label: "Last 7 days" },
  { value: 30, label: "Last 30 days" },
  { value: 90, label: "Last 90 days" },
];

const noopSubscribe = () => () => {};

const SENTIMENT_STYLES: Record<string, string> = {
  positive: "bg-signal-wash text-signal-strong",
  neutral: "bg-canvas text-text-muted",
  negative: "bg-red-wash text-red",
};

function RunRow({
  run,
  brandName,
  brandNames,
  competitorNames,
}: {
  run: PromptRun;
  brandName: string;
  brandNames: string[];
  competitorNames: string[];
}) {
  const [open, setOpen] = useState(false);
  // Format the run time only after mount: server and browser time zones differ.
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const engineMeta = ENGINE_META[run.engineId];

  return (
    <div className="rounded-lg border border-line bg-paper">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left text-sm"
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: engineMeta?.colorVar }} />
          <span className="font-medium text-text">{engineMeta?.label ?? run.engineId}</span>
          <span className="text-text-faint">
            {mounted
              ? new Date(run.runAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
              : null}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {run.mentioned === null ? (
            <span className="rounded-full bg-canvas px-2 py-0.5 text-xs text-text-faint">not analyzed</span>
          ) : run.mentioned ? (
            <span className="rounded-full bg-signal-wash px-2 py-0.5 text-xs font-medium text-signal-strong">
              mentioned{run.position ? ` · #${run.position}` : ""}
            </span>
          ) : (
            <span className="rounded-full bg-canvas px-2 py-0.5 text-xs text-text-faint">not mentioned</span>
          )}
          {run.sentiment && (
            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${SENTIMENT_STYLES[run.sentiment]}`}>
              {run.sentiment}
            </span>
          )}
          <ChevronDown className={`h-3.5 w-3.5 text-text-faint transition-transform ${open ? "rotate-180" : ""}`} />
        </span>
      </button>

      {open && (
        <div className="border-t border-line px-4 py-3">
          {run.rawText ? (
            <>
              <div className="mb-2.5 flex flex-wrap items-center gap-3 text-[11px] text-text-faint">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded bg-signal-wash" />
                  Your brand
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded bg-amber-wash" />
                  Competitor
                </span>
              </div>
              <FormattedResponse text={run.rawText} brandNames={brandNames} competitorNames={competitorNames} />
            </>
          ) : (
            <p className="text-sm text-text-faint">(no response text stored)</p>
          )}
          {run.citations.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {run.citations.map((c) => (
                <a
                  key={c.url}
                  href={c.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-xs text-text-muted hover:border-text-faint hover:text-text"
                >
                  <ExternalLink className="h-3 w-3" />
                  {c.title || new URL(c.url).hostname}
                </a>
              ))}
            </div>
          )}
          {!run.mentioned && (
            <p className="mt-2 text-xs text-text-faint">{brandName} was not mentioned in this response.</p>
          )}
        </div>
      )}
    </div>
  );
}

export function PromptDetailView({
  orgId,
  projectId,
  brandName,
  brandNames,
  competitorNames,
  prompt,
  enabledEngines,
  metrics,
  windowDays,
}: {
  orgId: string;
  projectId: string;
  brandName: string;
  brandNames: string[];
  competitorNames: string[];
  prompt: { id: string; text: string; category: string | null };
  enabledEngines: { id: EngineId; label: string; colorVar: string }[];
  metrics: PromptDetailMetrics;
  windowDays: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [platform, setPlatform] = useState<EngineId | null>(null);
  const [onlyMentions, setOnlyMentions] = useState(false);

  function setWindow(days: number) {
    router.push(`${pathname}?window=${days}`);
  }

  const filteredRuns = metrics.runs.filter((r) => {
    if (platform && r.engineId !== platform) return false;
    if (onlyMentions && !r.mentioned) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={`/orgs/${orgId}/projects/${projectId}/prompts`}
          className="inline-flex items-center gap-1.5 text-sm text-text-muted hover:text-text"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Prompts
        </Link>
        <h1 className="mt-3 text-xl font-semibold text-text">&quot;{prompt.text}&quot;</h1>
        <p className="mt-1 flex items-center gap-2 text-sm text-text-muted">
          {metrics.runsCount} run{metrics.runsCount === 1 ? "" : "s"} this period
          {prompt.category && (
            <>
              <span className="text-text-faint">·</span>
              <span
                className="rounded-full px-2 py-0.5 text-xs font-medium"
                style={{
                  color: CATEGORY_COLORS[prompt.category],
                  backgroundColor: `color-mix(in srgb, ${CATEGORY_COLORS[prompt.category]} 14%, transparent)`,
                }}
              >
                {prompt.category}
              </span>
            </>
          )}
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <select
          value={platform ?? ""}
          onChange={(e) => setPlatform((e.target.value || null) as EngineId | null)}
          className="rounded-lg border border-line bg-paper px-3 py-2 text-sm text-text focus:border-signal focus:outline-none"
        >
          <option value="">All platforms</option>
          {enabledEngines.map((e) => (
            <option key={e.id} value={e.id}>
              {e.label}
            </option>
          ))}
        </select>
        <select
          value={windowDays}
          onChange={(e) => setWindow(Number(e.target.value))}
          className="rounded-lg border border-line bg-paper px-3 py-2 text-sm text-text focus:border-signal focus:outline-none"
        >
          {WINDOW_OPTIONS.map((w) => (
            <option key={w.value} value={w.value}>
              {w.label}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <StatCard label="Visibility score" value={metrics.detectionRate !== null ? `${metrics.detectionRate}%` : "-"} />
        <StatCard label="Answer quality score" value={metrics.visibilityScore !== null ? String(metrics.visibilityScore) : "-"} />
        <StatCard label="Top 3 visibility" value={metrics.top3Rate !== null ? `${metrics.top3Rate}%` : "-"} />
        <StatCard label="Avg position" value={metrics.avgPosition !== null ? String(metrics.avgPosition) : "-"} />
        <StatCard label="Total mentions" value={String(metrics.totalMentions)} />
      </div>

      <Card className="p-5">
        <SectionEyebrow>Answer quality trend</SectionEyebrow>
        {metrics.trend.length > 0 ? (
          <div className="mt-4">
            <LineChart
              dates={metrics.trend.map((t) => t.date)}
              series={[{ id: "quality", label: "Answer quality", color: "var(--color-signal-strong)", values: metrics.trend.map((t) => t.value), emphasize: true }]}
              height={220}
            />
          </div>
        ) : (
          <div className="mt-4">
            <EmptyState title="No trend data" description="No trend data for the selected period." />
          </div>
        )}
      </Card>

      <Card className="p-5">
        <SectionEyebrow>Visibility per AI provider</SectionEyebrow>
        {metrics.perEngine.length > 0 ? (
          <div className="mt-4 space-y-2.5">
            {metrics.perEngine.map((e) => (
              <div key={e.id} className="flex items-center gap-3">
                <span className="w-20 shrink-0 text-xs text-text-muted">{e.label}</span>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-canvas">
                  <div className="h-full rounded-full" style={{ width: `${e.visibility}%`, backgroundColor: e.colorVar }} />
                </div>
                <span className="w-10 shrink-0 text-right font-mono text-xs text-text-faint">{e.visibility}%</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-4">
            <EmptyState title="No per-LLM data" description="No per-LLM data for the selected period." />
          </div>
        )}
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="p-5">
          <SectionEyebrow>Competitors on this prompt</SectionEyebrow>
          {metrics.competitors.length > 0 ? (
            <ul className="mt-3 space-y-2">
              {metrics.competitors.map((c) => (
                <li key={c.name} className="flex items-center justify-between text-sm">
                  <span className="text-text">{c.name}</span>
                  <span className="font-mono text-xs text-text-faint">{c.mentions} mention{c.mentions === 1 ? "" : "s"}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-4">
              <EmptyState title="No competitors found" description="No other brands found in responses for this prompt." />
            </div>
          )}
        </Card>

        <Card className="p-5">
          <SectionEyebrow>Cited domains on this prompt</SectionEyebrow>
          {metrics.citedDomains.length > 0 ? (
            <ul className="mt-3 space-y-2">
              {metrics.citedDomains.map((d) => (
                <li key={d.domain} className="flex items-center justify-between text-sm">
                  <span className="truncate font-mono text-text">{d.domain}</span>
                  <span className="font-mono text-xs text-text-faint">{d.count} citation{d.count === 1 ? "" : "s"}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-4">
              <EmptyState title="No citations found" description="No citations found for this prompt." />
            </div>
          )}
        </Card>
      </div>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionEyebrow>Prompt runs</SectionEyebrow>
          <label className="flex items-center gap-2 text-xs text-text-muted">
            <input
              type="checkbox"
              checked={onlyMentions}
              onChange={(e) => setOnlyMentions(e.target.checked)}
              className="rounded border-line accent-signal"
            />
            Show only {brandName} mentions
          </label>
        </div>

        <div className="mt-3 space-y-2">
          {filteredRuns.length > 0 ? (
            filteredRuns.map((r) => (
              <RunRow key={r.id} run={r} brandName={brandName} brandNames={brandNames} competitorNames={competitorNames} />
            ))
          ) : (
            <Card className="p-4 sm:p-6">
              <EmptyState
                title="No runs found"
                description="Runs appear here after you run a check that includes this prompt."
              />
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, ChevronDown, CircleAlert, Clock, Eye, ListChecks, Sparkles } from "lucide-react";
import { GROUPS, type Improvement, type ImprovementGroup, type ImprovementStatus, type Priority } from "@/lib/improvements/catalog";
import { panelClass } from "@/features/dashboard/components/metric-bits";

const PRIORITY_STYLE: Record<Priority, string> = {
  high: "bg-red-wash text-red",
  medium: "bg-amber-wash text-amber",
  low: "bg-canvas text-text-muted",
};
const PRIORITY_LABEL: Record<Priority, string> = { high: "High priority", medium: "Medium", low: "Low" };

const STATUS_META: Record<ImprovementStatus, { label: string; icon: React.ComponentType<{ className?: string }>; style: string }> = {
  todo: { label: "To do", icon: CircleAlert, style: "text-red" },
  review: { label: "Review yourself", icon: Eye, style: "text-text-muted" },
  done: { label: "Already good", icon: CheckCircle2, style: "text-chart-positive" },
};

type StatusFilter = "all" | ImprovementStatus;

function Stat({ icon: Icon, label, value, caption }: { icon: React.ComponentType<{ className?: string }>; label: string; value: React.ReactNode; caption: string }) {
  return (
    <div className={`${panelClass} p-5`}>
      <p className="flex items-center gap-2.5 text-[11px] font-semibold tracking-[0.12em] text-text-muted uppercase">
        <span className="grid h-7 w-7 place-items-center rounded-lg border border-line text-text">
          <Icon className="h-3.5 w-3.5" />
        </span>
        {label}
      </p>
      <p className="font-display mt-3 text-3xl leading-none font-bold tracking-tight text-text tabular-nums">{value}</p>
      <p className="mt-2 text-xs text-text-muted">{caption}</p>
    </div>
  );
}

function Card({ item, base }: { item: Improvement; base: string }) {
  const status = STATUS_META[item.status];
  const StatusIcon = status.icon;
  return (
    <li>
      <details className="group rounded-2xl border border-line bg-paper open:shadow-[0_8px_24px_-18px_rgba(23,26,31,0.4)]">
        <summary className="flex cursor-pointer list-none items-start gap-3 p-4 marker:content-none [&::-webkit-details-marker]:hidden">
          <StatusIcon className={`mt-0.5 h-4.5 w-4.5 shrink-0 ${status.style}`} aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="text-[14.5px] leading-snug font-semibold text-text">{item.title}</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11.5px]">
              {item.status !== "done" && <span className={`rounded-full px-2 py-0.5 font-medium ${PRIORITY_STYLE[item.priority]}`}>{PRIORITY_LABEL[item.priority]}</span>}
              <span className="inline-flex items-center gap-1 rounded-full bg-canvas px-2 py-0.5 text-text-muted">
                <Clock className="h-3 w-3" aria-hidden />
                {item.effort}
              </span>
              <span className="rounded-full bg-canvas px-2 py-0.5 text-text-muted">{item.group}</span>
              <span className="text-text-faint">{item.source}</span>
            </div>
          </div>
          <ChevronDown className="mt-1 h-4 w-4 shrink-0 text-text-faint transition-transform group-open:rotate-180" aria-hidden />
        </summary>

        <div className="space-y-3 border-t border-line px-4 pt-3.5 pb-4 pl-11">
          <p className="text-[13px] leading-relaxed text-text-muted">{item.why}</p>
          {item.steps.length > 0 && (
            <div>
              <p className="text-[11px] font-semibold tracking-[0.1em] text-text-muted uppercase">{item.status === "done" ? "Keep it this way" : "What to do"}</p>
              <ol className="mt-1.5 list-decimal space-y-1.5 pl-4 text-[13px] leading-snug text-text marker:text-text-faint">
                {item.steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
            </div>
          )}
          <div className="rounded-lg border border-chart-positive/25 bg-chart-positive/8 px-3 py-2 text-[12.5px] text-text">
            <span className="font-semibold text-chart-positive">What to expect: </span>
            {item.impact}
          </div>
          {item.href && (
            <Link href={`${base}${item.href}`} className="group/link inline-flex items-center gap-1 text-[12.5px] font-medium text-text underline-offset-4 hover:underline">
              {item.cta ?? "Open"}
              <ArrowRight className="h-3 w-3 transition-transform group-hover/link:translate-x-0.5" aria-hidden />
            </Link>
          )}
        </div>
      </details>
    </li>
  );
}

export function ImprovementsView({
  orgId,
  projectId,
  brandName,
  items,
  readinessScore,
  hasChecks,
}: {
  orgId: string;
  projectId: string;
  brandName: string;
  items: Improvement[];
  readinessScore: { score: number; grade: string; at: string } | null;
  hasChecks: boolean;
}) {
  const base = `/orgs/${orgId}/projects/${projectId}`;
  const [group, setGroup] = useState<ImprovementGroup | "all">("all");
  const [status, setStatus] = useState<StatusFilter>("all");

  const counts = useMemo(
    () => ({
      todo: items.filter((i) => i.status === "todo").length,
      review: items.filter((i) => i.status === "review").length,
      done: items.filter((i) => i.status === "done").length,
      high: items.filter((i) => i.status === "todo" && i.priority === "high").length,
    }),
    [items],
  );
  const shown = items.filter((i) => (group === "all" || i.group === group) && (status === "all" || i.status === status));

  const chip = (active: boolean) =>
    `rounded-full border px-3 py-1.5 text-[13px] font-medium transition-colors ${active ? "border-text bg-text text-paper" : "border-line bg-paper text-text-muted hover:text-text"}`;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl leading-tight font-bold tracking-tight text-text sm:text-3xl">Improvements</h1>
        <p className="mt-1 max-w-2xl text-sm text-text-muted">
          Everything that can make {brandName} easier for AI assistants to find, understand and name. Items marked <span className="font-medium text-text">To do</span> come from your own
          scan and checks; <span className="font-medium text-text">Review yourself</span> items are proven practices we can&apos;t measure for you.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={CircleAlert} label="High priority" value={counts.high} caption="Measured problems to fix first" />
        <Stat icon={ListChecks} label="To do" value={counts.todo} caption="Found in your scan and checks" />
        <Stat icon={Eye} label="To review" value={counts.review} caption="Best practices to check yourself" />
        <Stat
          icon={Sparkles}
          label="Readiness score"
          value={readinessScore ? `${readinessScore.score}` : "-"}
          caption={readinessScore ? `${readinessScore.grade} · from your latest scan` : "Run the AI readiness scan"}
        />
      </div>

      {!hasChecks && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber/30 bg-amber-wash px-4 py-3 text-sm text-text">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber" aria-hidden />
          <span>
            You haven&apos;t run a check yet, so the items based on your own answers are missing. Run one from the Overview and this list will add them.
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by area">
        <button type="button" onClick={() => setGroup("all")} className={chip(group === "all")}>
          All areas
        </button>
        {GROUPS.map((g) => (
          <button key={g.id} type="button" onClick={() => setGroup(g.id)} className={chip(group === g.id)} title={g.blurb}>
            {g.id} <span className="tabular-nums opacity-70">{items.filter((i) => i.group === g.id).length}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by status">
        {([["all", "Everything"], ["todo", `To do (${counts.todo})`], ["review", `To review (${counts.review})`], ["done", `Already good (${counts.done})`]] as [StatusFilter, string][]).map(([id, label]) => (
          <button key={id} type="button" onClick={() => setStatus(id)} className={chip(status === id)}>
            {label}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className={`${panelClass} p-8 text-center text-sm text-text-muted`}>Nothing in this view. Try another area or status.</div>
      ) : (
        <ul className="space-y-3">
          {shown.map((item) => (
            <Card key={item.id} item={item} base={base} />
          ))}
        </ul>
      )}
    </div>
  );
}

"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw } from "lucide-react";
import { recheckReadiness } from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/readiness/actions";
import { ReportBody } from "@/features/readiness/components/report-view";
import type { StoredCheck } from "@/server/readiness/project";

function Trend({ points }: { points: { score: number; at: string }[] }) {
  if (points.length < 2) return null;
  const w = 160;
  const h = 40;
  const step = w / (points.length - 1);
  const path = points.map((p, i) => `${i === 0 ? "M" : "L"}${(i * step).toFixed(1)},${(h - (p.score / 100) * h).toFixed(1)}`).join(" ");
  const first = points[0].score;
  const last = points[points.length - 1].score;
  const delta = last - first;
  return (
    <div className="flex items-center gap-3">
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Score trend over the last ${points.length} checks, from ${first} to ${last}`} className="shrink-0 overflow-visible">
        <path d={path} fill="none" stroke="var(--color-text)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <p className="text-[12.5px] text-text-muted">
        Last {points.length} checks: <span className="font-medium text-text">{delta > 0 ? `+${delta}` : delta}</span> points
      </p>
    </div>
  );
}

function ago(iso: string) {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 2) return "just now";
  if (mins < 60) return `${mins} minutes ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 48) return `${hrs} hours ago`;
  return `${Math.round(hrs / 24)} days ago`;
}

export function ReadinessView({
  orgId,
  projectId,
  domains,
  latest,
  history,
}: {
  orgId: string;
  projectId: string;
  domains: string[];
  latest: StoredCheck[];
  history: Record<string, { score: number; at: string }[]>;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(latest[0]?.domain ?? domains[0] ?? "");

  const current = latest.find((r) => r.domain === active) ?? latest[0];

  function recheck() {
    setError(null);
    startTransition(async () => {
      const res = await recheckReadiness(orgId, projectId);
      if (!res.ok) setError(res.error);
      else router.refresh();
    });
  }

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[22px] font-semibold tracking-tight text-text">AI readiness</h1>
          <p className="mt-1 max-w-xl text-[13.5px] text-text-muted">
            Can AI assistants find, read and quote your site? This checks robots.txt for AI crawlers, llms.txt, your sitemap, page metadata and structured data. It does not use credits.
          </p>
        </div>
        <button
          type="button"
          onClick={recheck}
          disabled={pending || !domains.length}
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl bg-text px-4 text-[13.5px] font-medium text-paper transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          {current ? "Re-check" : "Run first check"}
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-lg border border-line bg-paper px-3.5 py-2.5 text-[13px] text-text-muted">
          {error}
        </p>
      )}

      {!domains.length && (
        <div className="mt-6 surface-panel p-6">
          <p className="text-[15px] font-semibold text-text">No website domain yet</p>
          <p className="mt-1 text-[13.5px] text-text-muted">Add your website in Brand settings and we will check it here.</p>
          <Link href={`/orgs/${orgId}/projects/${projectId}/settings`} className="mt-3 inline-flex text-[13.5px] font-medium text-text underline underline-offset-4">
            Open Brand settings
          </Link>
        </div>
      )}

      {domains.length > 0 && !current && (
        <div className="mt-6 surface-panel p-6">
          <p className="text-[15px] font-semibold text-text">Not checked yet</p>
          <p className="mt-1 text-[13.5px] text-text-muted">Run the first check to see how ready {domains.join(", ")} is for AI assistants.</p>
        </div>
      )}

      {current && (
        <>
          {latest.length > 1 && (
            <div role="tablist" aria-label="Domains" className="mt-6 flex flex-wrap gap-2">
              {latest.map((r) => (
                <button
                  key={r.domain}
                  role="tab"
                  aria-selected={r.domain === current.domain}
                  onClick={() => setActive(r.domain)}
                  className={`inline-flex min-h-10 items-center rounded-full border px-3.5 py-1.5 text-[12.5px] transition-colors sm:min-h-9 ${
                    r.domain === current.domain ? "border-text bg-text text-paper" : "border-line bg-paper text-text-muted hover:text-text"
                  }`}
                >
                  {r.domain} <span className="tabular-nums opacity-80">{r.score}</span>
                </button>
              ))}
            </div>
          )}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[12.5px] text-text-faint">Checked {ago(current.created_at)}</p>
            <Trend points={history[current.domain] ?? []} />
          </div>
          <ReportBody report={current.report} />
        </>
      )}
    </div>
  );
}

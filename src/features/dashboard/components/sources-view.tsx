"use client";

import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { EmptyState } from "@/components/ui/app-kit";
import { Eyebrow, panelClass } from "@/features/dashboard/components/metric-bits";
import { BrandFavicon, InsightFilters, NoRunsYet, PageHeader, TypeBadge } from "@/features/dashboard/components/insight-bits";
import { filterHref, periodLabel } from "@/lib/metrics/insight-filters";
import { domainTypeLabel, urlPath, type SourcesData } from "@/lib/metrics/sources";

export type SourcesTab = "domains" | "urls" | "gap";

const TAB_LABELS: Record<SourcesTab, string> = { domains: "Domains", urls: "URLs", gap: "Gap analysis" };

function DomainCell({ domain }: { domain: string }) {
  return (
    <a href={`https://${domain}`} target="_blank" rel="noopener noreferrer" className="group inline-flex min-w-0 items-center gap-2.5 text-text">
      <BrandFavicon name={domain} domain={domain} size={24} />
      <span className="truncate">{domain}</span>
      <ExternalLink className="h-3.5 w-3.5 shrink-0 text-text-faint transition-colors group-hover:text-text" />
    </a>
  );
}

function MiniBar({ pct, tone = "bg-text-faint" }: { pct: number; tone?: string }) {
  return (
    <span className="block h-2 w-full overflow-hidden rounded-full bg-canvas" aria-hidden>
      <span className={`block h-full rounded-full ${tone}`} style={{ width: `${Math.max(pct, 2)}%` }} />
    </span>
  );
}

export function SourcesView({
  orgId,
  projectId,
  days,
  engine,
  tab,
  params,
  data,
}: {
  orgId: string;
  projectId: string;
  days: number | null;
  engine: string | null;
  tab: SourcesTab;
  params: Record<string, string | undefined>;
  data: SourcesData;
}) {
  const base = `/orgs/${orgId}/projects/${projectId}`;
  const noSources = data.domains.length === 0;

  return (
    <div className="space-y-5">
      <PageHeader title="Sources" subtitle={`Where AI engines got their information - ${periodLabel(days).toLowerCase()}.`}>
        <InsightFilters days={days} engine={engine} params={params} />
      </PageHeader>

      <div role="tablist" aria-label="Sources views" className="flex gap-1 border-b border-line">
        {(Object.keys(TAB_LABELS) as SourcesTab[]).map((t) => (
          <Link
            key={t}
            role="tab"
            aria-selected={tab === t}
            href={filterHref(params, { tab: t === "domains" ? undefined : t })}
            scroll={false}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
              tab === t ? "border-text text-text" : "border-transparent text-text-muted hover:text-text"
            }`}
          >
            {TAB_LABELS[t]}
          </Link>
        ))}
      </div>

      {noSources && tab !== "gap" ? (
        <NoRunsYet
          base={base}
          title="Run a check to see which sites AI relies on"
          description={
            data.totalAnswers > 0
              ? "The answers in this period did not list any sources. Engines that search the web, like Perplexity, return them most reliably."
              : "Once your prompts have been answered, the sites and pages AI engines cite appear here."
          }
        />
      ) : tab === "domains" ? (
        <>
          {data.types.length > 0 && (
            <div className={`${panelClass} p-4 sm:p-6`}>
              <Eyebrow>Domain types</Eyebrow>
              <div className="mt-4 flex h-3 w-full overflow-hidden rounded-full bg-canvas" role="img" aria-label="Share of retrievals by domain type">
                {data.types.map((t, i) => (
                  <span
                    key={t.type}
                    title={`${t.label}: ${t.sharePct}%`}
                    className={t.type === "you" ? "bg-chart-positive" : "bg-text"}
                    style={{ width: `${t.sharePct}%`, opacity: t.type === "you" ? 1 : Math.max(0.2, 0.75 - i * 0.1) }}
                  />
                ))}
              </div>
              <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
                {data.types.map((t) => (
                  <li key={t.type} className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="text-text-muted">{t.label}</span>
                    <span className="font-medium text-text tabular-nums">{t.sharePct}%</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className={`${panelClass} overflow-hidden`}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-text-muted">
                    <th className="px-4 py-3 font-medium">Domain</th>
                    <th className="px-2 py-3 font-medium">Type</th>
                    <th className="px-2 py-3 text-right font-medium">Retrievals</th>
                    <th className="px-2 py-3 text-right font-medium">Citation rate</th>
                    <th className="w-40 px-4 py-3 font-medium" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {data.domains.map((d) => (
                    <tr key={d.domain} className={d.isOwn ? "bg-canvas" : "transition-colors hover:bg-canvas/50"}>
                      <td className="max-w-[16rem] px-4 py-2.5">
                        <DomainCell domain={d.domain} />
                      </td>
                      <td className="px-2 py-2.5">
                        <TypeBadge type={d.type} />
                      </td>
                      <td className="px-2 py-2.5 text-right text-text tabular-nums">{d.retrievals}</td>
                      <td className="px-2 py-2.5 text-right font-medium text-text tabular-nums">{d.citationRatePct}%</td>
                      <td className="px-4 py-2.5">
                        <MiniBar pct={d.barPct} tone={d.isOwn ? "bg-chart-positive" : "bg-text-faint"} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <p className="text-xs text-text-muted">
            Retrievals count every time a page from the domain was used. Citation rate is the share of answers that cite the domain at least once.
          </p>
        </>
      ) : tab === "urls" ? (
        <div className={`${panelClass} overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-text-muted">
                  <th className="px-4 py-3 font-medium">Page</th>
                  <th className="px-2 py-3 font-medium">URL type</th>
                  <th className="px-2 py-3 text-right font-medium">Retrievals</th>
                  <th className="px-4 py-3 text-right font-medium">Citation rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.urls.map((u) => (
                  <tr key={u.url} className="transition-colors hover:bg-canvas/50">
                    <td className="max-w-[24rem] px-4 py-2.5">
                      <a href={u.url} target="_blank" rel="noopener noreferrer" className="group flex min-w-0 items-center gap-2.5">
                        <BrandFavicon name={u.domain} domain={u.domain} size={24} />
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-text underline-offset-4 group-hover:underline">{u.title}</span>
                          <span className="block truncate text-xs text-text-muted">
                            {u.domain}
                            {urlPath(u.url)}
                          </span>
                        </span>
                      </a>
                    </td>
                    <td className="px-2 py-2.5">
                      <span className="inline-flex h-6 items-center rounded-md border border-line bg-canvas px-2 text-xs font-medium text-text-muted">
                        {domainTypeLabel(u.urlType)}
                      </span>
                    </td>
                    <td className="px-2 py-2.5 text-right text-text tabular-nums">{u.retrievals}</td>
                    <td className="px-4 py-2.5 text-right font-medium text-text tabular-nums">{u.citationRatePct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : data.gap.length === 0 ? (
        <div className={`${panelClass} p-4 sm:p-6`}>
          <EmptyState
            title="No gaps found"
            description={
              data.totalAnswers > 0
                ? "No source appears in answers where competitors are named and your brand is not. Nice work, or there is not enough data yet."
                : "Run a check first. Gaps show the sites cited when competitors appear and you do not."
            }
          >
            {data.totalAnswers === 0 && (
              <Link href={base} className="text-sm font-medium text-text underline underline-offset-4">
                Go to overview to run a check
              </Link>
            )}
          </EmptyState>
        </div>
      ) : (
        <div className={`${panelClass} p-4 sm:p-6`}>
          <Eyebrow>Where to get listed</Eyebrow>
          <p className="mt-2 text-sm text-text-muted">
            Sites cited in answers that name your competitors but not you. Getting mentioned or listed on these is the fastest way to appear.
          </p>
          <ol className="mt-4 divide-y divide-line">
            {data.gap.map((g, i) => (
              <li key={g.domain} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <span className="grid h-6 w-7 shrink-0 place-items-center rounded-md bg-canvas text-xs font-medium text-text-muted tabular-nums">{i + 1}</span>
                <div className="min-w-0 flex-1 basis-56">
                  <DomainCell domain={g.domain} />
                  <p className="mt-1 truncate text-xs text-text-muted">Competitors there: {g.competitors.join(", ") || "none named"}</p>
                </div>
                <TypeBadge type={g.type} />
                <span className="w-24 text-right text-sm font-medium text-text tabular-nums">
                  {g.gapAnswers} <span className="text-xs font-normal text-text-muted">{g.gapAnswers === 1 ? "answer" : "answers"}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

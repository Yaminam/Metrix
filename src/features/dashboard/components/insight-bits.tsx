"use client";

// Shared pieces for the Ranking, Sources and Chats pages.

import { useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { EmptyState } from "@/components/ui/app-kit";
import { EntityAvatar } from "@/components/ui/entity-avatar";
import { ENGINE_META, type EngineId } from "@/config/engines";
import { SelectMenu, panelClass, secondaryButtonClass } from "@/features/dashboard/components/metric-bits";
import { PERIOD_OPTIONS, engineLabel, engineOptions, faviconUrl, filterHref, logoHost, periodLabel, periodValue } from "@/lib/metrics/insight-filters";
import { domainTypeLabel } from "@/lib/metrics/sources";

/** Brand or domain favicon (plain img, per product rule) with a letter fallback. */
export function BrandFavicon({ name, domain, size = 24 }: { name: string; domain: string | null | undefined; size?: number }) {
  const [failed, setFailed] = useState(false);
  if (!domain || !logoHost(domain) || failed) {
    return <EntityAvatar name={name || "?"} size={size >= 32 ? "sm" : "xs"} />;
  }
  return (
    <span
      className="grid shrink-0 place-items-center overflow-hidden rounded-md border border-line bg-paper"
      style={{ width: size, height: size }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- remote favicon */}
      <img
        src={faviconUrl(domain)}
        alt={`${name} logo`}
        width={size - 8}
        height={size - 8}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        className="object-contain"
        onError={() => setFailed(true)}
      />
    </span>
  );
}

export function EngineBadge({ engineId }: { engineId: string }) {
  const meta = engineId in ENGINE_META ? ENGINE_META[engineId as EngineId] : null;
  return (
    <span className="inline-flex h-6 items-center gap-1.5 rounded-md border border-line bg-canvas px-2 text-xs font-medium text-text">
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: meta?.colorVar ?? "var(--color-text-faint)" }} />
      {engineLabel(engineId)}
    </span>
  );
}

export function TypeBadge({ type }: { type: string }) {
  const you = type === "you";
  return (
    <span
      className={`inline-flex h-6 items-center rounded-md px-2 text-xs font-medium ${
        you ? "bg-chart-positive/10 text-chart-positive" : "border border-line bg-canvas text-text-muted"
      }`}
    >
      {domainTypeLabel(type)}
    </span>
  );
}

/** Period and engine selects. They rewrite the query string and keep any other params. */
export function InsightFilters({
  days,
  engine,
  params,
  extra,
}: {
  days: number | null;
  engine: string | null;
  params: Record<string, string | undefined>;
  extra?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SelectMenu
        label={periodLabel(days)}
        value={periodValue(days)}
        options={PERIOD_OPTIONS.map((p) => ({
          value: p.value,
          label: p.label,
          href: filterHref(params, { days: p.value, page: undefined, chat: undefined }),
        }))}
      />
      <SelectMenu
        label={engine ? engineLabel(engine) : "All engines"}
        value={engine ?? "all"}
        options={engineOptions().map((o) => ({
          value: o.value,
          label: o.label,
          href: filterHref(params, { engine: o.value, page: undefined, chat: undefined }),
        }))}
      />
      {extra}
    </div>
  );
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-display text-2xl leading-tight font-bold tracking-tight text-text sm:text-3xl">{title}</h1>
        <p className="mt-1 text-sm text-text-muted">{subtitle}</p>
      </div>
      {children}
    </div>
  );
}

/** Customer-safe empty state that points back to the overview, where runs start. */
export function NoRunsYet({ base, title, description }: { base: string; title: string; description: string }) {
  return (
    <div className={`${panelClass} p-4 sm:p-6`}>
      <EmptyState title={title} description={description}>
        <Link href={base} className={secondaryButtonClass}>
          Go to overview to run a check
        </Link>
      </EmptyState>
    </div>
  );
}

export function Pager({ page, totalPages, hrefFor }: { page: number; totalPages: number; hrefFor: (page: number) => string }) {
  if (totalPages <= 1) return null;
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-3 pt-4 text-sm text-text-muted">
      <span className="tabular-nums">
        Page {page} of {totalPages}
      </span>
      <div className="flex gap-2">
        {page > 1 ? (
          <Link href={hrefFor(page - 1)} className={secondaryButtonClass}>
            <ChevronLeft className="h-4 w-4" />
            Previous
          </Link>
        ) : null}
        {page < totalPages ? (
          <Link href={hrefFor(page + 1)} className={secondaryButtonClass}>
            Next
            <ChevronRight className="h-4 w-4" />
          </Link>
        ) : null}
      </div>
    </nav>
  );
}

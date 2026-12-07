"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Coins } from "lucide-react";
import { getCreditsMeter } from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/run-panel-actions";
import { RUN_EVENT_FINISHED, formatCredits, type CreditsMeterData } from "@/features/runs/components/run-types";

function resetsText(iso: string | null, termActive: boolean | null | undefined) {
  if (termActive === false) return "Renew to get new credits";
  if (!iso) return "Credits renew with your plan";
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(d.getTime())) return "Credits renew with your plan";
  return `Resets ${d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}`;
}

/** Small "482 of 490 credits" gauge for the sidebar. Loads after the page so it never slows navigation. */
export function CreditsMeter({ orgId }: { orgId: string }) {
  const [data, setData] = useState<CreditsMeterData | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      getCreditsMeter(orgId)
        .then((d) => alive && setData(d))
        .catch(() => {});
    void load();
    window.addEventListener(RUN_EVENT_FINISHED, load);
    return () => {
      alive = false;
      window.removeEventListener(RUN_EVENT_FINISHED, load);
    };
  }, [orgId]);

  if (!data) return null;
  return <CreditsMeterCard orgId={orgId} data={data} />;
}

/** The gauge itself, without loading. Also used by the design previews. */
export function CreditsMeterCard({ orgId, data }: { orgId: string; data: CreditsMeterData }) {
  const left = Math.max(0, data.balance);
  const pct = data.allowance > 0 ? Math.min(100, Math.round((left / data.allowance) * 100)) : 0;
  const low = data.allowance > 0 && pct <= 15;

  return (
    <Link
      href={`/orgs/${orgId}/billing`}
      className="block rounded-xl border border-brand/15 bg-signal-wash/45 px-3 py-2.5 transition-colors hover:border-brand/30 hover:bg-signal-wash focus-visible:ring-2 focus-visible:ring-brand/30 focus-visible:outline-none group-data-[collapsible=icon]:hidden"
    >
      <span className="mb-2 flex items-center justify-between gap-2 text-[11px] font-medium text-text-muted"><span>Credits, shared across workspaces</span><ArrowUpRight aria-hidden className="size-3.5 text-brand" /></span>
      <span className="flex items-center gap-1.5 text-[12px] text-text-muted">
        <Coins className="h-3.5 w-3.5 shrink-0 text-brand" aria-hidden />
        {data.isTrial ? (
          <span className="min-w-0 truncate">
            <span className="text-[16px] font-semibold text-text tabular-nums">{formatCredits(left)}</span> credits left
          </span>
        ) : (
          <span className="min-w-0 truncate">
            <span className="text-[16px] font-semibold text-text tabular-nums">{formatCredits(left)}</span> <span className="text-[11px]">/ {formatCredits(data.allowance)} remaining</span>
          </span>
        )}
      </span>
      <span
        role="progressbar"
        aria-label="Credits left"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-canvas"
      >
        <span className={`block h-full rounded-full ${low ? "bg-amber" : "bg-brand"}`} style={{ width: `${pct}%` }} />
      </span>
      <span className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-text-faint">
        <span className="truncate">
          {data.isTrial
            ? data.trialDaysLeft !== null
              ? `${data.trialDaysLeft} day${data.trialDaysLeft === 1 ? "" : "s"} left in trial`
              : "Free trial"
            : `${resetsText(data.resetsAt, data.termActive)}${data.addonRemaining && data.addonRemaining > 0 ? ` · +${formatCredits(data.addonRemaining)} add-on` : ""}`}
        </span>
        <span className="shrink-0 font-medium text-brand">{low || data.isTrial ? "Get more" : "Billing"}</span>
      </span>
    </Link>
  );
}

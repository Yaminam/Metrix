"use client";

import Link from "next/link";
import { ArrowRight, Gauge, Lightbulb, MessageSquareText, Plus, Quote, Users, X } from "lucide-react";
import type { RealMetrics } from "@/lib/metrics/real-metrics";
import type { EngineId } from "@/config/engines";
import { EngineLogo } from "@/components/brand/engine-logo";

/**
 * Overview when checks ran but AI named the brand in none of the answers. A row of zero tiles says
 * nothing useful, so this turns the 0% into the starting line: what was asked, who AI named instead,
 * which sources it leans on, and the three things to do next.
 */
export function ZeroVisibilityHero({
  brandName,
  base,
  metrics,
  engines,
  competitorCount,
}: {
  brandName: string;
  base: string;
  metrics: RealMetrics;
  engines: { id: EngineId; label: string }[];
  competitorCount: number;
}) {
  const answers = metrics.resultsTotal;
  const asked = metrics.promptMetrics.filter((p) => p.outOf > 0).slice(0, 5);
  const named = metrics.shareOfVoice.filter((s) => s.name !== brandName && s.pct > 0).slice(0, 4);
  const sources = metrics.citationLeaderboard.slice(0, 4);
  const engineNames = engines.map((e) => e.label).join(", ") || "AI";
  const dots = Math.min(answers, 24);

  return (
    <section className="surface-panel hero-glow relative overflow-hidden">
      <div className="grid lg:grid-cols-12">
        {/* Left: the baseline, and what was asked */}
        <div className="p-5 sm:p-7 lg:col-span-7">
          <p className="inline-flex items-center gap-2 rounded-full border border-amber/30 bg-amber-wash px-2.5 py-1 text-[11px] font-semibold tracking-[0.12em] text-amber uppercase">
            <span className="h-1.5 w-1.5 rounded-full bg-amber" />
            Not mentioned yet
          </p>
          <h2 className="font-display mt-4 max-w-[22ch] text-[28px] leading-[1.1] font-bold tracking-[-0.03em] text-balance text-text sm:text-[34px]">
            AI doesn&apos;t name {brandName} yet.
          </h2>
          <p className="mt-2.5 max-w-[52ch] text-[14px] leading-relaxed text-text-muted">
            We asked {engineNames} the questions your buyers ask. {brandName} wasn&apos;t in any of the {answers} answer{answers === 1 ? "" : "s"}.
            Most brands start here: this is your baseline, and every change from now on is measured against it.
          </p>

          {/* Every answer as a dot: none of them name the brand yet */}
          <div className="mt-5 flex items-center gap-3">
            <div className="flex flex-wrap gap-1.5" aria-hidden>
              {Array.from({ length: dots }, (_, i) => (
                <span key={i} className="h-3 w-3 rounded-[4px] border border-line bg-canvas" />
              ))}
            </div>
            <span className="text-[12.5px] text-text-muted tabular-nums">
              <span className="font-semibold text-text">0</span> of {answers} answers name you
            </span>
          </div>

          {asked.length > 0 && (
            <ul className="mt-5 space-y-1.5">
              {asked.map((p) => (
                <li key={p.id}>
                  <Link
                    href={`${base}/chats`}
                    className="group flex items-center gap-3 rounded-xl border border-line/70 bg-paper/60 px-3 py-2.5 transition-colors hover:border-text-faint/40 hover:bg-paper"
                  >
                    <MessageSquareText className="h-4 w-4 shrink-0 text-text-faint" />
                    <span className="min-w-0 flex-1 truncate text-[13.5px] text-text">{p.text}</span>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-canvas px-2 py-0.5 text-[11.5px] font-medium text-text-muted tabular-nums">
                      <X className="h-3 w-3" />
                      {p.hits}/{p.outOf}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-2">
            <Link
              href={`${base}/chats`}
              className="group inline-flex h-10 items-center gap-2 rounded-xl bg-text px-4 text-sm font-semibold text-paper transition-opacity hover:opacity-90"
            >
              Read what AI said
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <Link
              href={`${base}/opportunities`}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-paper px-4 text-sm font-medium text-text transition-colors hover:bg-canvas"
            >
              <Lightbulb className="h-4 w-4 text-text-faint" />
              Find the quickest wins
            </Link>
          </div>
        </div>

        {/* Right: who is in the answers instead, and where AI gets them from */}
        <div className="space-y-5 border-t border-line/70 bg-canvas/40 p-5 sm:p-7 lg:col-span-5 lg:border-t-0 lg:border-l">
          <div>
            <p className="flex items-center gap-2 text-[12px] font-semibold tracking-[0.08em] text-text-muted uppercase">
              <Users className="h-3.5 w-3.5" />
              Who AI names instead
            </p>
            {named.length > 0 ? (
              <ol className="mt-3 space-y-2">
                {named.map((c, i) => (
                  <li key={c.name} className="flex items-center gap-3">
                    <span className="w-4 text-[11px] font-medium text-text-faint tabular-nums">{i + 1}</span>
                    <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-text">{c.name}</span>
                    <span className="h-1.5 w-20 overflow-hidden rounded-full bg-line">
                      <span className="block h-full rounded-full bg-text/70" style={{ width: `${c.pct}%` }} />
                    </span>
                    <span className="w-9 text-right text-[12px] text-text-muted tabular-nums">{c.pct}%</span>
                  </li>
                ))}
              </ol>
            ) : (
              <Link
                href={`${base}/competitors`}
                className="mt-3 flex items-center gap-3 rounded-xl border border-dashed border-line px-3 py-3 text-[13px] text-text-muted transition-colors hover:border-text-faint/50 hover:text-text"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-paper ring-1 ring-line">
                  <Plus className="h-4 w-4" />
                </span>
                {competitorCount === 0 ? "Add competitors to see who AI recommends in your place." : "None of your competitors were named either. The field is open."}
              </Link>
            )}
          </div>

          <div>
            <p className="flex items-center gap-2 text-[12px] font-semibold tracking-[0.08em] text-text-muted uppercase">
              <Quote className="h-3.5 w-3.5" />
              Sources AI leans on
            </p>
            {sources.length > 0 ? (
              <>
                <ul className="mt-3 grid grid-cols-2 gap-2">
                  {sources.map((s) => (
                    <li key={s.domain} className="flex min-w-0 items-center gap-2 rounded-xl bg-paper px-2.5 py-2 ring-1 ring-line/70">
                      {/* eslint-disable-next-line @next/next/no-img-element -- remote favicon */}
                      <img src={`https://www.google.com/s2/favicons?sz=64&domain=${s.domain}`} alt="" width={16} height={16} className="shrink-0 rounded-sm" />
                      <span className="min-w-0 flex-1 truncate text-[12.5px] text-text">{s.domain}</span>
                      <span className="text-[11px] text-text-faint tabular-nums">{s.citations}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[12px] text-text-muted">Being listed or quoted on these is often the fastest way into the answers.</p>
              </>
            ) : (
              <p className="mt-3 text-[12.5px] text-text-muted">These answers didn&apos;t cite sources. AI is answering from what it already knows about your space.</p>
            )}
          </div>

          <Link
            href={`${base}/readiness`}
            className="group flex items-center gap-3 rounded-xl bg-paper px-3 py-3 ring-1 ring-line/70 transition-shadow hover:shadow-[0_10px_24px_-18px_rgba(0,0,0,0.5)]"
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-signal-wash text-signal-strong">
              <Gauge className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13.5px] font-semibold text-text">Can AI read your site?</span>
              <span className="block text-[12px] text-text-muted">Check what AI crawlers see on {brandName}&apos;s pages.</span>
            </span>
            <ArrowRight className="h-4 w-4 text-text-faint transition-transform group-hover:translate-x-0.5" />
          </Link>

          {engines.length > 0 && (
            <p className="flex items-center gap-2 text-[12px] text-text-faint">
              <span className="flex -space-x-1">
                {engines.map((e) => (
                  <span key={e.id} className="grid h-5 w-5 place-items-center rounded-full border border-paper bg-canvas">
                    <EngineLogo id={e.id} variant="brand" className="h-2.5 w-2.5 text-text" />
                  </span>
                ))}
              </span>
              Re-check after each change to see it move.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

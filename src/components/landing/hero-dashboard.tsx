"use client";

import { motion } from "framer-motion";
import { ArrowUpRight, Eye, Hash, ListChecks } from "lucide-react";
import { ENGINE_META } from "@/lib/engines";
import { EngineLogo } from "./engine-logo";
import { DEMO_BRAND, DEMO_ENGINES, DEMO_TREND, DEMO_TREND_ALL } from "./demo-data";
import { EASE } from "./motion-primitives";

function linePath(values: number[], w: number, h: number) {
  const min = Math.min(...values) - 6;
  const max = Math.max(...values) + 6;
  return values
    .map((v, i) => `${i ? "L" : "M"}${((i / (values.length - 1)) * w).toFixed(1)},${(h - ((v - min) / (max - min)) * h).toFixed(1)}`)
    .join(" ");
}

const W = 520;
const H = 130;

/** A faithful, static rendering of the product's Overview, the hero visual. */
export function HeroDashboard() {
  return (
    <div className="bg-canvas/40 p-4 sm:p-5">
      {/* Brand band */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-paper px-4 py-3">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-ink text-[13px] font-semibold text-white">N</span>
          <div>
            <p className="flex items-center gap-2 text-sm font-semibold text-text">
              {DEMO_BRAND.name}
              <span className="inline-flex items-center gap-1 rounded-full bg-chart-positive/10 px-1.5 py-0.5 text-[10px] font-medium text-chart-positive">
                <span className="h-1 w-1 rounded-full bg-chart-positive" />
                Active
              </span>
            </p>
            <p className="text-[11px] text-text-muted">
              {DEMO_BRAND.domain} · 10 prompts · {DEMO_BRAND.market}
            </p>
          </div>
        </div>
        <span className="hidden rounded-lg bg-text px-3 py-1.5 text-[11px] font-medium text-paper sm:inline">Run check now</span>
      </div>

      {/* Stats */}
      <div className="mt-3 grid grid-cols-3 gap-3">
        {[
          { icon: Eye, label: "Visibility", value: "62%", delta: "+12 pts" },
          { icon: Hash, label: "Avg position", value: "1.6", delta: "−0.4" },
          { icon: ListChecks, label: "Checks", value: "500", delta: "100%" },
        ].map((s) => (
          <div key={s.label} className="rounded-xl border border-line bg-paper p-3">
            <p className="flex items-center gap-1.5 text-[9.5px] font-semibold tracking-[0.1em] text-text-muted uppercase">
              <s.icon className="h-3 w-3" />
              <span className="truncate">{s.label}</span>
            </p>
            <p className="mt-1.5 text-xl leading-none font-bold tracking-tight text-text">{s.value}</p>
            <p className="mt-1 inline-flex items-center gap-0.5 text-[10px] font-medium text-chart-positive">
              <ArrowUpRight className="h-3 w-3" />
              {s.delta}
            </p>
          </div>
        ))}
      </div>

      {/* Chart */}
      <div className="mt-3 rounded-xl border border-line bg-paper p-4">
        <div className="flex items-center justify-between">
          <p className="text-[13px] font-semibold text-text">Visibility over time</p>
          <span className="rounded-md border border-line px-2 py-0.5 text-[10px] text-text-muted">Last 30 days</span>
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 h-[130px] w-full" preserveAspectRatio="none">
          {[0, 0.25, 0.5, 0.75, 1].map((t) => (
            <line key={t} x1={0} x2={W} y1={t * H} y2={t * H} stroke="var(--color-chart-grid)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
          ))}
          {DEMO_ENGINES.map((e, i) => (
            <motion.path
              key={e.id}
              d={linePath(DEMO_TREND[e.id], W, H)}
              fill="none"
              stroke={ENGINE_META[e.id].colorVar}
              strokeWidth={1.75}
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 0.9 }}
              transition={{ duration: 1.1, ease: EASE, delay: 0.5 + i * 0.08 }}
            />
          ))}
          <motion.path
            d={linePath(DEMO_TREND_ALL, W, H)}
            fill="none"
            stroke="var(--color-text)"
            strokeWidth={2.75}
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1.2, ease: EASE, delay: 0.45 }}
          />
        </svg>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <span className="flex items-center gap-1.5 text-[10.5px] font-medium text-text">
            <span className="h-0.5 w-3 rounded-full bg-text" />
            All engines
          </span>
          {DEMO_ENGINES.map((e) => (
            <span key={e.id} className="flex items-center gap-1.5 text-[10.5px] text-text-muted">
              <span className="h-0.5 w-3 rounded-full" style={{ backgroundColor: ENGINE_META[e.id].colorVar }} />
              {ENGINE_META[e.id].label}
            </span>
          ))}
        </div>
      </div>

      {/* Engine cards */}
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {DEMO_ENGINES.slice(0, 3).map((e) => (
          <div key={e.id} className="rounded-xl border border-line bg-paper p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md border border-line">
                  <EngineLogo id={e.id} variant="brand" className="h-3 w-3 text-text" />
                </span>
                <span className="truncate text-[11.5px] font-medium text-text">{ENGINE_META[e.id].label}</span>
              </span>
              <span className="text-sm font-bold text-text">{e.visibility}%</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-canvas">
              <motion.div
                className="h-full rounded-full bg-text"
                initial={{ width: 0 }}
                animate={{ width: `${e.visibility}%` }}
                transition={{ duration: 0.9, ease: EASE, delay: 0.8 }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

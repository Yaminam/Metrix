"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useInView, useReducedMotion } from "framer-motion";
import { ArrowRight, ArrowUpRight, Plug } from "lucide-react";
import { ENGINE_META, MARKETED_ENGINES, type MarketedEngineId } from "@/config/engines";
import { LogoMark } from "@/components/brand/logo";
import { EngineLogo } from "@/components/brand/engine-logo";
import { EASE } from "../motion-primitives";
import { DEMO_BRAND, DEMO_ENGINES, DEMO_TREND } from "@/content/demo-data";

/**
 * Platforms section: the five engines orbit the Metrix mark. The active engine cycles on its
 * own until the visitor hovers or clicks one; the card shows how a check reaches that engine
 * (real API and models, passed in from marketing-content) and demo numbers for the fictional brand.
 */

export type EngineFacts = Record<MarketedEngineId, { api: string; cheapModel: string; upgradedModel: string; latestModel: string }>;

const SIZE = 420;
const C = SIZE / 2;
const R = 160;
const CYCLE_MS = 3800;

const NODES = MARKETED_ENGINES.map((id, i) => {
  const a = (-90 + i * (360 / MARKETED_ENGINES.length)) * (Math.PI / 180);
  return { id, x: C + R * Math.cos(a), y: C + R * Math.sin(a) };
});

export function EngineExplorer({ facts }: { facts: EngineFacts }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: "-120px" });
  const reduce = useReducedMotion();
  const [active, setActive] = useState(0);
  const [pinned, setPinned] = useState(false);

  // Auto-cycle while on screen, until the visitor picks an engine themselves.
  useEffect(() => {
    if (!inView || pinned || reduce) return;
    const id = setTimeout(() => setActive((i) => (i + 1) % NODES.length), CYCLE_MS);
    return () => clearTimeout(id);
  }, [inView, pinned, reduce, active]);

  const pick = (i: number) => {
    setActive(i);
    setPinned(true);
  };

  const id = NODES[active].id;
  const f = facts[id];
  const demo = DEMO_ENGINES.find((e) => e.id === id)!;
  const trend = DEMO_TREND[id];
  const color = ENGINE_META[id].colorVar;

  return (
    <div ref={ref} className="mt-12 grid items-center gap-10 lg:grid-cols-[1fr_1fr] lg:gap-14">
      {/* Orbit */}
      <div className="relative mx-auto aspect-square w-full max-w-[420px]">
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="absolute inset-0 h-full w-full" aria-hidden>
          <circle cx={C} cy={C} r={R} fill="none" stroke="var(--color-line)" strokeDasharray="2 6" />
          <circle cx={C} cy={C} r={R - 70} fill="none" stroke="var(--color-line)" />
          {NODES.map((n, i) => (
            <line
              key={n.id}
              x1={C}
              y1={C}
              x2={n.x}
              y2={n.y}
              stroke={i === active ? color : "var(--color-line)"}
              strokeWidth={i === active ? 1.5 : 1}
              className="transition-[stroke] duration-500"
            />
          ))}
          {/* Signal travelling from the brand to the active engine */}
          {!reduce && (
            <motion.circle
              key={`pulse-${active}`}
              r={4}
              fill={color}
              cx={C}
              cy={C}
              // Transform, not cx/cy, so the dot moves on the compositor.
              initial={{ x: 0, y: 0, opacity: 0 }}
              animate={{ x: [0, NODES[active].x - C], y: [0, NODES[active].y - C], opacity: [0, 1, 0] }}
              transition={{ duration: 1.4, ease: "easeInOut", repeat: Infinity, repeatDelay: 0.4 }}
            />
          )}
        </svg>

        {/* Centre: the brand being checked */}
        <div className="absolute top-1/2 left-1/2 grid h-24 w-24 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-[28px] bg-[#171A1F] text-white shadow-[0_24px_50px_-20px_rgba(17,17,17,0.6)] ring-1 ring-white/10">
          <LogoMark className="h-7 w-auto" />
          {!reduce && <span className="absolute inset-0 animate-ping rounded-[28px] ring-1 ring-text/20 [animation-duration:2.6s]" />}
        </div>

        {/* Engine nodes */}
        {NODES.map((n, i) => {
          const on = i === active;
          return (
            <button
              key={n.id}
              type="button"
              onClick={() => pick(i)}
              onMouseEnter={() => pick(i)}
              onFocus={() => pick(i)}
              aria-pressed={on}
              aria-label={ENGINE_META[n.id].label}
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${(n.x / SIZE) * 100}%`, top: `${(n.y / SIZE) * 100}%` }}
            >
              <motion.span
                animate={{ scale: on ? 1.15 : 1 }}
                transition={{ duration: 0.35, ease: EASE }}
                className={`grid h-16 w-16 place-items-center rounded-2xl border bg-paper transition-shadow ${on ? "border-transparent" : "border-line hover:border-text/30"}`}
                style={on ? { boxShadow: `0 0 0 2px ${color}, 0 18px 40px -18px ${color}` } : undefined}
              >
                <EngineLogo id={n.id} variant="brand" className="h-7 w-7" />
              </motion.span>
              <span className={`mt-2 block text-center text-[12px] font-medium ${on ? "text-text" : "text-text-faint"}`}>{ENGINE_META[n.id].label}</span>
            </button>
          );
        })}
      </div>

      {/* Detail card */}
      <div className="tn-spotlight surface-panel relative overflow-hidden p-6 sm:p-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={id}
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -12 }}
            transition={{ duration: 0.35, ease: EASE }}
          >
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-xl border border-line bg-canvas">
                <EngineLogo id={id} variant="brand" className="h-6 w-6" />
              </span>
              <div>
                <h3 className="text-[20px] font-bold tracking-[-0.02em] text-text">{ENGINE_META[id].label}</h3>
                <p className="flex items-center gap-1.5 text-[12.5px] text-text-muted">
                  <Plug className="h-3.5 w-3.5" />
                  {f.api}
                </p>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-line bg-canvas p-4">
                <p className="text-[10.5px] tracking-wide text-text-faint uppercase">Visibility</p>
                <p className="mt-1 flex items-baseline gap-2">
                  <span className="text-[30px] leading-none font-bold tracking-[-0.03em] text-text tabular-nums">{demo.visibility}%</span>
                  <span className="flex items-center text-[12px] font-semibold text-chart-positive">
                    <ArrowUpRight className="h-3.5 w-3.5" />
                    {demo.delta}
                  </span>
                </p>
                <Sparkline values={trend} color={color} />
              </div>
              <div className="flex flex-col gap-2 rounded-2xl border border-line bg-canvas p-4">
                <p className="text-[10.5px] tracking-wide text-text-faint uppercase">Models</p>
                <ModelRow label="Starter" model={f.cheapModel} />
                {f.upgradedModel !== f.cheapModel && <ModelRow label="Pro" model={f.upgradedModel} />}
                {f.latestModel !== f.upgradedModel && <ModelRow label="Advanced" model={f.latestModel} />}
              </div>
            </div>

            <p className="mt-5 text-[13px] leading-relaxed text-text-muted">
              Every check stores the full {ENGINE_META[id].label} answer, so each number traces back to what it actually said about{" "}
              <span className="font-medium text-text">{DEMO_BRAND.name}</span>.
            </p>

            <Link href={`/platforms/${id}`} className="group mt-3 inline-flex items-center gap-1.5 py-2 text-[14px] font-semibold text-text">
              Explore {ENGINE_META[id].label} tracking
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </motion.div>
        </AnimatePresence>

        {/* Cycle progress */}
        <div className="mt-4 flex gap-1.5">
          {NODES.map((n, i) => (
            <button key={n.id} type="button" onClick={() => pick(i)} aria-label={`Show ${ENGINE_META[n.id].label}`} className="flex h-8 flex-1 items-center">
              {/* 32px tap target around a 4px bar */}
              <span className="block h-1 w-full overflow-hidden rounded-full bg-line">
              {i === active && (
                <motion.span
                  key={`bar-${active}-${pinned}`}
                  className="block h-full rounded-full bg-text"
                  initial={{ width: pinned || reduce ? "100%" : 0 }}
                  animate={{ width: "100%" }}
                  transition={{ duration: pinned || reduce ? 0 : CYCLE_MS / 1000, ease: "linear" }}
                />
              )}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function ModelRow({ label, model }: { label: string; model: string }) {
  return (
    <div>
      <p className="text-[11px] text-text-faint">{label}</p>
      <p className="font-mono text-[12px] font-medium break-all text-text">{model}</p>
    </div>
  );
}

function Sparkline({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(...values);
  const min = Math.min(...values);
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 100},${28 - ((v - min) / (max - min || 1)) * 24}`).join(" ");
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="mt-3 h-8 w-full" aria-hidden>
      <motion.polyline
        points={pts}
        fill="none"
        stroke={color}
        strokeWidth="1.75"
        vectorEffect="non-scaling-stroke"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.9, ease: EASE }}
      />
    </svg>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "framer-motion";
import { ArrowRight, Check, GitBranch, Link2, ListChecks, PieChart, Target } from "lucide-react";
import { EASE } from "../motion-primitives";
import { DEMO_BRAND, DEMO_CITATIONS } from "@/content/demo-data";

/**
 * "From insight to action": one feature at a time. A short list on the left (name + one line),
 * a single large working demo on the right (fictional brand from demo-data). Auto-advances while
 * on screen; hovering or clicking a feature takes over.
 */

const FEATURES: { id: string; icon: typeof Link2; title: string; line: string; Demo: () => React.ReactElement }[] = [
  { id: "citations", icon: Link2, title: "Citations", line: "The sources behind every answer.", Demo: CitationsDemo },
  { id: "gaps", icon: Target, title: "Content gaps", line: "Where rivals are named and you are not.", Demo: GapsDemo },
  { id: "sov", icon: PieChart, title: "Share of voice", line: "You vs competitors, over time.", Demo: SovDemo },
  { id: "fanout", icon: GitBranch, title: "Query fan-out", line: "The searches AI runs behind a prompt.", Demo: FanoutDemo },
  { id: "plan", icon: ListChecks, title: "Improvement plans", line: "Fixes per engine. Tick them off.", Demo: PlanDemo },
];
const STEP_MS = 7000;

export function CapabilitiesBento() {
  const { ref, i, setI, setPaused, playing } = useAutoCycle(FEATURES.length, STEP_MS);
  const f = FEATURES[i];
  return (
    <div ref={ref} className="mt-12 grid gap-6 lg:grid-cols-[300px_1fr] lg:gap-10">
      <ol className="-mx-5 flex gap-2 overflow-x-auto px-5 lg:mx-0 lg:flex-col lg:gap-1 lg:overflow-visible lg:px-0">
        {FEATURES.map((x, k) => {
          const on = k === i;
          const Icon = x.icon;
          return (
            <li key={x.id} className="shrink-0">
              <button
                type="button"
                onClick={() => {
                  setI(k);
                  setPaused(true);
                }}
                aria-pressed={on}
                className={`relative w-full overflow-hidden rounded-2xl px-4 py-3.5 text-left transition-colors ${on ? "bg-paper shadow-[var(--surface-shadow)]" : "hover:bg-paper/60"}`}
              >
                <span className="flex items-center gap-3">
                  <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-colors ${on ? "bg-text text-paper" : "border border-line text-text-muted"}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className={`text-[15px] font-semibold whitespace-nowrap ${on ? "text-text" : "text-text-muted"}`}>{x.title}</span>
                </span>
                <AnimatePresence initial={false}>
                  {on && (
                    <motion.span
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.3, ease: EASE }}
                      className="hidden pl-11 text-[13.5px] text-text-muted lg:block"
                    >
                      <span className="block pt-1">{x.line}</span>
                    </motion.span>
                  )}
                </AnimatePresence>
                {on && (
                  <motion.span
                    key={`p-${i}-${playing}`}
                    className="absolute bottom-0 left-0 h-0.5 bg-text"
                    initial={{ width: playing ? "0%" : "100%" }}
                    animate={{ width: "100%" }}
                    transition={{ duration: playing ? STEP_MS / 1000 : 0, ease: "linear" }}
                  />
                )}
              </button>
            </li>
          );
        })}
      </ol>

      <div className="tn-spotlight surface-panel grid min-h-[380px] min-w-0 place-items-center overflow-hidden p-5 sm:p-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={f.id}
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.98 }}
            transition={{ duration: 0.4, ease: EASE }}
            className="w-full max-w-2xl"
          >
            <p className="mb-4 text-center text-[13.5px] text-text-muted lg:hidden">{f.line}</p>
            <div className="rounded-2xl border border-line bg-canvas p-4 sm:p-5">
              <f.Demo />
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

/** Cycles on its own while visible and not paused; returns [index, setIndex, pause]. */
function useAutoCycle(length: number, ms: number) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: "-60px" });
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (!inView || paused || reduce) return;
    const id = setTimeout(() => setI((x) => (x + 1) % length), ms);
    return () => clearTimeout(id);
  }, [inView, paused, reduce, i, length, ms]);
  return { ref, i, setI, setPaused, playing: inView && !paused && !reduce };
}

const ANSWER = [
  { text: "Reviewers most often recommend ", cite: null },
  { text: `${DEMO_BRAND.name} and Pacer Athletics`, cite: 0 },
  { text: " for marathons. Wear tests ", cite: null },
  { text: "rank high-mileage outsoles highest", cite: 1 },
  { text: ", and ", cite: null },
  { text: "its fit guide", cite: 2 },
  { text: " is quoted for sizing.", cite: null },
];

function CitationsDemo() {
  const { ref, i, setI, setPaused } = useAutoCycle(3, 2400);
  const sources = DEMO_CITATIONS.slice(0, 3);
  return (
    <div ref={ref} className="grid gap-4 sm:grid-cols-[1.4fr_1fr]" onMouseLeave={() => setPaused(false)}>
      <div className="rounded-xl border border-line bg-paper p-4">
        <p className="text-[10.5px] font-semibold tracking-[0.14em] text-text-faint uppercase">Perplexity answer</p>
        <p className="mt-2 text-[13px] leading-relaxed text-text-muted">
          {ANSWER.map((part, k) =>
            part.cite === null ? (
              <span key={k}>{part.text}</span>
            ) : (
              <span key={k} className={`rounded px-0.5 transition-colors duration-300 ${part.cite === i ? "bg-text text-paper" : "text-text"}`}>
                {part.text}
                <sup className="ml-0.5 text-[9px] font-semibold">[{part.cite + 1}]</sup>
              </span>
            ),
          )}
        </p>
      </div>
      <ol className="space-y-2">
        {sources.map((s, k) => (
          <li key={s.domain}>
            <button
              type="button"
              onMouseEnter={() => {
                setI(k);
                setPaused(true);
              }}
              onClick={() => setI(k)}
              className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-all duration-300 ${
                k === i ? "border-text bg-paper shadow-sm" : "border-line bg-paper/50"
              }`}
            >
              <span className={`grid h-5 w-5 place-items-center rounded-md text-[10px] font-bold ${k === i ? "bg-text text-paper" : "bg-line text-text-muted"}`}>{k + 1}</span>
              <span className="flex-1 truncate font-mono text-[11.5px] text-text">{s.domain}</span>
              <span className="text-[11px] text-text-faint tabular-nums">{s.pct}%</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

const GAPS = [
  { prompt: "Best running shoes for flat feet?", winner: "Pacer Athletics", gap: 42, fix: "Publish a flat-feet fit guide; review sites dominate citations." },
  { prompt: "Lightweight trail shoes for beginners", winner: "Trailhead", gap: 35, fix: "Add a beginner trail range page with weight specs." },
  { prompt: "Most comfortable shoes for 10k races", winner: "Vello", gap: 21, fix: "Get listed in two 10k round-ups AI already cites." },
];

function GapsDemo() {
  const [open, setOpen] = useState(0);
  return (
    <div className="space-y-2">
      {GAPS.map((g, k) => {
        const on = k === open;
        return (
          <button
            key={g.prompt}
            type="button"
            onMouseEnter={() => setOpen(k)}
            onClick={() => setOpen(k)}
            className={`block w-full rounded-xl border bg-paper p-3 text-left transition-colors ${on ? "border-text/40" : "border-line"}`}
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-[12px] leading-snug font-medium text-text">{g.prompt}</p>
              <span className="shrink-0 text-[11px] font-semibold text-amber tabular-nums">−{g.gap}</span>
            </div>
            <AnimatePresence initial={false} mode="wait">
              <motion.p
                key={on ? "fix" : "gap"}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2 }}
                className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-snug text-text-muted"
              >
                {on ? (
                  <>
                    <ArrowRight className="mt-px h-3 w-3 shrink-0 text-chart-positive" />
                    {g.fix}
                  </>
                ) : (
                  <>
                    <span className="font-medium">{g.winner}</span> named · you missing
                  </>
                )}
              </motion.p>
            </AnimatePresence>
          </button>
        );
      })}
    </div>
  );
}

const PERIODS = ["7d", "30d", "90d"] as const;
const SOV: Record<(typeof PERIODS)[number], { name: string; pct: number; you?: boolean }[]> = {
  "7d": [
    { name: DEMO_BRAND.name, pct: 27, you: true },
    { name: "Pacer Athletics", pct: 24 },
    { name: "Vello", pct: 16 },
    { name: "Trailhead", pct: 13 },
  ],
  "30d": [
    { name: "Pacer Athletics", pct: 25 },
    { name: DEMO_BRAND.name, pct: 23, you: true },
    { name: "Vello", pct: 15 },
    { name: "Trailhead", pct: 15 },
  ],
  "90d": [
    { name: "Pacer Athletics", pct: 29 },
    { name: "Vello", pct: 19 },
    { name: DEMO_BRAND.name, pct: 17, you: true },
    { name: "Trailhead", pct: 14 },
  ],
};

function SovDemo() {
  const { ref, i, setI, setPaused } = useAutoCycle(PERIODS.length, 2600);
  const period = PERIODS[i];
  return (
    <div ref={ref}>
      <div className="flex gap-1 rounded-lg bg-line/60 p-0.5">
        {PERIODS.map((p, k) => (
          <button
            key={p}
            type="button"
            onClick={() => {
              setI(k);
              setPaused(true);
            }}
            className={`relative flex-1 rounded-md py-1 text-[11px] font-medium ${k === i ? "text-text" : "text-text-faint"}`}
          >
            {k === i && <motion.span layoutId="sov-period" className="absolute inset-0 rounded-md bg-paper shadow-sm" transition={{ duration: 0.3, ease: EASE }} />}
            <span className="relative">{p}</span>
          </button>
        ))}
      </div>
      <ul className="mt-3 space-y-2.5">
        {SOV[period].map((s) => (
          <motion.li layout key={s.name} transition={{ duration: 0.45, ease: EASE }} className="flex items-center gap-2">
            <span className={`w-[92px] truncate text-[11px] ${s.you ? "font-semibold text-text" : "text-text-muted"}`}>{s.name}</span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-line">
              <motion.div className={`h-full rounded-full ${s.you ? "bg-chart-positive" : "bg-text/60"}`} animate={{ width: `${s.pct * 3}%` }} transition={{ duration: 0.6, ease: EASE }} />
            </div>
            <span className="w-7 text-right text-[11px] text-text tabular-nums">{s.pct}%</span>
          </motion.li>
        ))}
      </ul>
    </div>
  );
}

const FANOUT = ["marathon shoes durability test", "best cushioned running shoes 2026", `${DEMO_BRAND.name} vs Pacer Athletics`, "running shoes for high mileage reddit"];

function FanoutDemo() {
  const { ref, i } = useAutoCycle(FANOUT.length + 2, 700);
  const shown = Math.min(i, FANOUT.length);
  return (
    <div ref={ref}>
      <div className="rounded-xl bg-text px-3 py-2 text-[11.5px] font-medium text-paper">Best running shoes for marathon training?</div>
      <div className="mt-1 ml-4 border-l border-dashed border-text/25 pl-3">
        {FANOUT.map((q, k) => (
          <motion.div
            key={q}
            animate={{ opacity: k < shown ? 1 : 0.15, x: k < shown ? 0 : -6 }}
            transition={{ duration: 0.35, ease: EASE }}
            className="relative mt-2 rounded-lg border border-line bg-paper px-2.5 py-1.5 text-[11px] text-text before:absolute before:top-1/2 before:-left-3 before:h-px before:w-3 before:bg-text/25"
          >
            {q}
          </motion.div>
        ))}
      </div>
    </div>
  );
}

const PLAN = [
  { step: "Add FAQ schema to the marathon range page", engine: "Gemini", lift: 6 },
  { step: "Earn a mention in two cited review round-ups", engine: "Claude", lift: 8 },
  { step: "Refresh outdated specs on product pages", engine: "Grok", lift: 4 },
];

function PlanDemo() {
  const [done, setDone] = useState<boolean[]>([true, false, false]);
  const score = 48 + PLAN.reduce((s, p, k) => s + (done[k] ? p.lift : 0), 0);
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="text-[10.5px] tracking-wide text-text-faint uppercase">Projected visibility</span>
        <motion.span key={score} initial={{ scale: 1.2, opacity: 0.5 }} animate={{ scale: 1, opacity: 1 }} className="text-[20px] font-bold text-text tabular-nums">
          {score}%
        </motion.span>
      </div>
      <ul className="mt-3 space-y-2">
        {PLAN.map((p, k) => (
          <li key={p.step}>
            <button
              type="button"
              onClick={() => setDone((d) => d.map((v, j) => (j === k ? !v : v)))}
              aria-pressed={done[k]}
              className="flex w-full items-start gap-2.5 rounded-xl border border-line bg-paper p-2.5 text-left"
            >
              <span className={`mt-px grid h-4 w-4 shrink-0 place-items-center rounded-[5px] border transition-colors ${done[k] ? "border-text bg-text text-paper" : "border-text/30"}`}>
                {done[k] && <Check className="h-3 w-3" strokeWidth={3} />}
              </span>
              <span className="flex-1">
                <span className={`block text-[11.5px] leading-snug ${done[k] ? "text-text-faint line-through" : "text-text"}`}>{p.step}</span>
                <span className="text-[10px] text-text-faint">
                  {p.engine} · +{p.lift} pts
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

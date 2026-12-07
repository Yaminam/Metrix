"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "framer-motion";
import { Check, Eye, History, LayoutDashboard, Minus, PieChart, Quote } from "lucide-react";
import { ENGINE_META } from "@/lib/engines";
import { EngineLogo } from "./engine-logo";
import { Container, Section } from "./landing-ui";
import { EASE } from "./motion-primitives";
import { DEMO_BRAND, DEMO_CITATIONS, DEMO_ENGINES, DEMO_PROMPTS, DEMO_SOV, DEMO_TREND_ALL } from "./demo-data";

type ViewId = "overview" | "visibility" | "sov" | "citations" | "runs";

// One view at a time: a single number, one sentence, one visual. Calm on purpose.
const VIEWS: { id: ViewId; label: string; stat: string; statNote: string; line: string }[] = [
  { id: "overview", label: "Overview", stat: "62%", statNote: "AI visibility, up 12 pts", line: "Your score, its trend, and what moved it, on one screen." },
  { id: "visibility", label: "Visibility", stat: "5", statNote: "assistants, side by side", line: "How often each assistant names you, and how that is changing." },
  { id: "sov", label: "Share of voice", stat: "23%", statNote: "#2 of 5 brands", line: "Your slice of the answers against every brand AI recommends." },
  { id: "citations", label: "Citations", stat: "8.3%", statNote: "of citations are yours", line: "The sources assistants trust, and how often they point at you." },
  { id: "runs", label: "Run history", stat: "50/50", statNote: "answers stored", line: "Every check, every engine, with the full answer kept as it came back." },
];

const CYCLE_MS = 6000;

function Bar({ pct, color, delay = 0 }: { pct: number; color: string; delay?: number }) {
  return (
    <span className="relative block h-1.5 flex-1 overflow-hidden rounded-full bg-canvas">
      <motion.span
        className="absolute inset-y-0 left-0 rounded-full"
        style={{ backgroundColor: color }}
        initial={{ width: 0 }}
        animate={{ width: `${pct}%` }}
        transition={{ duration: 0.8, ease: EASE, delay }}
      />
    </span>
  );
}

function TrendVisual() {
  const w = 560;
  const h = 220;
  const min = 30;
  const max = 70;
  const pts = DEMO_TREND_ALL.map((v, i) => [(i / (DEMO_TREND_ALL.length - 1)) * w, h - ((v - min) / (max - min)) * h] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const [lx, ly] = pts[pts.length - 1];
  return (
    <svg viewBox={`-8 -16 ${w + 16} ${h + 32}`} className="h-full w-full overflow-visible" aria-hidden>
      <defs>
        <linearGradient id="tour-trend" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="var(--color-signal)" stopOpacity="0.3" />
          <stop offset="100%" stopColor="var(--color-signal)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <motion.path d={`${line} L${w},${h} L0,${h} Z`} fill="url(#tour-trend)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.6 }} />
      <motion.path
        d={line}
        fill="none"
        stroke="var(--color-text)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 1.2, ease: EASE }}
      />
      <motion.circle cx={lx} cy={ly} r="6" fill="var(--color-signal)" stroke="var(--color-text)" strokeWidth="2.5" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 1.15, type: "spring", stiffness: 400, damping: 18 }} />
    </svg>
  );
}

function ViewVisual({ id }: { id: ViewId }) {
  if (id === "overview") return <TrendVisual />;

  if (id === "visibility") {
    return (
      <ul className="flex h-full flex-col justify-center gap-4">
        {DEMO_ENGINES.map((e, i) => (
          <li key={e.id} className="flex items-center gap-3">
            <span className="flex w-28 items-center gap-2 text-[13px] text-text">
              <EngineLogo id={e.id} variant="brand" className="h-3.5 w-3.5" />
              {ENGINE_META[e.id].label}
            </span>
            <Bar pct={e.visibility} color={ENGINE_META[e.id].colorVar} delay={0.08 * i} />
            <span className="w-10 text-right text-[13px] font-semibold text-text tabular-nums">{e.visibility}%</span>
          </li>
        ))}
      </ul>
    );
  }

  if (id === "sov") {
    const max = Math.max(...DEMO_SOV.map((s) => s.pct));
    return (
      <ul className="flex h-full flex-col justify-center gap-4">
        {DEMO_SOV.map((s, i) => (
          <li key={s.name} className="flex items-center gap-3">
            <span className={`w-36 truncate text-[13px] ${s.you ? "font-semibold text-text" : "text-text-muted"}`}>{s.you ? `${s.name} (you)` : s.name}</span>
            <Bar pct={(s.pct / max) * 100} color={s.you ? "var(--color-text)" : "#d6d2c6"} delay={0.08 * i} />
            <span className={`w-10 text-right text-[13px] tabular-nums ${s.you ? "font-semibold text-text" : "text-text-muted"}`}>{s.pct}%</span>
          </li>
        ))}
      </ul>
    );
  }

  if (id === "citations") {
    return (
      <ul className="flex h-full flex-col justify-center divide-y divide-line">
        {DEMO_CITATIONS.map((c) => (
          <li key={c.domain} className="flex items-center justify-between py-3">
            <span className={`font-mono text-[13px] ${c.you ? "font-semibold text-text" : "text-text-muted"}`}>
              {c.domain}
              {c.you && <span className="ml-2 rounded-full bg-signal px-1.5 py-px font-sans text-[10px] font-bold text-ink uppercase">You</span>}
            </span>
            <span className="text-[13px] font-semibold text-text tabular-nums">{c.pct}%</span>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <ul className="flex h-full flex-col justify-center divide-y divide-line">
      {DEMO_PROMPTS.map((p) => (
        <li key={p.text} className="flex items-center gap-3 py-3">
          <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full ${p.sentiment === "positive" ? "bg-chart-positive text-white" : "bg-canvas text-text-muted"}`}>
            {p.sentiment === "positive" ? <Check className="h-3 w-3" strokeWidth={3} /> : <Minus className="h-3 w-3" strokeWidth={3} />}
          </span>
          <span className="min-w-0 flex-1 truncate text-[13.5px] text-text">{p.text}</span>
          <span className="shrink-0 text-[12px] text-text-faint tabular-nums">#{p.position}</span>
        </li>
      ))}
    </ul>
  );
}

const VIEW_ICONS: Record<ViewId, React.ComponentType<{ className?: string }>> = {
  overview: LayoutDashboard,
  visibility: Eye,
  sov: PieChart,
  citations: Quote,
  runs: History,
};

const SLUG: Record<ViewId, string> = { overview: "overview", visibility: "visibility", sov: "share-of-voice", citations: "citations", runs: "runs" };

// Two paper callouts that pop off the window edges for each view. Figures match demo-data.ts.
const CALLOUTS: Record<ViewId, [{ text: string; tone: "green" | "paper" | "amber" }, { text: string; tone: "green" | "paper" | "amber" }]> = {
  overview: [
    { text: "▲ 12 pts this month", tone: "green" },
    { text: "Perplexity: your best, 74%", tone: "paper" },
  ],
  visibility: [
    { text: "5 assistants, one score", tone: "green" },
    { text: "Claude is weakest, 48%", tone: "amber" },
  ],
  sov: [
    { text: "#2 of 5 brands", tone: "green" },
    { text: "Pacer Athletics leads by 2 pts", tone: "amber" },
  ],
  citations: [
    { text: "You're the 3rd most cited", tone: "green" },
    { text: "consumerreports.org leads", tone: "paper" },
  ],
  runs: [
    { text: "50 of 50 answers stored", tone: "green" },
    { text: "Full answer kept, every time", tone: "paper" },
  ],
};

const TONE: Record<"green" | "paper" | "amber", string> = {
  green: "bg-signal text-ink",
  paper: "bg-paper text-text",
  amber: "bg-amber-wash text-amber",
};

function Callout({ text, tone, className, rotate, delay, reduce }: { text: string; tone: "green" | "paper" | "amber"; className: string; rotate: number; delay: number; reduce: boolean }) {
  return (
    <motion.span
      initial={reduce ? false : { opacity: 0, scale: 0.6, rotate: rotate * 3 }}
      animate={{ opacity: 1, scale: 1, rotate }}
      exit={{ opacity: 0, scale: 0.85, transition: { duration: 0.15 } }}
      transition={{ type: "spring", stiffness: 420, damping: 18, delay: reduce ? 0 : delay }}
      className={`absolute z-20 hidden rounded-[14px] border-[3px] border-white px-3.5 py-2 text-[13px] font-bold whitespace-nowrap shadow-[0_14px_28px_-14px_rgba(29,29,31,0.5)] sm:block ${TONE[tone]} ${className}`}
    >
      {text}
    </motion.span>
  );
}

export function ProductTour() {
  const reduce = useReducedMotion() ?? false;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const view = VIEWS[index];
  const stageRef = useRef<HTMLDivElement>(null);
  const visible = useInView(stageRef, { margin: "80px" });

  useEffect(() => {
    if (reduce || paused || !visible) return;
    const id = setTimeout(() => setIndex((i) => (i + 1) % VIEWS.length), CYCLE_MS);
    return () => clearTimeout(id);
  }, [index, paused, reduce, visible]);

  const select = (i: number) => {
    setIndex(i);
    setPaused(true);
  };

  return (
    <Section id="product" tone="canvas">
      <Container>
        <div ref={stageRef} className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[minmax(0,0.78fr)_minmax(0,1.22fr)] lg:gap-14" onMouseLeave={() => setPaused(false)}>
          {/* Left: the promise and the five views as a list */}
          <div className="min-w-0">
            <p className="text-[11px] font-semibold tracking-[0.16em] text-text-faint uppercase">The product</p>
            <h2 className="mt-3 text-[30px] leading-[1.08] font-medium tracking-[-0.025em] text-balance text-text sm:text-[40px] lg:text-[46px] short:lg:text-[36px] short:sm:text-[34px] tiny:text-[25px]">
              Everything you need to see, compare and act.
            </h2>

            <ul role="tablist" aria-label="Product views" className="mt-7 grid grid-cols-5 gap-1.5 rounded-2xl border border-line bg-paper p-1.5 lg:block lg:space-y-1 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 short:mt-5">
              {VIEWS.map((v, i) => {
                const active = i === index;
                const Icon = VIEW_ICONS[v.id];
                return (
                  <li key={v.id}>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => select(i)}
                      onMouseEnter={() => select(i)}
                      className={`relative flex w-full items-center justify-center gap-3 overflow-hidden rounded-xl py-2 text-left transition-colors lg:justify-start lg:rounded-2xl lg:px-4 lg:py-3.5 short:lg:py-2.5 ${
                        active ? "bg-canvas lg:bg-paper lg:shadow-[0_1px_0_rgba(255,255,255,0.9)_inset,0_10px_24px_-16px_rgba(29,29,31,0.4)] lg:ring-1 lg:ring-line" : "hover:bg-canvas lg:hover:bg-paper/60"
                      }`}
                    >
                      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl transition-colors ${active ? "bg-text text-signal" : "text-text-muted lg:bg-paper lg:ring-1 lg:ring-line"}`}>
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 max-lg:sr-only">
                        <span className={`block text-[15px] font-semibold whitespace-nowrap ${active ? "text-text" : "text-text-muted"}`}>{v.label}</span>
                        <span className={`hidden text-[13px] leading-snug text-text-muted lg:block ${active ? "" : "lg:hidden"}`}>{v.line}</span>
                      </span>
                      {/* Progress through this view before the next one plays */}
                      {active && !paused && !reduce && visible && (
                        <motion.span
                          key={`fill-${index}`}
                          className="absolute bottom-0 left-0 h-[3px] bg-signal"
                          initial={{ width: "0%" }}
                          animate={{ width: "100%" }}
                          transition={{ duration: CYCLE_MS / 1000, ease: "linear" }}
                        />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Right: the app window, with callouts popping off its edges */}
          <div className="relative min-w-0" onMouseEnter={() => setPaused(true)}>
            {/* Brand-coloured glow under the window */}
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-6 top-10 bottom-0 -z-10 rounded-[60px] opacity-45 blur-[70px]"
              style={{
                background:
                  "radial-gradient(45% 60% at 20% 60%, var(--color-signal), transparent 70%), radial-gradient(45% 60% at 80% 40%, var(--color-engine-perplexity), transparent 70%)",
              }}
            />

            <AnimatePresence mode="popLayout">
              <Callout key={`${view.id}-a`} {...CALLOUTS[view.id][0]} className="-top-4 right-6" rotate={4} delay={0.35} reduce={reduce} />
              <Callout key={`${view.id}-b`} {...CALLOUTS[view.id][1]} className="-bottom-4 left-6" rotate={-3} delay={0.5} reduce={reduce} />
            </AnimatePresence>

            <div className="overflow-hidden rounded-[24px] border border-line bg-paper shadow-[0_2px_4px_rgba(29,29,31,0.04),0_40px_80px_-30px_rgba(29,29,31,0.4)]">
              {/* Window chrome */}
              <div className="flex items-center gap-3 border-b border-line bg-canvas/70 px-4 py-3">
                <span className="flex gap-1.5">
                  <span className="h-3 w-3 rounded-full bg-[#ff5f57]" />
                  <span className="h-3 w-3 rounded-full bg-[#febc2e]" />
                  <span className="h-3 w-3 rounded-full bg-[#28c840]" />
                </span>
                <span className="mx-auto flex max-w-[70%] items-center truncate rounded-lg border border-line bg-paper px-3 py-1 font-mono text-[11.5px] text-text-muted">
                  <span className="hidden sm:inline">/northwind-running/</span>
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span key={view.id} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.2 }} className="text-text">
                      {SLUG[view.id]}
                    </motion.span>
                  </AnimatePresence>
                </span>
                <span className="w-[54px]" />
              </div>

              <div className="p-6 sm:p-8 short:sm:p-6">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={view.id}
                    role="tabpanel"
                    initial={reduce ? false : { opacity: 0, x: 12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -8, transition: { duration: 0.18 } }}
                    transition={{ duration: 0.4, ease: EASE }}
                  >
                    <div className="flex flex-wrap items-end justify-between gap-3">
                      <div>
                        <p className="text-[12px] font-semibold tracking-[0.12em] text-text-faint uppercase">{view.label}</p>
                        <p className="mt-1 text-[52px] leading-none font-semibold tracking-[-0.045em] text-text tabular-nums sm:text-[60px] short:sm:text-[48px]">{view.stat}</p>
                        <p className="mt-1.5 text-[13.5px] font-medium text-text-muted">{view.statNote}</p>
                      </div>
                      <span className="hidden rounded-full border border-line px-2.5 py-1 text-[11.5px] text-text-muted sm:inline">{DEMO_BRAND.name} · last 30 days · example data</span>
                      <span className="rounded-[12px] border-[3px] border-white bg-signal px-3 py-1.5 text-[12.5px] font-bold text-ink shadow-[0_8px_16px_-10px_rgba(29,29,31,0.5)] sm:hidden">{CALLOUTS[view.id][0].text}</span>
                    </div>
                    <div className="mt-6 h-[190px] min-w-0 sm:h-[220px] short:mt-4 short:sm:h-[180px]">
                      <ViewVisual id={view.id} />
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>
      </Container>
    </Section>
  );
}

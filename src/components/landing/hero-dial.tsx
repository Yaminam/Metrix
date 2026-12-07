"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, animate, motion, useInView, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import { MARKETED_ENGINES, ENGINE_META, type MarketedEngineId } from "@/lib/engines";
import { EngineLogo } from "./engine-logo";
import { ENGINE_BRAND } from "./engine-brand";
import { EASE } from "./motion-primitives";
import { DEMO_BRAND } from "./demo-data";

// The visibility score as a dial: five arcs, one per assistant. For each question the arcs light up
// in turn as that assistant is checked, and the score in the middle counts up. Example data.

type Tone = "amber" | "green" | "blue";

const RUNS: { q: string; chip: string; ranks: Record<MarketedEngineId, number | null>; tip: string; card: { title: string; tone: Tone; action: string } }[] = [
  {
    q: "Best running shoes for marathon training?",
    chip: "Marathon shoes",
    ranks: { chatgpt: 2, gemini: 1, claude: null, perplexity: 1, grok: 3 },
    tip: "Claude didn't name you. It cites consumerreports.org most here, so a mention there is the fix.",
    card: { title: "Fill the gap", tone: "amber", action: "Get listed on consumerreports.org" },
  },
  {
    q: "Which running brands last the longest?",
    chip: "Most durable",
    ranks: { chatgpt: 1, gemini: 2, claude: 3, perplexity: 2, grok: 1 },
    tip: "Named by all five. Claude ranks you #3: a direct durability answer on your site could lift it.",
    card: { title: "Protect your lead", tone: "green", action: "Add a durability FAQ to your site" },
  },
  {
    q: "Affordable running shoes for beginners?",
    chip: "Budget picks",
    ranks: { chatgpt: null, gemini: 1, claude: null, perplexity: 1, grok: 2 },
    tip: "ChatGPT and Claude skip you on price. Publish a clear beginner range with prices to get named.",
    card: { title: "Win on price", tone: "blue", action: "Publish a beginner range with prices" },
  },
];

// Each "what to do next" card looks like its result: a gap to fill, a lead to protect, a price gap to win.
const TONE: Record<Tone, { bar: string; chip: string; icon: string; label: string }> = {
  amber: { bar: "bg-amber", chip: "bg-amber-wash text-amber", icon: "!", label: "Gap found" },
  green: { bar: "bg-chart-positive", chip: "bg-[color-mix(in_srgb,var(--color-chart-positive)_14%,transparent)] text-chart-positive", icon: "★", label: "Strong result" },
  blue: { bar: "bg-[#4796e3]", chip: "bg-[color-mix(in_srgb,#4796e3_14%,transparent)] text-[#2f6fb8]", icon: "↗", label: "Opportunity" },
};

const ARC_COLOR: Record<MarketedEngineId, string> = {
  chatgpt: "#1f1f1f",
  gemini: "#4796e3",
  claude: "#d97757",
  perplexity: "#20808d",
  grok: "#8a8a8a",
};

const SIZE = 420;
const R = 168;
const STROKE = 26;
const GAP_DEG = 8;
const SEG_DEG = 360 / 5;
const STEP_MS = 650;

function polar(deg: number, radius: number) {
  const a = ((deg - 90) * Math.PI) / 180;
  // Rounded so the server and browser print identical numbers (avoids a hydration mismatch).
  return [Math.round((SIZE / 2 + radius * Math.cos(a)) * 100) / 100, Math.round((SIZE / 2 + radius * Math.sin(a)) * 100) / 100];
}

function arcPath(start: number, end: number) {
  const [x1, y1] = polar(start, R);
  const [x2, y2] = polar(end, R);
  return `M ${x1} ${y1} A ${R} ${R} 0 ${end - start > 180 ? 1 : 0} 1 ${x2} ${y2}`;
}

export function HeroDial() {
  const reduce = useReducedMotion() ?? false;
  const ref = useRef<HTMLDivElement>(null);
  const visible = useInView(ref, { margin: "40px" });
  const [run, setRun] = useState(0);
  const [lit, setLit] = useState(reduce ? 5 : 0);
  // The first check runs by itself as soon as the dial is on screen, then stops on "Improve".
  // From there the visitor drives it: pick a question, press Run.
  const [stage, setStage] = useState<"ask" | "start" | "check" | "improve">(reduce ? "improve" : "start");
  // First load waits for the splash to clear; a manual Run only needs the short "starting" beat.
  const [startMs, setStartMs] = useState(2700);
  const current = RUNS[run];

  const pick = (i: number) => {
    setRun(i);
    setLit(0);
    setStage("ask");
  };
  const runCheck = () => {
    setLit(0);
    setStartMs(1100);
    setStage("start");
  };

  const namedSoFar = MARKETED_ENGINES.slice(0, lit).filter((id) => current.ranks[id]).length;
  const score = useMotionValue(0);
  const shown = useTransform(score, (v) => Math.round(v));
  const [display, setDisplay] = useState(0);

  useEffect(() => shown.on("change", setDisplay), [shown]);

  useEffect(() => {
    const target = (namedSoFar / 5) * 100;
    const controls = animate(score, target, { duration: reduce ? 0 : 0.5, ease: "easeOut" });
    return () => controls.stop();
  }, [namedSoFar, score, reduce]);

  useEffect(() => {
    if (reduce || !visible) return;
    let id: ReturnType<typeof setTimeout> | undefined;
    if (stage === "start") {
      id = setTimeout(() => setStage("check"), startMs);
    } else if (stage === "check") {
      id = lit < 5 ? setTimeout(() => setLit((l) => l + 1), lit === 0 ? 700 : STEP_MS) : setTimeout(() => setStage("improve"), 300);
    }
    return () => clearTimeout(id);
  }, [stage, lit, startMs, reduce, visible]);

  const done = stage === "improve";

  const STEPS = [
    { key: "ask", label: "Ask" },
    { key: "check", label: "Check" },
    { key: "improve", label: "Improve" },
  ] as const;
  // "start" counts as the Check step in the tracker.
  const stepIndex = STEPS.findIndex((x) => x.key === (stage === "start" ? "check" : stage));

  return (
    <div ref={ref} className="mx-auto w-full max-w-[460px]">
      {/* Step tracker: the story of a check */}
      <ol className="mb-5 flex items-center justify-center gap-2" aria-label="How a check works">
        {STEPS.map((st, i) => (
          <li key={st.key} className="flex items-center gap-2">
            <span
              className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] font-semibold transition-colors duration-300 ${
                i === stepIndex ? "bg-text text-paper" : i < stepIndex ? "bg-signal text-ink" : "bg-paper text-text-faint ring-1 ring-line"
              }`}
            >
              <span className="font-mono text-[11px]">{i + 1}</span>
              {st.label}
            </span>
            {i < STEPS.length - 1 && <span className={`h-px w-5 transition-colors ${i < stepIndex ? "bg-text" : "bg-line"}`} />}
          </li>
        ))}
      </ol>

    <div className="relative mx-auto aspect-square w-full">
      {/* Breathing rings behind the dial */}
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          aria-hidden
          className="absolute inset-0 rounded-full border border-text/10"
          initial={false}
          animate={reduce ? undefined : { scale: [1 + i * 0.14, 1.06 + i * 0.14, 1 + i * 0.14], opacity: [0.6 - i * 0.15, 0.25, 0.6 - i * 0.15] }}
          transition={{ duration: 6, repeat: Infinity, ease: "easeInOut", delay: i * 0.8 }}
        />
      ))}
      <div aria-hidden className="absolute inset-[12%] rounded-full bg-[radial-gradient(closest-side,rgba(198,255,61,0.35),transparent)] blur-2xl" />

      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="relative h-full w-full overflow-visible" aria-hidden>
        {MARKETED_ENGINES.map((id, i) => {
          const start = i * SEG_DEG + GAP_DEG / 2;
          const end = (i + 1) * SEG_DEG - GAP_DEG / 2;
          const on = i < lit;
          const named = current.ranks[id] !== null;
          return (
            <g key={id}>
              <path d={arcPath(start, end)} fill="none" stroke="var(--color-line)" strokeWidth={STROKE} strokeLinecap="round" />
              <motion.path
                d={arcPath(start, end)}
                fill="none"
                stroke={ARC_COLOR[id]}
                strokeWidth={STROKE}
                strokeLinecap="round"
                initial={false}
                animate={{ pathLength: on ? 1 : 0, opacity: on ? (named ? 1 : 0.28) : 0 }}
                transition={{ duration: reduce ? 0 : 0.55, ease: EASE }}
              />
            </g>
          );
        })}
      </svg>

      {/* Assistant badges and verdict tags around the ring */}
      {MARKETED_ENGINES.map((id, i) => {
        const mid = i * SEG_DEG + SEG_DEG / 2;
        const [bx, by] = polar(mid, R);
        const [tx, ty] = polar(mid, R + 62);
        const brand = ENGINE_BRAND[id];
        const rank = current.ranks[id];
        const on = i < lit;
        return (
          <div key={id}>
            <span
              className={`absolute grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-[13px] border-[3px] border-white shadow-[0_8px_18px_-8px_rgba(29,29,31,0.45)] transition-transform duration-300 ${on ? "scale-110" : "scale-95"} ${brand.outlined ? "ring-1 ring-line" : ""}`}
              style={{ left: `${((bx / SIZE) * 100).toFixed(2)}%`, top: `${((by / SIZE) * 100).toFixed(2)}%`, background: brand.background, color: brand.ink }}
              title={ENGINE_META[id].label}
            >
              <EngineLogo id={id} className="h-5 w-5" />
            </span>
            <AnimatePresence>
              {on && (
                <motion.span
                  key={`${run}-${id}`}
                  initial={reduce ? false : { opacity: 0, scale: 0.6 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, transition: { duration: 0.15 } }}
                  transition={{ type: "spring", stiffness: 460, damping: 20 }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full px-2.5 py-1 text-[12px] font-bold whitespace-nowrap shadow-[0_6px_14px_-8px_rgba(0,0,0,0.4)] ${
                    rank ? "bg-text text-signal" : "bg-paper text-text-muted ring-1 ring-line"
                  }`}
                  style={{ left: `${((tx / SIZE) * 100).toFixed(2)}%`, top: `${((ty / SIZE) * 100).toFixed(2)}%` }}
                >
                  {rank ? `#${rank}` : "Not named"}
                </motion.span>
              )}
            </AnimatePresence>
          </div>
        );
      })}

      {/* Centre: the score and the question being checked */}
      <div className="absolute inset-[24%] flex flex-col items-center justify-center rounded-full bg-paper text-center shadow-[0_1px_0_rgba(255,255,255,0.9)_inset,0_24px_50px_-26px_rgba(29,29,31,0.45)]">
        <p className="text-[10.5px] font-semibold tracking-[0.16em] text-text-faint uppercase">AI visibility</p>
        <p className="mt-1 text-[clamp(44px,6vw,64px)] leading-none font-semibold tracking-[-0.05em] text-text tabular-nums">
          {display}
          <span className="text-[0.45em] text-text-muted">%</span>
        </p>
        <AnimatePresence mode="wait">
          <motion.p
            key={done ? `done-${run}` : `q-${run}`}
            initial={reduce ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4, transition: { duration: 0.12 } }}
            className="mt-2 max-w-[78%] text-[12px] leading-snug text-text-muted"
          >
            {done ? `Mentioned in ${MARKETED_ENGINES.filter((id) => current.ranks[id]).length} of 5` : `“${current.q}”`}
          </motion.p>
        </AnimatePresence>
        <p className="mt-2 text-[10.5px] text-text-faint">{DEMO_BRAND.name} · example</p>
      </div>
    </div>

      {/* Controls: pick a question, run it, read what to do next */}
      <div className="relative mt-12 h-[178px]">
        <AnimatePresence mode="wait">
          {stage === "improve" ? (
            <motion.div
              key={`tip-${run}`}
              initial={reduce ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6, transition: { duration: 0.15 } }}
              transition={{ duration: 0.35, ease: EASE }}
              className="absolute inset-x-0 top-0 overflow-hidden rounded-[18px] border border-line bg-paper p-4 pl-5 text-left shadow-[0_14px_30px_-20px_rgba(29,29,31,0.4)]"
            >
              {/* Coloured edge in the result's tone */}
              <span aria-hidden className={`absolute inset-y-3 left-0 w-1 rounded-r-full ${TONE[current.card.tone].bar}`} />
              <div className="flex items-center justify-between gap-3">
                <p className="text-[11px] font-semibold tracking-[0.14em] text-text-faint uppercase">What to do next</p>
                <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${TONE[current.card.tone].chip}`}>
                  <span aria-hidden>{TONE[current.card.tone].icon}</span>
                  {TONE[current.card.tone].label}
                </span>
              </div>
              <p className="mt-1.5 text-[15px] font-semibold text-text">{current.card.title}</p>
              <p className="mt-1 text-[13.5px] leading-snug text-text-muted">{current.tip}</p>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <span className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[12.5px] font-semibold ${TONE[current.card.tone].chip}`}>→ {current.card.action}</span>
              <button type="button" onClick={() => pick((run + 1) % RUNS.length)} className="text-[13px] font-semibold text-text underline decoration-line underline-offset-4 hover:decoration-text">
                Try another question →
              </button>
              </div>
            </motion.div>
          ) : stage === "start" ? (
            <motion.div
              key="starting"
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.15 } }}
              className="absolute inset-x-0 top-0 flex justify-center"
            >
              <span className="inline-flex h-10 items-center gap-2.5 rounded-full bg-paper px-5 text-[14px] font-semibold text-text ring-1 ring-line">
                <span aria-hidden className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-line border-t-text" />
                Starting a check…
              </span>
            </motion.div>
          ) : stage === "check" ? (
            <motion.div
              key="checking"
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.15 } }}
              className="absolute inset-x-0 top-0 flex justify-center"
            >
              <span className="inline-flex h-10 items-center gap-2.5 rounded-full bg-paper px-5 text-[14px] font-semibold text-text ring-1 ring-line">
                <span className="relative flex h-2.5 w-2.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-chart-positive opacity-60" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-chart-positive" />
                </span>
                Checking 5 assistants… {Math.min(lit, 5)}/5
              </span>
            </motion.div>
          ) : (
            <motion.div
              key="ask"
              initial={reduce ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, transition: { duration: 0.15 } }}
              className="absolute inset-x-0 top-0 flex flex-col items-center gap-3"
            >
              <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Pick a question">
                {RUNS.map((r, i) => (
                  <button
                    key={r.chip}
                    type="button"
                    onClick={() => pick(i)}
                    aria-pressed={i === run}
                    className={`rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors disabled:cursor-default ${
                      i === run ? "bg-text text-paper" : "bg-paper text-text-muted ring-1 ring-line hover:text-text"
                    }`}
                  >
                    {r.chip}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={runCheck}
                className="inline-flex h-10 items-center gap-2 rounded-full bg-signal px-5 text-[14px] font-bold text-ink shadow-[0_8px_20px_-8px_rgba(110,170,10,0.8)] transition-transform active:scale-[0.97] disabled:opacity-70"
              >
                Run this check ▶
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

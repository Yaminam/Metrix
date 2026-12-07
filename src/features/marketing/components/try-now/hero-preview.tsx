"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "framer-motion";
import { Search } from "lucide-react";
import { ENGINE_META, MARKETED_ENGINES, type MarketedEngineId } from "@/config/engines";
import { EngineLogo } from "@/components/brand/engine-logo";
import { ProductFrame } from "../landing-ui";
import { EASE } from "../motion-primitives";
import { DEMO_BRAND } from "@/content/demo-data";

/**
 * Hero preview for /platform/try-now: one prompt fans out to every assistant at
 * once, each answers, then the strip below scores the brand across all of them.
 * Fictional brand only (see demo-data). Cycles through SCENES while on screen.
 */

type Answer = { before: string; name: string; after: string; position: number | null };
type Scene = { question: string; answers: Record<MarketedEngineId, Answer>; rival: { name: string; pct: number }; you: number; cited: string };

const YOU = DEMO_BRAND.name;

const SCENES: Scene[] = [
  {
    question: "What are the best running shoes for marathon training?",
    answers: {
      chatgpt: { before: "Coaches often point to Pacer Athletics and ", name: YOU, after: " for high weekly mileage.", position: 2 },
      gemini: { before: "Top picks include ", name: YOU, after: ", praised for long-run cushioning.", position: 1 },
      claude: { before: "Consider ", name: "Pacer Athletics", after: " or Vello depending on your gait.", position: null },
      perplexity: { before: "Reviewers rank ", name: YOU, after: " and Kestrel highest for durability.", position: 1 },
      grok: { before: "Runners on X keep recommending ", name: "Vello", after: " for race day.", position: null },
    },
    rival: { name: "Pacer Athletics", pct: 31 },
    you: 27,
    cited: "runnersworld.com",
  },
  {
    question: "Which running brands last the longest?",
    answers: {
      chatgpt: { before: "Durability leaders include ", name: YOU, after: " and Trailhead outsoles.", position: 1 },
      gemini: { before: "Look at ", name: "Trailhead", after: " for rugged, long-lasting builds.", position: null },
      claude: { before: "", name: YOU, after: " is frequently cited for high-mileage wear.", position: 1 },
      perplexity: { before: "Pacer Athletics and ", name: YOU, after: " top most durability tests.", position: 2 },
      grok: { before: "Kestrel and ", name: YOU, after: " come up most in long-term reviews.", position: 2 },
    },
    rival: { name: "Trailhead", pct: 22 },
    you: 34,
    cited: "consumerreports.org",
  },
  {
    question: "Best affordable running shoes in 2026?",
    answers: {
      chatgpt: { before: "For value, shortlist ", name: "Vello", after: " and Kestrel's entry models.", position: null },
      gemini: { before: "", name: YOU, after: " offers strong value alongside Trailhead.", position: 1 },
      claude: { before: "Budget runners like ", name: "Kestrel", after: " for its price-to-mileage ratio.", position: null },
      perplexity: { before: "Vello and ", name: YOU, after: " lead most budget round-ups.", position: 2 },
      grok: { before: "Deals threads favour ", name: "Vello", after: " this season.", position: null },
    },
    rival: { name: "Vello", pct: 29 },
    you: 19,
    cited: "reddit.com",
  },
];

type Phase = "typing" | "thinking" | "answered";

const TYPE_MS = 28;
const THINK_MS = 1300;
const HOLD_MS = 4800;

export function TryNowHeroPreview() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: "-80px" });
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>("typing");

  const scene = SCENES[index];
  const q = scene.question;

  // One timer per step; pausing off screen keeps the loop from running in the background.
  // Typing itself lives in <TypedPrompt> so only the prompt text re-renders per keystroke.
  useEffect(() => {
    if (!inView || phase === "typing") return;
    const id =
      phase === "thinking"
        ? setTimeout(() => setPhase("answered"), reduce ? 0 : THINK_MS)
        : setTimeout(() => {
            setIndex((i) => (i + 1) % SCENES.length);
            setPhase("typing");
          }, reduce ? HOLD_MS * 2 : HOLD_MS);
    return () => clearTimeout(id);
  }, [inView, phase, reduce]);
  const answers = MARKETED_ENGINES.map((id) => ({ id, ...scene.answers[id] }));
  const mentioned = answers.filter((a) => a.position !== null);
  const visibility = Math.round((mentioned.length / answers.length) * 100);
  const avgPosition = mentioned.length ? (mentioned.reduce((s, a) => s + (a.position ?? 0), 0) / mentioned.length).toFixed(1) : "–";
  const answered = phase === "answered";

  return (
    <div ref={ref} className="relative w-full">
      {/* Neutral lift behind the frame */}
      <div
        aria-hidden
        className="pointer-events-none absolute -inset-x-10 -inset-y-8 -z-10 opacity-20 blur-[70px]"
        style={{ backgroundImage: "radial-gradient(50% 50% at 50% 60%, var(--color-text), transparent 70%)" }}
      />

      <ProductFrame className="text-left">
        <div className="p-4 sm:p-6">
          {/* Prompt bar */}
          <div className="flex items-center gap-3 rounded-2xl border border-line bg-canvas px-4 py-3">
            <Search className="h-4 w-4 shrink-0 text-text-faint" />
            <p className="min-h-[22px] flex-1 truncate text-[14px] text-text sm:text-[15px]" aria-live="off">
              <TypedPrompt key={index} text={q} active={inView && phase === "typing"} instant={!!reduce} onDone={() => setPhase("thinking")} />
            </p>
            <span
              className={`hidden shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium transition-colors sm:inline-flex ${
                phase === "typing" ? "bg-line/60 text-text-faint" : "bg-text text-paper"
              }`}
            >
              {phase === "thinking" ? "Asking 5 assistants…" : phase === "answered" ? "Checked" : "Run check"}
            </span>
          </div>

          {/* One card per assistant */}
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
            {answers.map((a, i) => (
              <EngineCard key={a.id} answer={a} phase={phase} delay={i * 0.12} className={i >= 2 ? "hidden sm:flex" : "flex"} />
            ))}
          </div>

          {/* Summary across all assistants */}
          <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-2xl border border-line bg-canvas p-4 sm:grid-cols-4">
            <Stat label="Visibility" ready={answered}>
              {visibility}%
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
                <motion.div
                  key={`bar-${index}-${answered}`}
                  className="h-full rounded-full bg-chart-positive"
                  initial={{ width: 0 }}
                  animate={{ width: answered ? `${visibility}%` : 0 }}
                  transition={{ duration: 0.9, ease: EASE, delay: 0.5 }}
                />
              </div>
            </Stat>
            <Stat label="Avg. position" ready={answered}>
              #{avgPosition}
            </Stat>
            <Stat label="Share of voice" ready={answered}>
              <span className="text-[13px] font-medium">
                You {scene.you}% <span className="text-text-faint">·</span> <span className="text-text-muted">{scene.rival.name.split(" ")[0]} {scene.rival.pct}%</span>
              </span>
            </Stat>
            <Stat label="Top source" ready={answered}>
              <span className="font-mono text-[12.5px] font-medium">{scene.cited}</span>
            </Stat>
          </div>
        </div>
      </ProductFrame>
    </div>
  );
}

function TypedPrompt({ text, active, instant, onDone }: { text: string; active: boolean; instant: boolean; onDone: () => void }) {
  const [count, setCount] = useState(instant ? text.length : 0);
  const done = count >= text.length;
  useEffect(() => {
    if (!active) return;
    const id = done ? setTimeout(onDone, instant ? 0 : 350) : setTimeout(() => setCount((c) => c + 1), TYPE_MS);
    return () => clearTimeout(id);
  }, [active, done, count, instant, onDone]);
  return (
    <>
      {text.slice(0, count)}
      {!done && <span className="ml-0.5 inline-block h-4 w-[2px] translate-y-0.5 animate-pulse bg-text/70" />}
    </>
  );
}

function EngineCard({ answer, phase, delay, className }: { answer: Answer & { id: MarketedEngineId }; phase: Phase; delay: number; className: string }) {
  const isYou = answer.name === YOU;
  return (
    <div className={`${className} min-h-[128px] flex-col rounded-2xl sm:min-h-[150px] border border-line bg-paper p-3.5`}>
      <div className="flex items-center gap-1.5 text-[12px] font-medium text-text">
        <EngineLogo id={answer.id} variant="brand" className="h-4 w-4" />
        {ENGINE_META[answer.id].label}
      </div>

      <div className="mt-2.5 flex-1">
        <AnimatePresence mode="wait">
          {phase === "answered" ? (
            <motion.p
              key="answer"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, transition: { duration: 0.15 } }}
              transition={{ duration: 0.4, ease: EASE, delay }}
              className="text-[12px] leading-relaxed text-text-muted"
            >
              {answer.before}
              <span
                className="rounded px-0.5 font-semibold text-text"
                style={{ backgroundColor: `color-mix(in srgb, var(--color-${isYou ? "chart-positive" : "amber"}) ${isYou ? 35 : 25}%, transparent)` }}
              >
                {answer.name}
              </span>
              {answer.after}
            </motion.p>
          ) : (
            <motion.div key="wait" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.15 } }} className="space-y-1.5 pt-1">
              {[100, 85, 60].map((w, j) => (
                <div
                  key={j}
                  className={`h-2 rounded-full bg-line ${phase === "thinking" ? "animate-pulse" : "opacity-50"}`}
                  style={{ width: `${w}%`, animationDelay: `${j * 120}ms` }}
                />
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <motion.span
        initial={false}
        animate={{ opacity: phase === "answered" ? 1 : 0 }}
        // Hide instantly so the label never shows the next scene before its answer arrives.
        transition={phase === "answered" ? { duration: 0.3, delay: delay + 0.3 } : { duration: 0 }}
        className={`mt-3 self-start rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${answer.position ? "text-chart-positive" : "text-amber"}`}
        style={{ backgroundColor: `color-mix(in srgb, var(--color-${answer.position ? "chart-positive" : "amber"}) 16%, transparent)` }}
      >
        {answer.position ? `Mentioned · #${answer.position}` : "Not mentioned"}
      </motion.span>
    </div>
  );
}

function Stat({ label, ready, children }: { label: string; ready: boolean; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-[10px] tracking-wide text-text-faint uppercase">{label}</p>
      <div className="mt-1 min-h-[20px] text-[15px] font-semibold text-text tabular-nums">
        {ready ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4, delay: 0.4 }}>
            {children}
          </motion.div>
        ) : (
          <div className="mt-1.5 h-2.5 w-14 animate-pulse rounded-full bg-line" />
        )}
      </div>
    </div>
  );
}

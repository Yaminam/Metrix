"use client";

import { useRef, useState } from "react";
import { motion, useMotionValueEvent, useReducedMotion, useScroll, useSpring } from "framer-motion";
import { Check, Globe, ListChecks, Play, Sparkles } from "lucide-react";
import { MARKETED_ENGINES, ENGINE_META } from "@/lib/engines";
import { EngineLogo } from "./engine-logo";
import { ACCENTS, Container, Section, tint, type AccentKey } from "./landing-ui";
import { EASE } from "./motion-primitives";
import { DEMO_BRAND } from "./demo-data";

const STEPS: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  body: string;
  accent: AccentKey;
}[] = [
  {
    icon: Globe,
    title: "Add your domain",
    body: "We read your site, draft your brand profile and find the competitors AI already compares you with.",
    accent: "blue",
  },
  {
    icon: Sparkles,
    title: "Pick the questions",
    body: "AI-suggested prompts, written the way someone in your market would actually ask them.",
    accent: "purple",
  },
  {
    icon: ListChecks,
    title: "Choose your engines",
    body: "ChatGPT, Gemini, Claude, Perplexity, Grok, and the model tier each one runs.",
    accent: "orange",
  },
  {
    icon: Play,
    title: "See where you stand",
    body: "Mentions, ranking, sentiment, sources and gaps, with the raw answer behind every number.",
    accent: "green",
  },
];

const PROMPTS = ["Best running shoes for marathon training?", "Which running brands last longest?"];

/* The small preview under each step. `live` replays its animation every time the
   step becomes the active one, so the row always has something moving in it. */
function StepVisual({ index, accent, live }: { index: number; accent: AccentKey; live: boolean }) {
  const color = ACCENTS[accent];

  if (index === 0) {
    return (
      <div className="relative flex items-center gap-2 overflow-hidden rounded-lg border border-line bg-canvas px-3 py-2">
        {live && (
          <motion.span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 w-16"
            style={{ backgroundImage: `linear-gradient(90deg, transparent, ${tint(accent, 26)}, transparent)` }}
            initial={{ x: "-80%" }}
            animate={{ x: "420%" }}
            transition={{ duration: 1.4, ease: EASE }}
          />
        )}
        <Globe className="relative h-3.5 w-3.5 shrink-0" style={{ color }} />
        <span className="relative truncate text-[12px] text-text">{DEMO_BRAND.domain}</span>
        <motion.span
          className="relative ml-auto shrink-0 rounded bg-chart-positive/10 px-1.5 py-0.5 text-[10px] font-medium text-chart-positive"
          initial={false}
          animate={live ? { scale: [0.8, 1.08, 1], opacity: 1 } : { scale: 1, opacity: 0.6 }}
          transition={{ duration: 0.5, ease: EASE, delay: live ? 0.5 : 0 }}
        >
          Found
        </motion.span>
      </div>
    );
  }

  if (index === 1) {
    return (
      <div className="space-y-1.5">
        {PROMPTS.map((p, i) => (
          <div key={p} className="flex items-center gap-2 rounded-lg border border-line bg-canvas px-3 py-2">
            <motion.span
              className="grid h-3.5 w-3.5 shrink-0 place-items-center rounded-full text-white"
              style={{ backgroundColor: color }}
              initial={false}
              animate={live ? { scale: [0, 1.25, 1] } : { scale: 1 }}
              transition={{ duration: 0.4, ease: EASE, delay: live ? 0.25 + i * 0.25 : 0 }}
            >
              <Check className="h-2 w-2" strokeWidth={4} />
            </motion.span>
            <span className="truncate text-[11.5px] text-text">{p}</span>
          </div>
        ))}
      </div>
    );
  }

  if (index === 2) {
    return (
      <div className="flex flex-wrap gap-1.5">
        {MARKETED_ENGINES.map((id, i) => {
          const picked = i < 3;
          return (
            <motion.span
              key={id}
              className="inline-flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px]"
              initial={false}
              animate={
                picked
                  ? {
                      borderColor: `color-mix(in srgb, ${ENGINE_META[id].colorVar} 45%, transparent)`,
                      backgroundColor: `color-mix(in srgb, ${ENGINE_META[id].colorVar} 10%, transparent)`,
                      color: "var(--color-text)",
                      scale: live ? [1, 1.06, 1] : 1,
                    }
                  : { borderColor: "var(--color-line)", backgroundColor: "transparent", color: "var(--color-text-faint)", scale: 1 }
              }
              transition={{ duration: 0.45, ease: EASE, delay: live && picked ? 0.2 + i * 0.18 : 0 }}
            >
              <EngineLogo id={id} variant="brand" className="h-3 w-3" />
              {ENGINE_META[id].label}
            </motion.span>
          );
        })}
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-line bg-canvas px-3 py-2.5">
      <div className="flex items-center justify-between text-[11px] text-text-muted">
        <span>Visibility</span>
        <span className="font-semibold tabular-nums" style={{ color }}>
          62%
        </span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-paper">
        <motion.div
          className="h-full rounded-full"
          style={{ backgroundColor: color }}
          initial={false}
          animate={{ width: live ? "62%" : "18%" }}
          transition={{ duration: 1.1, ease: EASE, delay: live ? 0.15 : 0 }}
        />
      </div>
    </div>
  );
}

// Cards sit at alternating heights and angles, taped down along the route.
const OFFSET = ["lg:mt-0", "lg:mt-16", "lg:mt-4", "lg:mt-20"];
const TILT = [-2, 1.5, -1.25, 2];

export function HowItWorks() {
  const reduce = useReducedMotion() ?? false;
  const ref = useRef<HTMLDivElement>(null);
  // Scroll drives the whole section: the route draws itself and each card lights up as it is reached.
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 80%", "end 55%"] });
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 24, mass: 0.4 });
  const [active, setActive] = useState(reduce ? STEPS.length - 1 : -1);

  // Only re-render when the lit step actually changes, not on every scroll tick.
  const activeRef = useRef(active);
  useMotionValueEvent(scrollYProgress, "change", (v) => {
    if (reduce) return;
    const next = Math.min(STEPS.length - 1, Math.floor(v * STEPS.length + 0.15));
    if (next !== activeRef.current) {
      activeRef.current = next;
      setActive(next);
    }
  });

  return (
    <Section id="how-it-works" tone="canvas">
      <Container>
        <div className="grid items-end gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-16">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.16em] text-text-faint uppercase">How it works</p>
            <h2 className="mt-3 text-[30px] leading-[1.08] font-medium tracking-[-0.025em] text-balance text-text sm:text-[40px] lg:text-[46px] short:lg:text-[36px] short:sm:text-[34px] tiny:text-[25px]">
              From domain to first answer in minutes
            </h2>
          </div>
          <p className="max-w-md text-[15.5px] leading-relaxed text-pretty text-text-muted lg:pb-2">
            No tags to install, no data to import. Paste a domain and MentionIndex does the setup work for you.
          </p>
        </div>

        <div ref={ref} className="relative mt-8 lg:mt-14 short:lg:mt-10">
          {/* The route: a dashed path, with the travelled part drawn solid as you scroll */}
          <svg aria-hidden viewBox="0 0 1000 140" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 top-6 hidden h-[140px] w-full lg:block">
            <path
              d="M40 40 C 170 40, 200 110, 320 110 S 470 40, 560 50 S 740 125, 860 120 S 960 100, 990 100"
              fill="none"
              stroke="var(--color-text-faint)"
              strokeWidth="2"
              strokeDasharray="2 9"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
            <motion.path
              d="M40 40 C 170 40, 200 110, 320 110 S 470 40, 560 50 S 740 125, 860 120 S 960 100, 990 100"
              fill="none"
              stroke="var(--color-signal)"
              strokeWidth="4"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
              style={{ pathLength: reduce ? 1 : progress }}
            />
          </svg>

          <ol className="relative -mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pt-4 pb-2 sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-4 lg:gap-6 lg:overflow-visible lg:px-0">
            {STEPS.map((step, i) => {
              const lit = i <= active;
              const live = i === active;
              const color = ACCENTS[step.accent];
              return (
                <li key={step.title} className={`w-[82%] shrink-0 snap-center sm:w-[46%] lg:w-auto ${OFFSET[i]}`}>
                  <motion.div
                    animate={{ rotate: lit ? 0 : TILT[i], y: lit ? -6 : 0 }}
                    transition={{ type: "spring", stiffness: 260, damping: 20 }}
                    className="relative flex h-full flex-col rounded-[24px] border bg-paper p-5 pt-7 shadow-[0_14px_28px_-18px_rgba(29,29,31,0.35)] transition-[border-color] duration-500 will-change-transform"
                    style={{ borderColor: lit ? `color-mix(in srgb, ${color} 45%, var(--color-line))` : "var(--color-line)" }}
                  >
                    {/* A strip of tape holding the card down */}
                    <span
                      aria-hidden
                      className="absolute -top-3 left-1/2 h-6 w-20 -translate-x-1/2 rounded-[3px] opacity-80"
                      style={{
                        transform: `translateX(-50%) rotate(${TILT[i] * -2}deg)`,
                        backgroundColor: lit ? `color-mix(in srgb, ${color} 35%, #fff8d6)` : "#efe9d2",
                        boxShadow: "0 1px 2px rgba(0,0,0,0.08)",
                      }}
                    />

                    <div className="flex items-start justify-between">
                      <motion.span
                        className="grid h-11 w-11 place-items-center rounded-2xl"
                        initial={false}
                        animate={lit ? { backgroundColor: color, color: "#fff" } : { backgroundColor: tint(step.accent, 12), color }}
                        transition={{ duration: 0.4, ease: EASE }}
                      >
                        <step.icon className="h-5 w-5" />
                      </motion.span>
                      <span
                        className="font-mono text-[44px] leading-none font-bold tracking-tight text-transparent transition-[-webkit-text-stroke-color] duration-500"
                        style={{ WebkitTextStroke: `1.5px ${lit ? color : "var(--color-line)"}` }}
                      >
                        {String(i + 1).padStart(2, "0")}
                      </span>
                    </div>

                    <h3 className="mt-5 text-[17px] font-semibold tracking-tight text-text">{step.title}</h3>
                    <p className="mt-2 text-[13.5px] leading-relaxed text-text-muted">{step.body}</p>

                    <div className="mt-auto pt-5">
                      <motion.div
                        className="rounded-xl p-2"
                        initial={false}
                        animate={{ backgroundColor: tint(step.accent, lit ? 10 : 4), opacity: lit ? 1 : 0.55 }}
                        transition={{ duration: 0.4, ease: EASE }}
                      >
                        <StepVisual index={i} accent={step.accent} live={live} />
                      </motion.div>
                    </div>
                  </motion.div>
                </li>
              );
            })}
          </ol>
        </div>
      </Container>
    </Section>
  );
}

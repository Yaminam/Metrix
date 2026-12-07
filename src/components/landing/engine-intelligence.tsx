"use client";

import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { MARKETED_ENGINES, ENGINE_META, type MarketedEngineId } from "@/lib/engines";
import { displayModelName } from "@/lib/engines/model-tiers";
import { EngineLogo } from "./engine-logo";
import { Container, Section } from "./landing-ui";
import { EASE } from "./motion-primitives";
import { ENGINE_BRAND } from "./engine-brand";

// Condensed from the in-app Recommendations guidance, how each engine grounds
// its answers, which is what actually moves visibility there.
const LEVERS: Record<MarketedEngineId, string> = {
  chatgpt: "Leans on well-indexed, clearly structured pages. Answer common questions directly, in plain language.",
  gemini: "Draws on Google's index and Search-linked sources, classic SEO fundamentals carry straight over.",
  claude: "Favours established, consistently published sources. A steady publishing record compounds here.",
  perplexity: "Cites sources inline, so being featured on frequently cited third-party sites is the fastest lever.",
  grok: "Pulls from real-time conversation on X, an active presence moves visibility here fastest.",
};

const SCORES: Record<MarketedEngineId, number> = { perplexity: 74, chatgpt: 72, gemini: 64, grok: 50, claude: 48 };

const RANKED = [...MARKETED_ENGINES].sort((a, b) => SCORES[b] - SCORES[a]);

const VIEW = { once: true, amount: 0.3 } as const;

/** One podium pillar in the assistant's brand colours, height = its score. */
function Pillar({ id, rank, selected, onSelect, reduce }: { id: MarketedEngineId; rank: number; selected: boolean; onSelect: () => void; reduce: boolean }) {
  const brand = ENGINE_BRAND[id];

  return (
    <li className="flex min-w-0 flex-1 flex-col items-center justify-end">
      <button
        type="button"
        onMouseEnter={onSelect}
        onFocus={onSelect}
        onClick={onSelect}
        aria-pressed={selected}
        aria-label={`${ENGINE_META[id].label}: ${SCORES[id]}% visibility`}
        className="group flex w-full max-w-[150px] flex-col items-center focus-visible:outline-none"
      >
        <motion.span
          className={`relative flex w-full origin-bottom flex-col will-change-transform items-center justify-between rounded-t-[22px] rounded-b-[12px] border-[4px] border-white px-1.5 pt-3 pb-3 sm:rounded-t-[30px] sm:px-3 sm:pt-4 ${
            brand.outlined ? "shadow-[0_0_0_1px_var(--color-line),0_12px_20px_-14px_rgba(29,29,31,0.35)]" : "shadow-[0_12px_20px_-12px_rgba(29,29,31,0.4)]"
          } ${selected ? "ring-2 ring-text ring-offset-4 ring-offset-paper" : ""}`}
          style={{
            height: `calc(var(--podium-max) * ${SCORES[id] / 80})`,
            background: `radial-gradient(120% 60% at 0% 0%, rgba(255,255,255,${brand.outlined ? 0 : 0.2}), transparent 60%), ${brand.background}`,
            color: brand.ink,
          }}
          initial={reduce ? false : { scaleY: 0 }}
          whileInView={{ scaleY: 1 }}
          viewport={VIEW}
          animate={{ y: selected ? -10 : 0 }}
          transition={{ type: "spring", stiffness: 220, damping: 26, delay: reduce ? 0 : 0.1 + rank * 0.1 }}
        >
          <span className="grid h-9 w-9 place-items-center rounded-full bg-white/95 text-[#0d0d0d] shadow-[0_4px_10px_-4px_rgba(0,0,0,0.35)] sm:h-11 sm:w-11">
            <EngineLogo id={id} variant="brand" className="h-4 w-4 sm:h-5 sm:w-5" />
          </span>
          <span className="text-center">
            <span className="block text-[20px] leading-none font-extrabold tracking-[-0.03em] tabular-nums sm:text-[34px]">{SCORES[id]}%</span>
            <span className="mt-1 hidden text-[12px] font-semibold sm:block" style={{ color: brand.muted }}>
              {ENGINE_META[id].label}
            </span>
          </span>
        </motion.span>
        <span className="mt-3 flex items-center gap-1.5 text-[12px] font-semibold text-text-muted">
          <span className="font-mono text-text-faint">#{rank + 1}</span>
          <span className="hidden truncate sm:inline">{ENGINE_META[id].label}</span>
        </span>
      </button>
    </li>
  );
}

export function EngineIntelligence() {
  const reduce = useReducedMotion() ?? false;
  const [selected, setSelected] = useState<MarketedEngineId>(RANKED[0]);

  return (
    <Section id="platforms">
      <Container>
        <div className="grid items-end gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-16">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.16em] text-text-faint uppercase">Engine by engine</p>
            <h2 className="mt-3 text-[30px] leading-[1.08] font-medium tracking-[-0.025em] text-balance text-text sm:text-[40px] lg:text-[46px] short:lg:text-[36px] short:sm:text-[34px] tiny:text-[25px]">
              Each assistant has its own taste. We track all five.
            </h2>
          </div>
          <p className="hidden max-w-md text-[15.5px] leading-relaxed text-pretty text-text-muted sm:block lg:pb-2">
            What earns a mention in Perplexity won&apos;t earn one in Claude, so every engine is scored separately. Hover a pillar to see its taste.
          </p>
        </div>

        {/* The podium */}
        <div className="relative mx-auto mt-10 max-w-4xl [--podium-max:min(300px,30svh)] max-sm:[--podium-max:min(240px,28svh)] short:mt-7">
          <ul className="relative z-10 flex items-end gap-2.5 [contain:layout_paint] sm:gap-5" style={{ minHeight: "calc(var(--podium-max) + 40px)" }}>
            {RANKED.map((id, i) => (
              <Pillar key={id} id={id} rank={i} selected={selected === id} onSelect={() => setSelected(id)} reduce={reduce} />
            ))}
          </ul>
          {/* Floor line */}
          <div aria-hidden className="absolute inset-x-0 bottom-[30px] h-px bg-line" />
        </div>

        {/* The selected assistant's taste */}
        <div
          className={`relative mx-auto mt-8 max-w-3xl overflow-hidden rounded-[24px] border border-line bg-paper p-5 shadow-[0_18px_36px_-24px_rgba(29,29,31,0.4)] sm:p-7 short:mt-6 short:p-5`}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={selected}
              initial={reduce ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6, transition: { duration: 0.15 } }}
              transition={{ duration: 0.3, ease: EASE }}
              className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6"
            >
              <span
                className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl ${ENGINE_BRAND[selected].outlined ? "border border-line" : ""}`}
                style={{ background: ENGINE_BRAND[selected].background, color: ENGINE_BRAND[selected].ink }}
              >
                <EngineLogo id={selected} className="h-6 w-6" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="text-[17px] font-semibold text-text">{ENGINE_META[selected].label}</span>
                  <span className="rounded-md bg-canvas px-2 py-0.5 font-mono text-[11.5px] text-text-muted">{displayModelName(selected)}</span>
                  <span className="text-[12px] text-text-faint">· sample brand, last 30 days</span>
                </p>
                <p className="mt-1.5 text-[15px] leading-relaxed text-text">{LEVERS[selected]}</p>
              </div>
              <Link
                href={`/platforms/${selected}`}
                className="group inline-flex shrink-0 items-center gap-1.5 text-[13.5px] font-semibold text-text"
              >
                Track {ENGINE_META[selected].label}
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </motion.div>
          </AnimatePresence>
        </div>

        <p className="mt-6 text-center text-[12.5px] text-text-faint max-sm:hidden short:hidden">
          New assistants are added when they start driving real discovery, same rule: official API, full answer stored.
        </p>
      </Container>
    </Section>
  );
}

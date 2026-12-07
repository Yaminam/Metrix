"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { BadgeCheck } from "lucide-react";
import { MARKETED_ENGINES, ENGINE_META } from "@/lib/engines";
import { displayModelName } from "@/lib/engines/model-tiers";
import { EngineLogo } from "./engine-logo";
import { Container } from "./landing-ui";
import { ENGINE_BRAND } from "./engine-brand";

const MAKERS: Record<string, string> = {
  chatgpt: "OpenAI",
  gemini: "Google",
  claude: "Anthropic",
  perplexity: "Perplexity AI",
  grok: "xAI",
};

// Each sticker lands at its own angle and height, like they were slapped on by hand.
const TILT = [-7, 5, -3, 8, -5];
const LIFT = [6, -10, 4, -6, 10];

const VIEW = { once: true, amount: 0.4 } as const;


/** A die-cut sticker: brand colour on the front, the model behind it on the back. */
function Sticker({ id, i }: { id: (typeof MARKETED_ENGINES)[number]; i: number }) {
  const reduce = useReducedMotion() ?? false;
  const [flipped, setFlipped] = useState(false);
  const meta = ENGINE_META[id];

  return (
    <motion.li
      initial={reduce ? false : { opacity: 0, scale: 1.6, rotate: TILT[i] * 2.5, y: -30 }}
      whileInView={{ opacity: 1, scale: 1, rotate: TILT[i], y: LIFT[i] }}
      viewport={VIEW}
      transition={{ type: "spring", stiffness: 520, damping: 22, mass: 0.9, delay: reduce ? 0 : 0.12 + i * 0.13 }}
      whileHover={reduce ? undefined : { rotate: 0, scale: 1.07, y: LIFT[i] - 6, transition: { type: "spring", stiffness: 400, damping: 12 } }}
      className="list-none [perspective:900px]"
    >
      {/* The button is the stable hit area; only the card inside it rotates. Listening on the
          rotating element made it flicker: edge-on mid-flip it has no width, so the pointer
          "left", it flipped back, the pointer "entered" again, and so on. */}
      <button
        type="button"
        onPointerEnter={(e) => e.pointerType === "mouse" && setFlipped(true)}
        onPointerLeave={(e) => e.pointerType === "mouse" && setFlipped(false)}
        onFocus={(e) => e.currentTarget.matches(":focus-visible") && setFlipped(true)}
        onBlur={() => setFlipped(false)}
        // Mouse users flip on hover, so a click would only undo it; taps and keys toggle.
        onClick={(e) => e.nativeEvent instanceof PointerEvent && e.nativeEvent.pointerType === "mouse" ? undefined : setFlipped((f) => !f)}
        aria-pressed={flipped}
        aria-label={`${meta.label} by ${MAKERS[id]}, checked through its official API with ${displayModelName(id)}`}
        className="relative block h-[132px] w-[150px] cursor-pointer rounded-[26px] focus-visible:outline-none sm:h-[148px] sm:w-[168px]"
      >
        <span
          className="pointer-events-none absolute inset-0 block [transform-style:preserve-3d] transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
          style={{ transform: flipped ? "rotateY(180deg)" : "rotateY(0deg)" }}
        >
        {/* Front */}
        <span
          className={`absolute inset-0 flex flex-col justify-between rounded-[26px] border-[5px] border-white p-4 text-left [backface-visibility:hidden] ${
            ENGINE_BRAND[id].outlined
              ? "shadow-[0_0_0_1px_var(--color-line),0_18px_30px_-14px_rgba(29,29,31,0.35)]"
              : "shadow-[0_2px_0_rgba(0,0,0,0.06),0_18px_30px_-14px_rgba(29,29,31,0.45)]"
          }`}
          style={{
            background: `radial-gradient(120% 80% at 0% 0%, rgba(255,255,255,${ENGINE_BRAND[id].outlined ? 0 : 0.22}), transparent 55%), ${ENGINE_BRAND[id].background}`,
            color: ENGINE_BRAND[id].ink,
          }}
        >
          <EngineLogo id={id} className="h-9 w-9" />
          <span>
            <span className="block text-[18px] leading-tight font-extrabold tracking-[-0.01em]">{meta.label}</span>
            <span className="block text-[11.5px] font-medium" style={{ color: ENGINE_BRAND[id].muted }}>
              {MAKERS[id]}
            </span>
          </span>
        </span>

        {/* Back */}
        <span className="absolute inset-0 flex flex-col justify-between rounded-[26px] border-[5px] border-white bg-text p-4 text-left text-paper [backface-visibility:hidden] [transform:rotateY(180deg)] shadow-[0_2px_0_rgba(0,0,0,0.06),0_18px_30px_-14px_rgba(29,29,31,0.45)]">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-[0.08em] text-signal uppercase">
            <BadgeCheck className="h-4 w-4" />
            Official API
          </span>
          <span>
            <span className="block text-[10.5px] text-paper/55">Model we ask</span>
            <span className="mt-0.5 block font-mono text-[12.5px] leading-snug break-words">{displayModelName(id)}</span>
          </span>
        </span>
        </span>
      </button>
    </motion.li>
  );
}

/** Phones: five mini stickers fanned in one row; tapping one shows its model in a card below. */
function MobileStickers() {
  const reduce = useReducedMotion() ?? false;
  const [picked, setPicked] = useState<(typeof MARKETED_ENGINES)[number]>(MARKETED_ENGINES[0]);
  const meta = ENGINE_META[picked];

  return (
    <div className="mt-7 sm:hidden">
      <ul className="flex items-end justify-center">
        {MARKETED_ENGINES.map((id, i) => {
          const brand = ENGINE_BRAND[id];
          const on = id === picked;
          return (
            <motion.li
              key={id}
              className="-ml-2 list-none first:ml-0"
              style={{ zIndex: on ? 10 : 5 - Math.abs(i - 2) }}
              initial={reduce ? false : { opacity: 0, scale: 1.5, rotate: TILT[i] * 2.5, y: -20 }}
              whileInView={{ opacity: 1, scale: 1, rotate: TILT[i], y: LIFT[i] / 2 }}
              viewport={VIEW}
              animate={{ y: on ? -12 : LIFT[i] / 2, rotate: on ? 0 : TILT[i], scale: on ? 1.08 : 1 }}
              transition={{ type: "spring", stiffness: 420, damping: 20, delay: reduce ? 0 : 0.1 + i * 0.1 }}
            >
              <button
                type="button"
                onClick={() => setPicked(id)}
                aria-pressed={on}
                aria-label={`${ENGINE_META[id].label} by ${MAKERS[id]}`}
                className={`grid h-[64px] w-[64px] place-items-center rounded-[18px] border-[3px] border-white ${
                  brand.outlined ? "shadow-[0_0_0_1px_var(--color-line),0_10px_18px_-10px_rgba(29,29,31,0.4)]" : "shadow-[0_10px_18px_-8px_rgba(29,29,31,0.45)]"
                } ${on ? "ring-2 ring-text ring-offset-2 ring-offset-paper" : ""}`}
                style={{ background: brand.background, color: brand.ink }}
              >
                <EngineLogo id={id} className="h-7 w-7" />
              </button>
            </motion.li>
          );
        })}
      </ul>

      <div className="mx-auto mt-6 max-w-xs rounded-[18px] border border-line bg-canvas/60 px-4 py-3 text-center">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={picked}
            initial={reduce ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6, transition: { duration: 0.12 } }}
            transition={{ duration: 0.25 }}
          >
            <p className="text-[15px] font-semibold text-text">
              {meta.label} <span className="font-normal text-text-muted">by {MAKERS[picked]}</span>
            </p>
            <p className="mt-1 inline-flex items-center gap-1.5 text-[12.5px] text-text-muted">
              <BadgeCheck className="h-3.5 w-3.5 text-chart-positive" />
              Official API · <span className="font-mono text-text">{displayModelName(picked)}</span>
            </p>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

export function EngineStrip() {
  const reduce = useReducedMotion() ?? false;

  return (
    <div className="relative overflow-hidden border-b border-line bg-paper py-10 md:py-16">
      <Container>
        <p className="text-center text-[17px] font-medium tracking-[-0.01em] text-balance text-text sm:text-[20px]">
          Checked against the{" "}
          <span className="relative inline-block whitespace-nowrap">
            official APIs
            <svg aria-hidden viewBox="0 0 120 12" preserveAspectRatio="none" className="absolute -bottom-2 left-0 h-3 w-full overflow-visible">
              <motion.path
                d="M2 7 Q 10 1, 18 7 T 34 7 T 50 7 T 66 7 T 82 7 T 98 7 T 118 7"
                fill="none"
                stroke="var(--color-signal)"
                strokeWidth="3.5"
                strokeLinecap="round"
                initial={reduce ? false : { pathLength: 0 }}
                whileInView={{ pathLength: 1 }}
                viewport={VIEW}
                transition={{ duration: 0.8, ease: "easeOut", delay: 0.9 }}
              />
            </svg>
          </span>{" "}
          of every major AI assistant
        </p>
        <p className="mt-3 text-center text-[12.5px] text-text-faint">
          <span className="sm:hidden">Tap a sticker to see the model behind it.</span>
          <span className="hidden sm:inline">Hover or tap a sticker to see the model behind it.</span>
        </p>

        <MobileStickers />
        <ul className="mt-10 hidden flex-wrap items-center justify-center gap-x-6 gap-y-8 sm:flex">
          {MARKETED_ENGINES.map((id, i) => (
            <Sticker key={id} id={id} i={i} />
          ))}
        </ul>
      </Container>
    </div>
  );
}

"use client";

import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from "framer-motion";
import { Search, Sparkles } from "lucide-react";
import { SIGNAL_GREEN } from "@/components/brand/logo";
import { PauseOffscreen } from "./interactions";

/**
 * Dark stat band. Scrolling through it plays the shift: the search-engine bar gives up a
 * quarter of its volume to AI assistants and the counter runs to −25%. A perspective grid
 * floor drifts underneath. Stat: Gartner's February 2024 prediction (see SOURCE).
 */

const SOURCE = "Gartner prediction, February 2024";

export function SearchShift() {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  // Play the shift while the band crosses the middle of the screen.
  const p = useTransform(scrollYProgress, [0.25, 0.55], [reduce ? 1 : 0, 1], { clamp: true });
  const searchWidth = useTransform(p, [0, 1], ["100%", "75%"]);
  const aiWidth = useTransform(p, [0, 1], ["0%", "25%"]);
  const pct = useTransform(p, (v) => `−${Math.round(v * 25)}%`);

  return (
    <section ref={ref} className="relative overflow-hidden bg-ink py-20 text-white md:py-28">
      {/* Perspective grid floor */}
      <PauseOffscreen className="pointer-events-none absolute inset-x-0 bottom-0 h-[70%] [perspective:600px] [mask-image:linear-gradient(to_top,black,transparent)]">
        <div className="absolute inset-x-[-50%] -top-16 bottom-[-50%] origin-top [transform:rotateX(62deg)]">
          <div
            className="animate-grid-flow absolute inset-x-0 -top-16 bottom-0 opacity-40"
            style={{
              backgroundImage: "linear-gradient(to right, rgba(255,255,255,0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.14) 1px, transparent 1px)",
              backgroundSize: "64px 64px",
            }}
          />
        </div>
      </PauseOffscreen>

      <div className="relative mx-auto w-full max-w-5xl px-5 sm:px-6 lg:px-8">
        <p className="text-center text-[11px] font-semibold tracking-[0.16em] text-white/45 uppercase">The shift is already happening</p>

        <div className="mt-8 grid items-center gap-10 md:grid-cols-[auto_1fr] md:gap-14">
          <motion.p className="text-center text-[96px] leading-none font-bold tracking-[-0.05em] tabular-nums sm:text-[132px] md:text-left" style={{ color: SIGNAL_GREEN }}>
            {pct}
          </motion.p>
          <div className="text-center md:text-left">
            <p className="text-[24px] leading-[1.2] font-semibold tracking-[-0.02em] text-balance sm:text-[30px]">
              drop in traditional search engine volume by 2026, as people turn to AI chatbots and agents.
            </p>
            <p className="mt-3 text-[13px] text-white/50">{SOURCE}</p>
          </div>
        </div>

        <div className="mt-12 space-y-4 rounded-3xl border border-white/10 bg-[#161616] p-5 sm:p-7">
          <Bar icon={<Search className="h-4 w-4" />} label="Search engines" width={searchWidth} fill="rgba(255,255,255,0.75)" />
          <Bar icon={<Sparkles className="h-4 w-4" />} label="AI assistants" width={aiWidth} fill={SIGNAL_GREEN} />
          <p className="pt-2 text-[14px] text-white/60">
            Buyers who ask an assistant get one answer, not ten blue links.{" "}
            <span className="font-semibold text-white">If you are not in the answer, you are not in the running.</span>
          </p>
        </div>
      </div>
    </section>
  );
}

function Bar({ icon, label, width, fill }: { icon: React.ReactNode; label: string; width: MotionValue<string>; fill: string }) {
  return (
    <div className="flex items-center gap-4">
      <span className="flex w-36 shrink-0 items-center gap-2 text-[13px] font-medium text-white/80">
        {icon}
        {label}
      </span>
      <div className="h-3 flex-1 overflow-hidden rounded-full bg-white/10">
        <motion.div className="h-full rounded-full" style={{ width, backgroundColor: fill }} />
      </div>
    </div>
  );
}

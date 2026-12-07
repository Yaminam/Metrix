"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Sparkles } from "lucide-react";
import type { PlanRow } from "@/features/marketing/components/pricing";
import { EASE } from "../motion-primitives";

/**
 * "Which plan fits?" Two sliders (brands, prompts) pick the smallest plan whose real limits
 * cover them. Plans come from the same rows as the pricing table, so the answer can't drift.
 */

const TRIAL = { brands: 1, prompts: 5 };
const label = (p: string) => p.charAt(0).toUpperCase() + p.slice(1);

export function PlanFinder({ plans }: { plans: PlanRow[] }) {
  const maxBrands = Math.max(...plans.map((p) => p.max_projects));
  const maxPrompts = Math.max(...plans.map((p) => p.max_prompts));
  const [brands, setBrands] = useState(1);
  const [prompts, setPrompts] = useState(40);

  const fit = plans.find((p) => p.max_projects >= brands && p.max_prompts >= prompts);
  const trialFits = brands <= TRIAL.brands && prompts <= TRIAL.prompts;

  return (
    <section className="px-5 pt-14 sm:px-6 lg:px-8">
      <div className="tn-spotlight surface-panel mx-auto grid max-w-6xl items-center gap-8 p-6 sm:p-8 md:grid-cols-[1fr_340px]">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.16em] text-text-faint uppercase">Which plan fits?</p>
          <h3 className="mt-2 text-[22px] font-bold tracking-[-0.025em] text-text sm:text-[26px]">Slide to your setup</h3>
          <div className="mt-6 space-y-6">
            <Slider label="Brands and competitors you track" value={brands} min={1} max={maxBrands} onChange={setBrands} />
            <Slider label="Prompts across them" value={prompts} min={5} max={maxPrompts} step={5} onChange={setPrompts} />
          </div>
        </div>

        <div className="rounded-3xl bg-[#171A1F] p-6 text-white">
          <p className="text-[11px] font-semibold tracking-[0.16em] text-white/45 uppercase">You need</p>
          <AnimatePresence mode="wait">
            <motion.div key={trialFits ? "trial" : (fit?.plan ?? "custom")} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.3, ease: EASE }}>
              {trialFits ? (
                <>
                  <p className="mt-2 flex items-center gap-2 text-[30px] font-bold tracking-[-0.03em]">
                    Free trial <Sparkles className="h-5 w-5 text-[#F05A36]" />
                  </p>
                  <p className="mt-1 text-[13.5px] text-white/60">7 days, 1 brand, 5 prompts on ChatGPT. No card.</p>
                </>
              ) : fit ? (
                <>
                  <p className="mt-2 text-[30px] font-bold tracking-[-0.03em]">{label(fit.plan)}</p>
                  <p className="mt-1 text-[13.5px] text-white/60">
                    <span className="text-[22px] font-bold text-white">${fit.monthly_price_usd}</span>/month · 1 brand + Competitor Strength {fit.max_projects - 1}, {fit.max_prompts} prompts, {(fit.credits_per_month ?? 0).toLocaleString("en-US")} credits
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-2 text-[30px] font-bold tracking-[-0.03em]">Let&apos;s talk</p>
                  <p className="mt-1 text-[13.5px] text-white/60">Beyond our largest plan. We&apos;ll size it with you.</p>
                </>
              )}
            </motion.div>
          </AnimatePresence>
          <Link
            href={fit || trialFits ? "/signup" : "/contact"}
            className="group mt-6 inline-flex h-10 items-center gap-1.5 rounded-full bg-[#F05A36] px-5 text-[13.5px] font-semibold text-white"
          >
            {fit || trialFits ? "Start free" : "Contact us"}
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}

function Slider({ label, value, min, max, step = 1, onChange }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <label className="block">
      <span className="flex items-baseline justify-between">
        <span className="text-[13.5px] font-medium text-text">{label}</span>
        <span className="text-[20px] font-bold text-text tabular-nums">{value}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(+e.target.value)}
        className="tn-range mt-3 w-full"
        style={{ ["--fill" as string]: `${pct}%` }}
      />
    </label>
  );
}

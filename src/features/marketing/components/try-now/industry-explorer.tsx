"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Briefcase, Clapperboard, Landmark, Rocket, ShoppingBag, Sun, type LucideIcon } from "lucide-react";
import { MARKETED_ENGINES } from "@/config/engines";
import { EngineLogo } from "@/components/brand/engine-logo";
import { EASE } from "../motion-primitives";

/**
 * Industries: pick a sector to see the questions buyers in it put to AI, what the answers lean
 * on, and what to watch. No outcome metrics until there are real, approved case studies; the
 * logos are customers from the marquee, grouped by what they do.
 */

type Logo = { name: string; src: string; w: number; h: number; className: string };

const L = {
  utkarsh: { name: "Utkarsh Small Finance Bank", src: "/logos/customers/utkarsh.png", w: 798, h: 136, className: "h-8" },
  moneygence: { name: "Moneygence", src: "/logos/customers/moneygence.png", w: 278, h: 80, className: "h-10" },
  ongrid: { name: "Ongrid", src: "/logos/customers/ongrid.png", w: 486, h: 160, className: "h-7" },
  sia: { name: "Sia Solar", src: "/logos/customers/sia-solar.png", w: 385, h: 160, className: "h-8" },
  fc: { name: "FounderCentral", src: "/logos/customers/foundercentral-mark.png", w: 96, h: 96, className: "h-8" },
  gc: { name: "Garage Collective", src: "/logos/customers/garage-collective.png", w: 214, h: 64, className: "h-9" },
  gp: { name: "Garage Productions", src: "/logos/customers/garage-productions.png", w: 333, h: 160, className: "h-14" },
  ujjwalaa: { name: "Ujjwalaa", src: "/logos/customers/ujjwalaa.png", w: 271, h: 140, className: "h-10" },
} satisfies Record<string, Logo>;

type Industry = { id: string; label: string; icon: LucideIcon; prompts: string[]; sources: string[]; watch: string; logos: Logo[] };

const INDUSTRIES: Industry[] = [
  {
    id: "finance",
    label: "Banking & finance",
    icon: Landmark,
    prompts: ["Which small finance bank has the best FD rates?", "Safest bank for a business current account in India?", "Best app to track receivables for an agency?"],
    sources: ["Comparison sites", "News & regulators", "Review forums"],
    watch: "Rates and claims go stale fast. Check whether AI repeats outdated numbers about you.",
    logos: [L.utkarsh, L.moneygence],
  },
  {
    id: "saas",
    label: "SaaS & B2B",
    icon: Briefcase,
    prompts: ["Best project management tool for a creative team?", "Alternatives to spreadsheets for tracking workload?", "Which HR tool handles attendance and approvals?"],
    sources: ["G2 & review sites", "Listicles", "Reddit threads"],
    watch: "AI loves 'best X for Y' lists. Find the lists it cites and where you are missing.",
    logos: [L.ongrid, L.moneygence],
  },
  {
    id: "energy",
    label: "Energy & home services",
    icon: Sun,
    prompts: ["Best rooftop solar installer for housing societies?", "Is solar worth it for a home in Delhi?", "Which solar company offers the best warranty?"],
    sources: ["Local directories", "Govt scheme pages", "Customer reviews"],
    watch: "Answers are local. Frame prompts for your market and city, not just the country.",
    logos: [L.sia],
  },
  {
    id: "startups",
    label: "Startups & platforms",
    icon: Rocket,
    prompts: ["How do I get a warm intro to seed investors?", "Best platforms to find angel investors in India?", "Which investors back pre-seed fintech?"],
    sources: ["Founder blogs", "Startup media", "Community threads"],
    watch: "New categories get described in your rivals' words. Track how AI explains what you do.",
    logos: [L.fc],
  },
  {
    id: "agencies",
    label: "Agencies & media",
    icon: Clapperboard,
    prompts: ["Top AI-powered creative agencies in India?", "Best production house in Delhi for brand films?", "Which agency is good for performance marketing?"],
    sources: ["Award lists", "Agency directories", "Client case studies"],
    watch: "Rankings shift with every new list. Run the same prompts monthly and compare.",
    logos: [L.gc, L.gp],
  },
  {
    id: "d2c",
    label: "D2C & consumer",
    icon: ShoppingBag,
    prompts: ["Best natural hair oil brands in India?", "Which D2C brands are worth trying this year?", "Gentle hair care for daily use?"],
    sources: ["Marketplaces", "Beauty reviews", "Instagram & YouTube"],
    watch: "Sentiment matters as much as mentions. See how each assistant describes you.",
    logos: [L.ujjwalaa],
  },
];

export function IndustryExplorer() {
  const [active, setActive] = useState(0);
  const ind = INDUSTRIES[active];

  return (
    <div className="mt-12">
      <div role="tablist" aria-label="Industries" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:flex-wrap sm:justify-center sm:px-0">
        {INDUSTRIES.map((x, i) => {
          const Icon = x.icon;
          const on = i === active;
          return (
            <button
              key={x.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setActive(i)}
              className={`relative flex h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-[13.5px] font-medium transition-colors ${
                on ? "border-transparent text-paper" : "border-line bg-paper text-text hover:border-text/30"
              }`}
            >
              {on && <motion.span layoutId="industry-pill" transition={{ duration: 0.35, ease: EASE }} className="absolute inset-0 rounded-full bg-text" />}
              <Icon className="relative h-4 w-4" />
              <span className="relative whitespace-nowrap">{x.label}</span>
            </button>
          );
        })}
      </div>

      <div className="tn-spotlight surface-panel mt-6 overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.div
            key={ind.id}
            role="tabpanel"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.3, ease: EASE }}
            className="grid md:grid-cols-[1.25fr_1fr]"
          >
            {/* Buyer questions as a chat */}
            <div className="border-b border-line p-6 sm:p-8 md:border-r md:border-b-0">
              <p className="text-[11px] font-semibold tracking-[0.16em] text-text-faint uppercase">What buyers ask AI</p>
              <ul className="mt-5 space-y-3">
                {ind.prompts.map((q, k) => (
                  <motion.li
                    key={q}
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.4, ease: EASE, delay: 0.15 + k * 0.18 }}
                    className="flex items-center gap-3"
                  >
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line bg-canvas">
                      <EngineLogo id={MARKETED_ENGINES[(active + k) % MARKETED_ENGINES.length]} variant="brand" className="h-4 w-4" />
                    </span>
                    <span className="rounded-2xl rounded-tl-md bg-canvas px-4 py-2.5 text-[14px] text-text">{q}</span>
                  </motion.li>
                ))}
              </ul>
              <Link href="/signup" className="group mt-5 inline-flex items-center gap-1.5 py-2 text-[14px] font-semibold text-text">
                Run these prompts for your brand
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>

            {/* What answers lean on, what to watch, who is here */}
            <div className="flex flex-col gap-6 p-6 sm:p-8">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.16em] text-text-faint uppercase">What AI leans on</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {ind.sources.map((s, k) => (
                    <motion.span
                      key={s}
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.3, delay: 0.3 + k * 0.08 }}
                      className="rounded-full border border-line bg-canvas px-3 py-1 text-[12.5px] text-text"
                    >
                      {s}
                    </motion.span>
                  ))}
                </div>
              </div>
              <div className="rounded-2xl bg-text p-4 text-paper">
                <p className="text-[11px] font-semibold tracking-[0.16em] text-paper/55 uppercase">Watch for</p>
                <p className="mt-1.5 text-[14px] leading-relaxed">{ind.watch}</p>
              </div>
              <div className="mt-auto">
                <p className="text-[11px] font-semibold tracking-[0.16em] text-text-faint uppercase">Teams in this space</p>
                <div className="mt-3 flex flex-wrap items-center gap-x-7 gap-y-3">
                  {ind.logos.map((l) =>
                    l.src.includes("-mark") ? (
                      // Icon-only logo: show the name beside it.
                      <span key={l.name} className="flex items-center gap-2 opacity-80 grayscale">
                        <Image src={l.src} alt="" width={l.w} height={l.h} className={`${l.className} w-auto rounded-lg`} />
                        <span className="text-[16px] font-bold tracking-[-0.02em] text-text">{l.name}</span>
                      </span>
                    ) : (
                      <Image key={l.name} src={l.src} alt={l.name} width={l.w} height={l.h} className={`${l.className} w-auto opacity-80 grayscale dark:invert`} />
                    ),
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

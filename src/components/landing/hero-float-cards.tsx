"use client";

import { motion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { ENGINE_META } from "@/lib/engines";
import { EASE } from "./motion-primitives";
import { LogoMark } from "@/components/brand/logo";

function Badge() {
  return (
    <span className="absolute -top-2.5 -right-2.5 grid h-6 w-6 place-items-center rounded-full bg-[#111111] font-mono text-[9px] font-bold text-white ring-4 ring-paper"><LogoMark className="w-[58%]" /></span>
  );
}

function RingGauge({ pct, color }: { pct: number; color: string }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  return (
    <svg width="56" height="56" viewBox="0 0 56 56" className="shrink-0 -rotate-90">
      <circle cx="28" cy="28" r={r} fill="none" stroke="var(--color-line)" strokeWidth="5" />
      <motion.circle
        cx="28"
        cy="28"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={c}
        initial={{ strokeDashoffset: c }}
        whileInView={{ strokeDashoffset: c - (pct / 100) * c }}
        viewport={{ once: true }}
        transition={{ duration: 1, ease: EASE, delay: 0.6 }}
      />
    </svg>
  );
}

function Sparkline({ points, color }: { points: number[]; color: string }) {
  const w = 140;
  const h = 40;
  const max = Math.max(...points);
  const min = Math.min(...points);
  const step = w / (points.length - 1);
  const path = points
    .map((v, i) => `${i === 0 ? "M" : "L"} ${i * step} ${h - ((v - min) / (max - min || 1)) * h}`)
    .join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="mt-2 w-full">
      <motion.path
        d={path}
        fill="none"
        stroke={color}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        whileInView={{ pathLength: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 1.1, ease: EASE, delay: 0.5 }}
      />
    </svg>
  );
}

const cardBase =
  "pointer-events-auto absolute w-52 surface-panel/85 p-4 shadow-[0_20px_50px_-20px_rgba(20,22,28,0.35)] backdrop-blur-md";

export function HeroFloatCards() {
  return (
    <div className="pointer-events-none absolute inset-0 z-0 hidden lg:block">
      <motion.div
        className={`${cardBase} animate-float top-[14%] left-[3%] xl:left-[9%]`}
        style={{ animationDelay: "0.2s" }}
        initial={{ opacity: 0, x: -24, rotate: -6 }}
        animate={{ opacity: 1, x: 0, rotate: -4 }}
        transition={{ duration: 0.7, ease: EASE, delay: 0.55 }}
      >
        <Badge />
        <p className="font-mono text-[10px] font-medium uppercase tracking-widest text-text-faint">
          Visibility score
        </p>
        <div className="mt-2.5 flex items-center gap-3">
          <RingGauge pct={68} color={ENGINE_META.chatgpt.colorVar} />
          <div>
            <p className="text-2xl font-bold text-text">68%</p>
            <p className="text-[11px] text-text-faint">in ChatGPT</p>
          </div>
        </div>
      </motion.div>

      <motion.div
        className={`${cardBase} animate-float top-[42%] left-[1%] xl:left-[5%]`}
        style={{ animationDelay: "1.4s" }}
        initial={{ opacity: 0, x: -24, rotate: 4 }}
        animate={{ opacity: 1, x: 0, rotate: 3 }}
        transition={{ duration: 0.7, ease: EASE, delay: 0.7 }}
      >
        <Badge />
        <p className="font-mono text-[10px] font-medium uppercase tracking-widest text-text-faint">30-day trend</p>
        <p className="mt-1.5 flex items-center gap-1 text-lg font-bold text-chart-positive">
          <ArrowUpRight className="h-4 w-4" />
          +12% upward
        </p>
        <Sparkline points={[40, 46, 44, 52, 58, 55, 68]} color={ENGINE_META.gemini.colorVar} />
      </motion.div>

      <motion.div
        className={`${cardBase} animate-float top-[12%] right-[3%] xl:right-[9%]`}
        style={{ animationDelay: "0.8s" }}
        initial={{ opacity: 0, x: 24, rotate: 5 }}
        animate={{ opacity: 1, x: 0, rotate: 4 }}
        transition={{ duration: 0.7, ease: EASE, delay: 0.62 }}
      >
        <Badge />
        <p className="font-mono text-[10px] font-medium uppercase tracking-widest text-text-faint">Competitors</p>
        <div className="mt-2.5 space-y-1.5">
          {[
            { name: "You", pct: 42, you: true },
            { name: "Northlane", pct: 27, you: false },
            { name: "Fieldbase", pct: 19, you: false },
          ].map((row) => (
            <div key={row.name} className="flex items-center gap-2">
              <span className={`w-14 shrink-0 text-[11px] ${row.you ? "font-semibold text-text" : "text-text-faint"}`}>
                {row.name}
              </span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
                <motion.div
                  className={`h-full rounded-full ${row.you ? "bg-signal" : "bg-text-faint"}`}
                  initial={{ width: 0 }}
                  whileInView={{ width: `${row.pct}%` }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.8, ease: EASE, delay: 0.7 }}
                />
              </div>
              <span className="w-7 shrink-0 text-right font-mono text-[10px] text-text-faint">{row.pct}%</span>
            </div>
          ))}
        </div>
      </motion.div>

      <motion.div
        className={`${cardBase} animate-float top-[42%] right-[1%] xl:right-[5%]`}
        style={{ animationDelay: "2s" }}
        initial={{ opacity: 0, x: 24, rotate: -5 }}
        animate={{ opacity: 1, x: 0, rotate: -3 }}
        transition={{ duration: 0.7, ease: EASE, delay: 0.78 }}
      >
        <Badge />
        <p className="font-mono text-[10px] font-medium uppercase tracking-widest text-text-faint">Top citations</p>
        <ul className="mt-2.5 space-y-1.5">
          {[
            { domain: "reddit.com/r/saas", count: 14 },
            { domain: "yourbrand.com", count: 11 },
            { domain: "g2.com", count: 8 },
          ].map((row) => (
            <li key={row.domain} className="flex items-center justify-between gap-2 text-[11px]">
              <span className="truncate font-mono text-text-muted">{row.domain}</span>
              <span className="shrink-0 text-text-faint">{row.count}</span>
            </li>
          ))}
        </ul>
      </motion.div>
    </div>
  );
}

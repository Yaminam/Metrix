"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "framer-motion";
import { ArrowRight, Check, FileText, GitBranch, Lightbulb, Quote, TrendingUp, Users } from "lucide-react";
import { EngineLogo } from "./engine-logo";
import { Container, Section } from "./landing-ui";
import { EASE } from "./motion-primitives";
import { PAPER_GRAIN, PAPER_SHADOW_LIFTED } from "./paper";
import { DEMO_BRAND } from "./demo-data";

type Kind = "gap" | "engines" | "queries" | "domains" | "brands" | "exports";

const TOOLS: { kind: Kind; icon: React.ComponentType<{ className?: string }>; title: string; body: string }[] = [
  { kind: "gap", icon: Lightbulb, title: "Opportunities", body: "Prompts where a competitor wins and you're missing, ranked by gap." },
  { kind: "engines", icon: TrendingUp, title: "Recommendations", body: "Engine-specific fixes, weakest engine first." },
  { kind: "queries", icon: GitBranch, title: "Query fan-out", body: "The follow-up searches an assistant would likely run, generated for your prompt, not observed live." },
  { kind: "domains", icon: Quote, title: "Citation intelligence", body: "The domains AI trusts in your category." },
  { kind: "brands", icon: Users, title: "Competitor tracking", body: "Auto-discovered, then tracked in every answer." },
  { kind: "exports", icon: FileText, title: "Client-ready reports", body: "Branded PDF and CSV exports, ready to send." },
];

const CYCLE_MS = 4500;

function GrowBar({ pct, color, delay = 0 }: { pct: number; color: string; delay?: number }) {
  return (
    <span className="relative block h-2.5 flex-1 overflow-hidden rounded-full bg-canvas">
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

/** The large preview for the active tool: one clear example, nothing else. */
function Preview({ kind }: { kind: Kind }) {
  if (kind === "gap") {
    return (
      <div>
        <p className="text-[12px] text-text-faint">Prompt</p>
        <p className="mt-1 text-[16px] font-medium text-text">&ldquo;Best trail running shoes for beginners?&rdquo;</p>
        <div className="mt-6 space-y-3">
          {[
            { label: "Pacer Athletics", v: 74, c: "var(--color-amber)" },
            { label: `${DEMO_BRAND.name} (you)`, v: 32, c: "var(--color-text)" },
          ].map((r, i) => (
            <div key={r.label} className="flex items-center gap-3">
              <span className="w-24 shrink-0 truncate text-[13px] text-text sm:w-40">{r.label}</span>
              <GrowBar pct={r.v} color={r.c} delay={i * 0.1} />
              <span className="w-10 text-right text-[13px] font-semibold text-text tabular-nums">{r.v}%</span>
            </div>
          ))}
        </div>
        <span className="mt-6 inline-flex rounded-full bg-red-wash px-3 py-1 text-[12.5px] font-semibold text-red">Gap: 42 pts, top of your list</span>
      </div>
    );
  }

  if (kind === "engines") {
    return (
      <div>
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-[color-mix(in_srgb,var(--color-engine-claude)_14%,transparent)]">
            <EngineLogo id="claude" variant="brand" className="h-4 w-4" />
          </span>
          <span className="text-[15px] font-semibold text-text">Claude</span>
          <span className="ml-auto rounded-full bg-amber-wash px-2.5 py-0.5 text-[12px] font-semibold text-amber">48%, weakest</span>
        </div>
        <ul className="mt-5 space-y-2.5">
          {["Add a direct, quotable answer to your durability page.", "Earn a mention on consumerreports.org, Claude's most cited source here."].map((t, i) => (
            <motion.li
              key={t}
              initial={{ opacity: 0, x: 8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.4, ease: EASE, delay: 0.15 + i * 0.12 }}
              className="flex items-start gap-3 rounded-2xl border border-line bg-canvas/60 px-4 py-3 text-[13.5px] text-text"
            >
              <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-text font-mono text-[10px] font-bold text-paper">{i + 1}</span>
              {t}
            </motion.li>
          ))}
        </ul>
      </div>
    );
  }

  if (kind === "queries") {
    return (
      <div>
        <span className="inline-flex rounded-xl bg-text px-3.5 py-2 text-[13.5px] font-medium text-paper">Best running shoes for marathon training?</span>
        <ul className="mt-2 ml-5 border-l-2 border-dashed border-line pl-5">
          {["best marathon shoes 2026", "most durable running brands", "marathon shoes reviews runnersworld"].map((q, i) => (
            <motion.li
              key={q}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: EASE, delay: 0.15 + i * 0.12 }}
              className="relative mt-3 w-fit rounded-xl border border-line bg-paper px-3 py-2 font-mono text-[12.5px] text-text before:absolute before:top-1/2 before:-left-5 before:w-5 before:border-t-2 before:border-dashed before:border-line"
            >
              {q}
            </motion.li>
          ))}
        </ul>
        <p className="mt-4 text-[12px] text-text-faint">Generated for your prompt, not observed live.</p>
      </div>
    );
  }

  if (kind === "domains") {
    return (
      <ul className="divide-y divide-line">
        {[
          { d: "consumerreports.org", v: 10 },
          { d: "runnersworld.com", v: 9.4 },
          { d: DEMO_BRAND.domain, v: 8.3, you: true },
          { d: "reddit.com", v: 7.8 },
        ].map((r) => (
          <li key={r.d} className="flex items-center justify-between py-3">
            <span className={`font-mono text-[13.5px] ${r.you ? "font-semibold text-text" : "text-text-muted"}`}>
              {r.d}
              {r.you && <span className="ml-2 rounded-full bg-signal px-1.5 py-px font-sans text-[10px] font-bold text-ink uppercase">You</span>}
            </span>
            <span className="text-[13.5px] font-semibold text-text tabular-nums">{r.v}%</span>
          </li>
        ))}
      </ul>
    );
  }

  if (kind === "brands") {
    return (
      <div>
        <p className="text-[12px] text-text-faint">Named alongside you this month</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {["Pacer Athletics", "Vello", "Trailhead", "Kestrel", "Stride Co."].map((b, i) => (
            <motion.span
              key={b}
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: "spring", stiffness: 400, damping: 22, delay: i * 0.07 }}
              className="relative inline-flex items-center gap-2 rounded-full border border-line bg-paper px-3.5 py-2 text-[13.5px] font-medium text-text"
            >
              {b}
              {i === 4 && <span className="rounded-full bg-signal px-1.5 py-px text-[10px] font-bold text-ink uppercase">New</span>}
            </motion.span>
          ))}
        </div>
        <p className="mt-5 text-[13px] text-text-muted">Stride Co. was discovered in an answer, without you adding it.</p>
      </div>
    );
  }

  return (
    <div className="flex items-end gap-5">
      <div className="w-40 shrink-0 rotate-[-3deg] rounded-xl border border-line bg-paper p-3 shadow-[0_14px_28px_-16px_rgba(29,29,31,0.45)]">
        <div className="flex items-center justify-between">
          <span className="h-2 w-12 rounded bg-text" />
          <span className="h-2 w-6 rounded bg-signal" />
        </div>
        <span className="mt-3 block h-1.5 w-full rounded bg-canvas" />
        <span className="mt-1.5 block h-1.5 w-3/4 rounded bg-canvas" />
        <div className="mt-3 flex h-12 items-end gap-1">
          {[40, 55, 48, 62, 70].map((h, i) => (
            <span key={i} className="flex-1 rounded-sm bg-text/80" style={{ height: `${h}%` }} />
          ))}
        </div>
        <p className="mt-2 text-center text-[9px] text-text-faint">Your agency logo</p>
      </div>
      <div className="space-y-2">
        <span className="inline-flex rounded-xl bg-text px-3 py-1.5 text-[12.5px] font-semibold text-paper">PDF report</span>
        <span className="block w-fit rounded-xl border border-line px-3 py-1.5 font-mono text-[12px] text-text-muted">answers.csv</span>
      </div>
    </div>
  );
}

export function FeatureGrid() {
  const reduce = useReducedMotion() ?? false;
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const tool = TOOLS[active];
  const listRef = useRef<HTMLOListElement>(null);
  const visible = useInView(listRef, { margin: "80px" });

  useEffect(() => {
    if (reduce || paused || !visible) return;
    const id = setTimeout(() => setActive((i) => (i + 1) % TOOLS.length), CYCLE_MS);
    return () => clearTimeout(id);
  }, [active, paused, reduce, visible]);

  return (
    <Section tone="paper">
      <Container>
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16">
          {/* Left: the promise, and the active tool large */}
          <div className="lg:sticky lg:top-28 lg:self-start">
            <p className="text-[11px] font-semibold tracking-[0.16em] text-text-faint uppercase">From insight to action</p>
            <h2 className="mt-3 text-[30px] leading-[1.08] font-medium tracking-[-0.025em] text-balance text-text sm:text-[40px] lg:text-[44px] short:lg:text-[36px] short:sm:text-[34px] tiny:text-[25px]">
              Knowing you&apos;re invisible isn&apos;t the point. Fixing it is.
            </h2>
            <Link
              href="/signup"
              className="group mt-7 inline-flex h-11 items-center gap-1.5 rounded-[14px] bg-text px-5 text-[14.5px] font-semibold text-paper shadow-[0_3px_0_0_#000,0_10px_20px_-10px_rgba(29,29,31,0.6)] transition-[transform,box-shadow] duration-100 active:translate-y-[3px] active:shadow-none"
            >
              Start free
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>

            <div
              className={`mt-10 hidden min-h-[290px] rounded-[26px] border border-line bg-paper p-7 lg:block short:mt-7 short:min-h-[250px] short:p-6 ${PAPER_SHADOW_LIFTED}`}
              style={{ backgroundImage: PAPER_GRAIN }}
            >
              <AnimatePresence mode="wait">
                <motion.div
                  key={tool.kind}
                  initial={reduce ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8, transition: { duration: 0.15 } }}
                  transition={{ duration: 0.35, ease: EASE }}
                >
                  <Preview kind={tool.kind} />
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          {/* Right: the fix list */}
          <ol ref={listRef} className="divide-y divide-line border-y border-line" onMouseLeave={() => setPaused(false)}>
            {TOOLS.map((t, i) => {
              const on = i === active;
              return (
                <li key={t.kind}>
                  <button
                    type="button"
                    onMouseEnter={() => {
                      setActive(i);
                      setPaused(true);
                    }}
                    onClick={() => {
                      setActive(i);
                      setPaused(true);
                    }}
                    aria-expanded={on}
                    className="group flex w-full items-start gap-4 py-5 text-left max-sm:py-4 short:py-3.5"
                  >
                    <span className="w-6 pt-0.5 font-mono text-[13px] text-text-faint">{String(i + 1).padStart(2, "0")}</span>
                    <span className="min-w-0 flex-1">
                      <span className={`flex items-center gap-2.5 text-[18px] font-semibold tracking-tight transition-colors ${on ? "text-text" : "text-text-muted group-hover:text-text"}`}>
                        <t.icon className="h-[18px] w-[18px]" />
                        {t.title}
                      </span>
                      <motion.span
                        initial={false}
                        animate={{ height: on ? "auto" : 0, opacity: on ? 1 : 0 }}
                        transition={{ duration: 0.35, ease: EASE }}
                        className="block overflow-hidden"
                      >
                        <span className="block pt-2 text-[14.5px] leading-relaxed text-text-muted">{t.body}</span>
                        {/* Phones get the preview inline, under the open row */}
                        <span className="hidden" style={{ backgroundImage: PAPER_GRAIN }}>
                          {on && <Preview kind={t.kind} />}
                        </span>
                      </motion.span>
                    </span>
                    <span
                      className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full transition-colors duration-300 ${on ? "bg-signal text-ink" : "border border-line text-transparent"}`}
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={3} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </Container>
    </Section>
  );
}

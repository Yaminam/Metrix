"use client";

import { motion, useReducedMotion } from "framer-motion";
import { FileSearch, Link2, ShieldCheck } from "lucide-react";
import { EngineLogo } from "./engine-logo";
import { Container, Section } from "./landing-ui";
import { EASE } from "./motion-primitives";
import { PAPER_GRAIN } from "./paper";
import { DEMO_BRAND } from "./demo-data";

const POINTS = [
  { icon: ShieldCheck, title: "Official APIs", body: "No scraped chat windows" },
  { icon: FileSearch, title: "Full answers stored", body: "Any number can be audited" },
  { icon: Link2, title: "Sources kept", body: "See who earned the mention" },
];

const VIEW = { once: true, amount: 0.35 } as const;
const CARD = "rounded-[22px] border border-white/10 bg-paper p-5 text-text shadow-[0_30px_60px_-30px_rgba(0,0,0,0.9)]";

/** The green thread between two cards: horizontal on desktop, vertical on phones. */
function Thread({ label, delay, reduce }: { label: string; delay: number; reduce: boolean }) {
  return (
    <div aria-hidden className="relative flex shrink-0 items-center justify-center py-2 lg:w-24 lg:py-0">
      <motion.span
        className="block h-12 w-[3px] origin-top rounded-full bg-signal lg:h-[3px] lg:w-full lg:origin-left"
        initial={reduce ? false : { scaleX: 0, scaleY: 0 }}
        whileInView={{ scaleX: 1, scaleY: 1 }}
        viewport={VIEW}
        transition={{ duration: 0.6, ease: EASE, delay }}
      />
      <motion.span
        className="absolute rounded-full border border-white/15 bg-ink px-2 py-0.5 text-[10.5px] font-medium whitespace-nowrap text-white/70"
        initial={reduce ? false : { opacity: 0, y: 4 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={VIEW}
        transition={{ duration: 0.3, delay: delay + 0.45 }}
      >
        {label}
      </motion.span>
    </div>
  );
}

function Reveal({ delay, reduce, className = "", children }: { delay: number; reduce: boolean; className?: string; children: React.ReactNode }) {
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 18, rotate: 0 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={VIEW}
      transition={{ duration: 0.55, ease: EASE, delay }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function ProofBand() {
  const reduce = useReducedMotion() ?? false;

  return (
    <Section tone="ink" className="overflow-hidden">
      <Container className="relative">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-[11px] font-semibold tracking-[0.16em] text-white/45 uppercase">Proof, not estimates</p>
          <h2 className="mt-3 text-[30px] leading-[1.08] font-medium tracking-[-0.025em] text-balance text-white sm:text-[40px] lg:text-[46px] short:lg:text-[36px] short:sm:text-[34px] tiny:text-[25px]">
            Every number traces back to a real answer.
          </h2>
          <p className="mx-auto mt-4 hidden max-w-xl text-[16px] leading-relaxed text-pretty text-white/60 sm:block">
            Other tools hand you a score. MentionIndex hands you the response it came from: the question, the engine, where you appeared and who
            was named beside you.
          </p>
        </div>

        {/* Score -> answer -> sources, joined by a thread */}
        <div className="mx-auto mt-8 flex max-w-5xl flex-col items-stretch lg:mt-12 lg:flex-row lg:items-center short:lg:mt-8">
          <Reveal delay={0} reduce={reduce} className="lg:w-[220px] lg:shrink-0">
            <div className={`${CARD} lg:-rotate-2`} style={{ backgroundImage: PAPER_GRAIN }}>
              <p className="text-[11px] font-semibold tracking-[0.12em] text-text-faint uppercase">Visibility</p>
              <p className="mt-2 text-[52px] leading-none font-semibold tracking-[-0.04em] tabular-nums">62%</p>
              <p className="mt-2 text-[12.5px] text-text-muted">{DEMO_BRAND.name}, this week</p>
            </div>
          </Reveal>

          <Thread label="came from" delay={0.35} reduce={reduce} />

          <Reveal delay={0.55} reduce={reduce} className="min-w-0 lg:flex-1">
            <div className={CARD} style={{ backgroundImage: PAPER_GRAIN }}>
              <div className="flex items-center gap-2.5">
                <span className="grid h-7 w-7 place-items-center rounded-lg bg-[color-mix(in_srgb,var(--color-engine-perplexity)_12%,transparent)]">
                  <EngineLogo id="perplexity" variant="brand" className="h-3.5 w-3.5" />
                </span>
                <span className="text-[13px] font-semibold">Perplexity</span>
                <span className="text-[11.5px] text-text-faint">Sep 14, 2:30 PM</span>
                <span className="ml-auto rounded-full bg-[color-mix(in_srgb,var(--color-chart-positive)_14%,transparent)] px-2 py-0.5 text-[11px] font-semibold text-chart-positive">
                  Named #2
                </span>
              </div>
              <p className="mt-4 text-[13px] text-text-muted">&ldquo;Which running brands last the longest?&rdquo;</p>
              <p className="mt-2 text-[14.5px] leading-relaxed">
                Durability leaders are <span className="rounded bg-amber-wash px-1 font-medium text-amber">Pacer Athletics</span>, closely followed by{" "}
                <span className="rounded bg-[color-mix(in_srgb,var(--color-chart-positive)_25%,transparent)] px-1 font-semibold">{DEMO_BRAND.name}</span>…
              </p>
            </div>
          </Reveal>

          <div className="hidden sm:contents">
          <Thread label="citing" delay={0.9} reduce={reduce} />
          </div>

          <Reveal delay={1.1} reduce={reduce} className="hidden sm:block lg:w-[220px] lg:shrink-0">
            <div className={`${CARD} lg:rotate-2`} style={{ backgroundImage: PAPER_GRAIN }}>
              <p className="text-[11px] font-semibold tracking-[0.12em] text-text-faint uppercase">Sources</p>
              <ul className="mt-3 space-y-2">
                {["runnersworld.com", "consumerreports.org", DEMO_BRAND.domain].map((d) => {
                  const yours = d === DEMO_BRAND.domain;
                  return (
                    <li key={d} className={`truncate rounded-lg px-2 py-1 font-mono text-[11.5px] ${yours ? "bg-signal font-semibold text-ink" : "bg-canvas text-text-muted"}`}>
                      {d}
                    </li>
                  );
                })}
              </ul>
            </div>
          </Reveal>
        </div>

        <ul className="mx-auto mt-10 hidden max-w-3xl gap-4 lg:grid lg:grid-cols-3 short:mt-7">
          {POINTS.map((p) => (
            <li key={p.title} className="flex items-center gap-3 sm:justify-center">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/5 text-signal">
                <p.icon className="h-4 w-4" />
              </span>
              <span>
                <span className="block text-[14px] font-semibold text-white">{p.title}</span>
                <span className="block text-[12.5px] text-white/50">{p.body}</span>
              </span>
            </li>
          ))}
        </ul>
      </Container>
    </Section>
  );
}

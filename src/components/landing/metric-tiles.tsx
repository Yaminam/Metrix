"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Container, Section } from "./landing-ui";
import { PAPER_GRAIN } from "./paper";
import { DEMO_BRAND } from "./demo-data";

const VIEW = { once: true, amount: 0.25 } as const;

type Line = { n: string; name: string; value: string; note: string; extra?: React.ReactNode };

function SentimentSplit() {
  return (
    <span className="mt-1.5 flex h-1.5 w-full overflow-hidden rounded-full">
      <span className="h-full bg-chart-positive" style={{ width: "58%" }} />
      <span className="h-full bg-amber" style={{ width: "31%" }} />
      <span className="h-full bg-red" style={{ width: "11%" }} />
    </span>
  );
}

function RankDots() {
  return (
    <span className="mt-1.5 flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <span
          key={n}
          className={`grid h-4 w-4 place-items-center rounded-[4px] font-mono text-[9px] ${n <= 2 ? "bg-text text-paper" : "border border-dashed border-text/30 text-text-faint"}`}
        >
          {n}
        </span>
      ))}
    </span>
  );
}

const LINES: Line[] = [
  { n: "01", name: "Visibility score", value: "62%", note: "Share of AI answers that mention your brand at all. ▲ 12 pts" },
  { n: "02", name: "Average position", value: "#1.6", note: "Where you land when named: first pick or afterthought.", extra: <RankDots /> },
  { n: "03", name: "Sentiment", value: "58% +", note: "How the assistant talks about you: positive, neutral, negative.", extra: <SentimentSplit /> },
  { n: "04", name: "Share of voice", value: "23%", note: "Your slice of the category against every rival you track. #2 of 5." },
  { n: "05", name: "Citations", value: "8.3%", note: "Of the sources cited in sampled answers, how many are yours." },
  { n: "06", name: "Detection / top 3", value: "68 / 41%", note: "How often you're found, and how often you make the shortlist." },
];

// A deterministic "barcode": bar widths from a fixed pattern, so server and client render the same.
const BARS = [3, 1, 2, 1, 1, 3, 2, 1, 3, 1, 1, 2, 3, 1, 2, 2, 1, 3, 1, 1, 2, 1, 3, 2, 1, 1, 3, 1, 2, 1, 1, 2, 3, 1, 2, 1];

/** Torn paper edge along the bottom of the receipt. */
function TornEdge() {
  return (
    <svg aria-hidden viewBox="0 0 400 12" preserveAspectRatio="none" className="block h-3 w-full">
      <path
        d={`M0 0 ${Array.from({ length: 20 }, (_, i) => `L${i * 20 + 10} 12 L${(i + 1) * 20} 0`).join(" ")} Z`}
        fill="var(--color-paper)"
      />
    </svg>
  );
}

function Receipt() {
  const reduce = useReducedMotion() ?? false;
  return (
    <div className="relative mx-auto w-full max-w-[440px] min-w-0">
      {/* The printer slot the receipt feeds out of */}
      <div className="relative z-20 mx-auto h-5 w-[calc(100%+28px)] -translate-x-[14px] rounded-full bg-text shadow-[0_10px_20px_-10px_rgba(0,0,0,0.6),inset_0_-3px_0_rgba(255,255,255,0.08)]">
        <span className="absolute inset-x-6 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-black/60" />
      </div>

      {/* The always-visible frame watches the viewport; the receipt itself starts clipped out of
          view above it, so it could never trigger "in view" on its own. */}
      <motion.div
        className="relative -mt-2.5 overflow-hidden px-2 pb-6"
        initial={reduce ? false : "hidden"}
        whileInView="printed"
        viewport={VIEW}
      >
        <motion.div
          variants={{ hidden: { y: "-100%" }, printed: { y: "0%", transition: { duration: 2.2, ease: [0.45, 0.05, 0.25, 1] } } }}
          className="rotate-[0.6deg] drop-shadow-[0_20px_24px_rgba(29,29,31,0.18)]"
        >
          <div className="bg-paper px-6 pt-8 pb-5 font-mono text-text sm:px-7 short:pt-5" style={{ backgroundImage: PAPER_GRAIN }}>
            <div className="text-center">
              <p className="text-[15px] font-bold tracking-[0.2em] uppercase">MentionIndex</p>
              <p className="mt-1 text-[10.5px] tracking-[0.18em] text-text-muted uppercase">AI visibility report</p>
              <p className="mt-3 text-[11px] text-text-muted">
                {DEMO_BRAND.name} · 5 engines · 50 answers
              </p>
              <p className="text-[11px] text-text-faint">RUN 0914 · EXAMPLE</p>
            </div>

            <p aria-hidden className="mt-4 overflow-hidden text-[11px] whitespace-nowrap text-text-faint">
              {"- ".repeat(60)}
            </p>

            <ul className="mt-2 space-y-4 max-lg:space-y-2.5 short:space-y-2.5 tiny:space-y-1.5">
              {LINES.map((l, i) => (
                <motion.li
                  key={l.n}
                  variants={{ hidden: { opacity: 0 }, printed: { opacity: 1, transition: { duration: 0.25, delay: 0.5 + i * 0.22 } } }}
                >
                  <div className="flex items-baseline gap-2 text-[13px]">
                    <span className="text-text-faint">{l.n}</span>
                    <span className="font-semibold uppercase">{l.name}</span>
                    <span aria-hidden className="mb-1 min-w-4 flex-1 border-b-2 border-dotted border-text/25" />
                    <span className="text-[15px] font-bold tabular-nums">{l.value}</span>
                  </div>
                  <p className="mt-0.5 pl-7 font-sans text-[12px] leading-snug text-text-muted max-lg:hidden short:hidden">{l.note}</p>
                  {l.extra && <div className="pl-7">{l.extra}</div>}
                </motion.li>
              ))}
            </ul>

            <p aria-hidden className="mt-5 overflow-hidden text-[11px] whitespace-nowrap text-text-faint">
              {"= ".repeat(60)}
            </p>
            <p className="mt-2 text-center text-[11.5px] leading-snug">
              EVERY NUMBER TRACES BACK
              <br />
              TO A STORED ANSWER
            </p>

            <div aria-hidden className="mx-auto mt-5 flex h-12 w-fit items-stretch gap-[2px] max-sm:hidden short:mt-3 short:h-8">
              {BARS.map((w, i) => (
                <span key={i} className="bg-text" style={{ width: w * 1.5 }} />
              ))}
            </div>
            <p className="mt-2 text-center text-[10px] tracking-[0.3em] text-text-faint">THANK YOU FOR ASKING</p>
          </div>
          <TornEdge />
        </motion.div>
      </motion.div>
    </div>
  );
}

export function MetricTiles({ heading = "Six numbers that show how AI talks about you" }: { heading?: string }) {
  return (
    <Section tone="paper">
      <Container>
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-20">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.16em] text-text-faint uppercase">What we measure</p>
            <h2 className="mt-3 max-w-[16ch] text-[30px] leading-[1.08] font-medium tracking-[-0.025em] text-balance text-text sm:text-[40px] lg:text-[46px] short:lg:text-[36px] short:sm:text-[34px] tiny:text-[25px]">
              {heading}
            </h2>
            <p className="mt-5 hidden max-w-md text-[15.5px] leading-relaxed text-pretty text-text-muted lg:block">
              Every metric is computed from real answers, not estimates, and every one traces back to the response it came from.
            </p>
            <ul className="mt-8 hidden max-w-md gap-2.5 lg:grid short:mt-5">
              {[
                ["Real answers", "Asked through each assistant's official API, never scraped."],
                ["Kept forever", "Open any number and read the answers behind it."],
                ["Compared", "Every metric sits next to the competitors you track."],
              ].map(([t, d]) => (
                <li key={t} className="flex items-start gap-3 rounded-2xl border border-line bg-paper px-4 py-3" style={{ backgroundImage: PAPER_GRAIN }}>
                  <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-signal ring-4 ring-[color-mix(in_srgb,var(--color-signal)_25%,transparent)]" />
                  <span>
                    <span className="block text-[14px] font-semibold text-text">{t}</span>
                    <span className="block text-[13px] text-text-muted">{d}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <Receipt />
        </div>
      </Container>
    </Section>
  );
}

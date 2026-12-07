"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Search } from "lucide-react";
import { MARKETED_ENGINES } from "@/lib/engines";
import { EngineLogo } from "./engine-logo";
import { Container, Section } from "./landing-ui";
import { EASE } from "./motion-primitives";
import { PAPER_GRAIN, PAPER_SHADOW, PAPER_SHADOW_LIFTED } from "./paper";
import { DEMO_BRAND } from "./demo-data";

const QUERY = "best running shoes for marathon training";

const SERP = [
  { title: "10 Best Running Shoes (2026 Guide)", host: "runnersworld.com" },
  { title: "Marathon Shoe Buyer's Guide", host: "gearjunkie.com" },
  { title: `${DEMO_BRAND.name}, Official Store`, host: DEMO_BRAND.domain, you: true },
];

const VIEW = { once: true, amount: 0.25 } as const;


export function ValueShift({
  description = "A strong Google ranking doesn't tell you whether the assistant answering that same question names two competitors and skips you.",
}: {
  description?: string;
}) {
  const reduce = useReducedMotion() ?? false;

  return (
    <Section tone="paper">
      <Container>
        {/* Heading: the old habit gets struck through as the section comes into view */}
        <div className="grid items-end gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-16">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.16em] text-text-faint uppercase">The shift</p>
            <h2 className="mt-3 text-[30px] leading-[1.08] font-medium tracking-[-0.025em] text-balance text-text sm:text-[40px] lg:text-[46px] short:lg:text-[36px] short:sm:text-[34px] tiny:text-[25px]">
              Your customers stopped{" "}
              <span className="relative inline-block text-text-muted">
                scrolling results.
                <motion.span
                  aria-hidden
                  className="absolute top-[54%] left-[-2%] h-[0.09em] w-[104%] origin-left rounded-full bg-red/80"
                  initial={reduce ? false : { scaleX: 0 }}
                  whileInView={{ scaleX: 1 }}
                  viewport={VIEW}
                  transition={{ duration: 0.7, ease: EASE, delay: 0.25 }}
                />
              </span>
              <br className="hidden sm:block" /> They ask AI instead.
            </h2>
          </div>
          <p className="hidden max-w-md text-[15.5px] leading-relaxed text-pretty text-text-muted sm:block lg:pb-2">{description}</p>
        </div>

        {/* The desk: yesterday's results sheet, and the AI answer laid over it */}
        <div className="relative mt-8 grid gap-6 lg:mt-12 lg:grid-cols-2 lg:gap-0 short:lg:mt-8">
          {/* Classic search: a faded sheet, pushed back */}
          <motion.div
            initial={reduce ? false : { opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={VIEW}
            transition={{ duration: 0.7, ease: EASE }}
            className="relative z-10 hidden lg:block lg:mt-10 lg:mr-[-28px] lg:-rotate-[2.5deg]"
          >
            <div className={`rounded-[24px] border border-line bg-canvas p-5 sm:p-6 ${PAPER_SHADOW}`} style={{ backgroundImage: PAPER_GRAIN }}>
              <div className="flex items-center gap-2.5 rounded-full border border-line bg-paper px-4 py-2.5">
                <Search className="h-3.5 w-3.5 shrink-0 text-text-faint" />
                <span className="truncate text-[13.5px] text-text-muted">{QUERY}</span>
              </div>
              <p className="mt-4 text-[10.5px] font-semibold tracking-[0.14em] text-text-faint uppercase">Classic search</p>

              <ol className="mt-3 space-y-2">
                {SERP.map((r, i) => (
                  <li
                    key={r.title}
                    className={`relative rounded-2xl border bg-paper px-4 py-3 ${r.you ? "border-text/25" : "border-line opacity-70"}`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-[11px] text-text-faint">{String(i + 1).padStart(2, "0")}</span>
                      <span className="truncate text-[13.5px] font-medium text-text">{r.title}</span>
                    </div>
                    <p className="mt-0.5 pl-[26px] text-[11.5px] text-text-faint">{r.host}</p>
                    {r.you && (
                      <motion.span
                        initial={reduce ? false : { scale: 0, rotate: -30 }}
                        whileInView={{ scale: 1, rotate: 8 }}
                        viewport={VIEW}
                        transition={{ type: "spring", stiffness: 380, damping: 16, delay: 0.55 }}
                        className="absolute -top-4 -left-3 grid h-11 w-11 place-items-center rounded-full bg-chart-positive text-[13px] font-bold text-white shadow-[0_6px_14px_-6px_rgba(62,142,30,0.8)]"
                      >
                        #3
                      </motion.span>
                    )}
                  </li>
                ))}
              </ol>

              <p className="mt-5 text-[13.5px] text-text-muted">
                You rank <span className="font-semibold text-text">#3</span>. Your SEO tool calls that a win.
              </p>
            </div>
          </motion.div>

          {/* The AI answer: on top, tilted towards the reader */}
          <motion.div
            initial={reduce ? false : { opacity: 0, y: 32 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={VIEW}
            transition={{ duration: 0.75, ease: EASE, delay: 0.15 }}
            className="relative z-20 lg:ml-[-28px] lg:rotate-[1.5deg]"
          >
            <div className={`relative overflow-hidden rounded-[24px] border border-line bg-paper p-5 sm:p-6 ${PAPER_SHADOW_LIFTED}`} style={{ backgroundImage: PAPER_GRAIN }}>
              <div className="flex items-center gap-2.5">
                <span className="grid h-8 w-8 place-items-center rounded-xl bg-[color-mix(in_srgb,var(--color-engine-chatgpt)_12%,transparent)]">
                  <EngineLogo id="chatgpt" variant="brand" className="h-4 w-4" />
                </span>
                <span className="text-[14px] font-semibold text-text">ChatGPT</span>
                <span className="ml-auto text-[10.5px] font-semibold tracking-[0.14em] text-text-faint uppercase">The AI answer</span>
              </div>

              <p className="mt-5 ml-auto w-fit max-w-[85%] rounded-[18px] rounded-br-md bg-canvas px-4 py-2.5 text-[13.5px] text-text">
                What are the best running shoes for marathon training?
              </p>

              <motion.p
                initial={reduce ? false : { opacity: 0, y: 6 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={VIEW}
                transition={{ duration: 0.6, ease: EASE, delay: 0.6 }}
                className="mt-4 text-[15px] leading-relaxed text-text"
              >
                For marathon training, most runners land on{" "}
                <span className="rounded bg-amber-wash px-1 font-medium text-amber">Pacer Athletics</span> for daily miles and{" "}
                <span className="rounded bg-amber-wash px-1 font-medium text-amber">Vello</span> for race day. Both are widely recommended by coaches…
              </motion.p>

              {/* The verdict, stamped on */}
              <div className="relative mt-6 flex flex-col items-start gap-4 sm:min-h-[92px] sm:flex-row sm:items-center sm:gap-5">
                <motion.div
                  initial={reduce ? false : { opacity: 0, scale: 1.8, rotate: -2 }}
                  whileInView={{ opacity: 1, scale: 1, rotate: -8 }}
                  viewport={VIEW}
                  transition={{ duration: 0.28, ease: [0.5, 0, 0.75, 0], delay: 1.25 }}
                  className="shrink-0 rounded-[10px] border-[3px] border-red px-3 py-1.5 text-red"
                  style={{ boxShadow: "inset 0 0 0 2px var(--color-paper), inset 0 0 0 3.5px var(--color-red)" }}
                >
                  <p className="text-[15px] leading-none font-extrabold tracking-[0.08em] uppercase sm:text-[17px]">Not mentioned</p>
                </motion.div>
                <motion.p
                  initial={reduce ? false : { opacity: 0 }}
                  whileInView={{ opacity: 1 }}
                  viewport={VIEW}
                  transition={{ duration: 0.5, delay: 1.6 }}
                  className="text-[13px] leading-snug text-text-muted"
                >
                  <span className="font-semibold text-text">{DEMO_BRAND.name}</span> isn&apos;t in the answer. No click. No consideration. And nothing
                  in your analytics tells you.
                </motion.p>
              </div>
            </div>
          </motion.div>
        </div>

        {/* What MentionIndex does about it */}
        <div className="mt-8 hidden flex-col items-start gap-4 border-t border-line pt-5 sm:flex sm:flex-row short:hidden sm:items-center sm:justify-between lg:mt-12 short:lg:mt-8">
          <p className="max-w-lg text-[15px] text-text-muted">
            MentionIndex measures exactly this, across <span className="font-semibold text-text">five</span> assistants, every time you run a check.
          </p>
          <div className="flex items-center">
            {MARKETED_ENGINES.map((id, i) => (
              <span
                key={id}
                className={`-ml-1.5 grid h-9 w-8 place-items-center rounded-[9px] border border-line bg-paper first:ml-0 ${PAPER_SHADOW}`}
                style={{ backgroundImage: PAPER_GRAIN, rotate: `${(i - 2) * 5}deg`, zIndex: 5 - Math.abs(i - 2) }}
              >
                <EngineLogo id={id} variant="brand" className="h-4 w-4" />
              </span>
            ))}
          </div>
        </div>
      </Container>
    </Section>
  );
}

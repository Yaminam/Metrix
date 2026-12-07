"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Check } from "lucide-react";
import { Container, Section } from "./landing-ui";
import { EASE } from "./motion-primitives";
import { PAPER_GRAIN } from "./paper";

type Cell = boolean | "partial";

const ROWS: { label: string; us: Cell; scraped: Cell; manual: Cell }[] = [
  { label: "Answers from official provider APIs", us: true, scraped: false, manual: true },
  { label: "Full response stored for every check", us: true, scraped: "partial", manual: false },
  { label: "All five assistants in one score", us: true, scraped: "partial", manual: false },
  { label: "Position, sentiment and competitor mentions", us: true, scraped: "partial", manual: false },
  { label: "Citation leaderboard by domain", us: true, scraped: false, manual: false },
  { label: "Share of voice vs tracked competitors", us: true, scraped: "partial", manual: false },
  { label: "Choose the model tier per engine", us: true, scraped: false, manual: "partial" },
  { label: "Market-localised prompts (16 countries)", us: true, scraped: "partial", manual: "partial" },
  { label: "Actual API spend shown per month", us: true, scraped: false, manual: true },
  { label: "Repeatable, timestamped history", us: true, scraped: true, manual: false },
];

function tally(key: "us" | "scraped" | "manual") {
  return { full: ROWS.filter((r) => r[key] === true).length, partial: ROWS.filter((r) => r[key] === "partial").length };
}

const COLUMNS = [
  { key: "us" as const, name: "MentionIndex", how: "official APIs" },
  { key: "scraped" as const, name: "Scraping tools", how: "chat windows" },
  { key: "manual" as const, name: "Manual checks", how: "ask and screenshot" },
];

const VIEW = { once: true, amount: 0.3 } as const;

/** Quiet marks for the other approaches; only MentionIndex's column gets colour. */
function Mark({ value }: { value: Cell }) {
  if (value === true) return <Check className="mx-auto h-4 w-4 text-text" strokeWidth={2.5} aria-label="Yes" />;
  if (value === "partial") return <span className="text-[11.5px] font-medium text-amber">Partly</span>;
  return (
    <span className="text-[15px] text-text-faint" aria-label="No">
      —
    </span>
  );
}

export function WhyUs() {
  const reduce = useReducedMotion() ?? false;

  return (
    <Section tone="canvas">
      <Container>
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-[11px] font-semibold tracking-[0.16em] text-text-faint uppercase">Why MentionIndex</p>
          <h2 className="mt-3 text-[30px] leading-[1.08] font-medium tracking-[-0.025em] text-balance text-text sm:text-[40px] lg:text-[46px] short:lg:text-[36px] short:sm:text-[34px] tiny:text-[25px]">
            Measured properly, or not at all
          </h2>
          <p className="mx-auto mt-4 hidden max-w-xl text-[15.5px] leading-relaxed text-pretty text-text-muted sm:block short:hidden">
            Most &ldquo;AI visibility&rdquo; numbers come from scraping a chat window or eyeballing a few answers. Neither survives a client asking how you
            know.
          </p>
        </div>

        <div className="mx-auto mt-8 max-w-4xl short:mt-6">
          {/* Scoreboard */}
          <div className="grid grid-cols-[minmax(0,1fr)_64px_54px_54px] items-end gap-2 sm:grid-cols-[minmax(0,1fr)_repeat(3,minmax(0,150px))] sm:gap-4">
            <span />
            {COLUMNS.map((c, i) => {
              const t = tally(c.key);
              const us = c.key === "us";
              return (
                <motion.div
                  key={c.key}
                  initial={reduce ? false : { opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={VIEW}
                  transition={{ duration: 0.5, ease: EASE, delay: i * 0.1 }}
                  className={`rounded-t-[20px] px-2 pt-4 pb-3 text-center sm:px-3 short:pt-3 short:pb-2 ${us ? "bg-signal text-ink" : "text-text-muted"}`}
                  style={us ? { backgroundImage: PAPER_GRAIN } : undefined}
                >
                  <p className={`text-[11px] leading-tight font-semibold sm:text-[14.5px] ${us ? "" : "text-text"}`}>{c.name}</p>
                  <p className={`hidden text-[11px] sm:block ${us ? "text-ink/60" : "text-text-faint"}`}>{c.how}</p>
                  <p className="mt-2 text-[22px] leading-none font-bold tracking-tight tabular-nums sm:text-[40px]">
                    {t.full}
                    <span className={`text-[11px] font-semibold sm:text-[16px] ${us ? "text-ink/50" : "text-text-faint"}`}>/10</span>
                  </p>
                  <p className={`mt-1 hidden text-[10.5px] sm:block sm:text-[11.5px] ${us ? "text-ink/60" : "text-text-faint"}`}>{t.partial ? `+${t.partial} partly` : "every one"}</p>
                </motion.div>
              );
            })}
          </div>

          {/* Rows */}
          <ul className="overflow-hidden rounded-[20px] border border-line bg-paper" style={{ backgroundImage: PAPER_GRAIN }}>
            {ROWS.map((r, i) => (
              <motion.li
                key={r.label}
                initial={reduce ? false : { opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={VIEW}
                transition={{ duration: 0.3, delay: 0.2 + i * 0.04 }}
                className={`${i >= 6 ? "max-lg:hidden" : ""} grid grid-cols-[minmax(0,1fr)_64px_54px_54px] items-center gap-2 border-b border-line last:border-b-0 sm:grid-cols-[minmax(0,1fr)_repeat(3,minmax(0,150px))] sm:gap-4`}
              >
                <span className="py-3 pl-4 text-[13.5px] text-text sm:pl-6 sm:text-[14.5px] short:py-1.5 short:sm:text-[13.5px] tiny:text-[12.5px]">{r.label}</span>
                <span className="grid h-full place-items-center bg-[color-mix(in_srgb,var(--color-signal)_22%,transparent)]">
                  <motion.span
                    initial={reduce ? false : { scale: 0, rotate: -20 }}
                    whileInView={{ scale: 1, rotate: 0 }}
                    viewport={VIEW}
                    transition={{ type: "spring", stiffness: 420, damping: 18, delay: 0.3 + i * 0.05 }}
                    className="grid h-7 w-7 place-items-center rounded-full bg-text text-signal short:h-6 short:w-6"
                  >
                    <Check className="h-4 w-4" strokeWidth={3} aria-label="Yes" />
                  </motion.span>
                </span>
                <span className="text-center">
                  <Mark value={r.scraped} />
                </span>
                <span className="text-center">
                  <Mark value={r.manual} />
                </span>
              </motion.li>
            ))}
          </ul>

          <p className="mt-4 text-center text-[12px] text-text-faint">Comparison describes common approaches in this category, not any single named product.</p>
        </div>
      </Container>
    </Section>
  );
}

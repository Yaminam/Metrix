"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion, useSpring } from "framer-motion";
import { ArrowRight, Bot, ChevronDown, Code2, FileBarChart, Lock, Palette, Sparkles, Star } from "lucide-react";
import { ENGINE_META, MARKETED_ENGINES, TRIAL_ENGINE_IDS, type MarketedEngineId } from "@/config/engines";
import { PAID_PLAN_ORDER, PLAN_DEFS, TRIAL_DEF, formatUsd, type PaidPlanId } from "@/lib/billing/commercials";
import { tierForPlan } from "@/lib/engines/model-tiers";
import { DEMO_BRAND } from "@/content/demo-data";
import { EngineLogo } from "@/components/brand/engine-logo";
import { Container } from "../landing-ui";
import { EASE } from "../motion-primitives";

/**
 * Free report vs paid plans for /platform/get-a-free-brand-report, drawn as what the report covers: a grid of
 * buyer questions × AI assistants. The free trial fills one column; each paid plan unveils every assistant and
 * more questions. Limits, prices and gates come from the app's own commercials, engine lists and plan rules.
 */

type Choice = "free" | PaidPlanId;

const BLUE = "var(--color-signal-strong)";
const blueTint = (pct: number) => `color-mix(in srgb, var(--color-signal) ${pct}%, transparent)`;
const VISIBLE_ROWS = 8;

// Sample buyer questions for the fictional demo brand.
const QUESTIONS = [
  "Best running shoes for marathon training?",
  "Which running brands last the longest?",
  "Affordable shoes that don't feel cheap?",
  "Most comfortable shoes for wide feet?",
  "Best trail shoes for beginners?",
  "Lightweight shoes for race day?",
  "Running shoes with the best cushioning?",
  "Which brands make sustainable running shoes?",
];

/** Your rank in each sample answer, 0 when not named. Deterministic so server and client agree. */
function rank(q: number, e: number) {
  const h = (q * 7 + e * 13 + 3) % 11;
  return h < 4 ? 0 : (h % 3) + 1;
}

const PAID_EXTRAS: { label: string; icon: typeof Star; only?: (p: PaidPlanId) => boolean }[] = [
  { label: "Question ideas drafted by AI", icon: Sparkles },
  { label: "Priority questions", icon: Star },
  { label: "Reports, exports and share links", icon: FileBarChart },
  { label: "White-label reports and client portal", icon: Palette },
  { label: "API and MCP access", icon: Code2 },
  { label: "AI crawler analytics", icon: Bot },
  { label: "Stronger answer models", icon: Sparkles, only: (p) => tierForPlan(p) !== "cheap" },
];

/** Extras the chosen plan includes. Empty for the free report. */
function extrasOn(choice: Choice) {
  return choice === "free" ? [] : PAID_EXTRAS.filter((x) => !x.only || x.only(choice));
}

export function ReportVsTracking() {
  const [choice, setChoice] = useState<Choice>("free");
  const paid = choice !== "free";
  const def = paid ? PLAN_DEFS[choice] : null;

  const prompts = def ? def.prompts : TRIAL_DEF.prompts;
  const rows = Math.min(prompts, VISIBLE_ROWS);
  const moreRows = prompts - rows;
  const engineOn = (id: MarketedEngineId) => paid || TRIAL_ENGINE_IDS.includes(id);
  const lockedCount = MARKETED_ENGINES.filter((id) => !engineOn(id)).length;

  const stats = [
    { label: "competitor strength", value: def ? def.competitorStrength : TRIAL_DEF.competitorStrength },
    { label: "questions", value: prompts },
    { label: def ? "credits / mo" : "credits", value: def ? def.credits : TRIAL_DEF.credits },
  ];

  return (
    <section id="free-vs-paid" className="scroll-mt-20 bg-canvas py-12 md:py-16">
      <Container>
        <div className="mx-auto max-w-2xl text-center">
          <p className="font-mono text-[12px] tracking-[0.08em] text-text-muted uppercase">Free vs paid</p>
          <h2 className="mt-4 text-[32px] leading-[1.08] font-bold tracking-[-0.04em] text-balance text-text sm:text-[44px]">
            Same report. A wider lens.
          </h2>
          <p className="mt-4 text-[15.5px] leading-relaxed text-text-muted">
            The free report shows how ChatGPT answers your buyers. Paid plans ask every assistant, about many more questions.
          </p>
        </div>

        {/* One switch for free and each plan */}
        <div className="mt-10 flex justify-center">
          <div role="tablist" aria-label="Plan" className="inline-flex max-w-full overflow-x-auto rounded-full border border-line bg-paper p-1 shadow-[0_1px_2px_rgba(0,0,0,0.04)] [scrollbar-width:none]">
            {(["free", ...PAID_PLAN_ORDER] as Choice[]).map((c) => (
              <button
                key={c}
                role="tab"
                type="button"
                aria-selected={choice === c}
                onClick={() => setChoice(c)}
                className={`relative h-10 shrink-0 rounded-full px-4 text-[14px] font-semibold transition-colors sm:px-5 ${choice === c ? "text-paper" : "text-text-muted hover:text-text"}`}
              >
                {choice === c && <motion.span layoutId="compare-choice" className="absolute inset-0 rounded-full bg-text" transition={{ duration: 0.35, ease: EASE }} />}
                <span className="relative">{c === "free" ? "Free report" : PLAN_DEFS[c].name}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="mx-auto mt-8 grid max-w-6xl overflow-hidden rounded-[26px] border border-line bg-paper lg:grid-cols-[300px_1fr]">
          {/* Rail */}
          <div className="flex flex-col border-b border-line p-7 lg:border-r lg:border-b-0">
            <p className="font-mono text-[11px] text-text-faint uppercase">{def ? `${def.name} plan` : `${TRIAL_DEF.days}-day trial · no card`}</p>
            <p className="mt-3 flex items-baseline gap-1.5 text-text">
              <span className="text-[48px] leading-none font-bold tracking-[-0.045em] tabular-nums">{def ? formatUsd(def.usdMonthly) : "$0"}</span>
              {def && <span className="text-[14px] text-text-faint">/ month</span>}
            </p>
            <p className="mt-2 text-[13.5px] leading-relaxed text-text-muted">{def ? def.blurb : "Your brand on ChatGPT, answered word for word."}</p>

            <dl className="mt-7 grid grid-cols-4 gap-3 border-t border-dashed border-line pt-6 lg:block lg:space-y-3">
              {stats.map((s) => (
                <div key={s.label} className="flex flex-col-reverse gap-1 lg:flex-row lg:items-baseline lg:justify-between">
                  <dt className="text-[13px] text-text-muted">{s.label}</dt>
                  <dd className="text-[22px] leading-none font-bold tracking-[-0.03em] text-text tabular-nums">
                    <Ticker value={s.value} />
                  </dd>
                </div>
              ))}
              <div className="flex flex-col-reverse gap-1 lg:flex-row lg:items-baseline lg:justify-between">
                <dt className="text-[13px] text-text-muted">assistants</dt>
                <dd className="text-[22px] leading-none font-bold tracking-[-0.03em] text-text tabular-nums">
                  <Ticker value={MARKETED_ENGINES.length - lockedCount} />
                </dd>
              </div>
            </dl>

            <div className="mt-8 lg:mt-auto lg:pt-8">
              {def ? (
                <Link href="/pricing" className="group inline-flex h-11 w-full items-center justify-center gap-2 sm:w-auto lg:w-full rounded-full bg-text px-5 text-[14.5px] font-semibold text-paper">
                  See {def.name} pricing
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </Link>
              ) : (
                <a href="#get-report" className="group inline-flex h-11 w-full items-center justify-center gap-2 sm:w-auto lg:w-full rounded-full bg-text px-5 text-[14.5px] font-semibold text-paper">
                  Get my free report
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </a>
              )}
            </div>
          </div>

          {/* Coverage grid: questions x assistants */}
          <div className="relative bg-canvas/40 p-4 sm:overflow-x-auto sm:p-7">
            <div className="[--col:34px] sm:min-w-[560px] sm:[--col:56px]">
              <div className="grid grid-cols-[minmax(0,1fr)_repeat(5,var(--col))] items-end gap-x-2 pb-3">
                <p className="font-mono text-[11px] text-text-faint uppercase">Buyer question</p>
                {MARKETED_ENGINES.map((id) => (
                  <div key={id} className={`flex flex-col items-center gap-1 transition-opacity duration-500 ${engineOn(id) ? "" : "opacity-35 grayscale"}`}>
                    <EngineLogo id={id} variant="brand" className="h-4 w-4" />
                    <span className="hidden text-[10.5px] text-text-muted sm:inline">{ENGINE_META[id].label}</span>
                  </div>
                ))}
              </div>

              <div className="relative">
                <ul className="space-y-1.5">
                  {QUESTIONS.slice(0, VISIBLE_ROWS).map((q, qi) => {
                    const rowOn = qi < rows;
                    return (
                      <li
                        key={q}
                        className="grid grid-cols-[minmax(0,1fr)_repeat(5,var(--col))] items-center gap-x-2 rounded-xl border bg-paper px-3 py-2 transition-[opacity,transform,background-color,box-shadow] duration-500"
                        style={{ opacity: rowOn ? 1 : 0.25, borderColor: "var(--color-line)", transitionDelay: rowOn && paid ? `${qi * 40}ms` : "0ms" }}
                      >
                        <span className="truncate text-[12.5px] text-text sm:text-[13px]">{q}</span>
                        {MARKETED_ENGINES.map((id, ei) => {
                          const on = rowOn && engineOn(id);
                          const r = rank(qi, ei);
                          return (
                            <span key={id} className="flex justify-center">
                              <span
                                className="grid h-7 w-full max-w-9 place-items-center rounded-lg font-mono text-[11px] font-semibold transition-[opacity,transform,background-color,box-shadow] duration-500"
                                style={{
                                  transitionDelay: on && paid ? `${qi * 40 + ei * 60}ms` : "0ms",
                                  backgroundColor: on && r ? blueTint(14) : "transparent",
                                  color: on && r ? BLUE : "var(--color-text-faint)",
                                  boxShadow: on ? (r ? "none" : "inset 0 0 0 1px var(--color-line)") : "inset 0 0 0 1px color-mix(in srgb, var(--color-line) 60%, transparent)",
                                  opacity: on ? 1 : 0.5,
                                  transform: on ? "scale(1)" : "scale(0.85)",
                                }}
                              >
                                {on ? (r ? `#${r}` : "–") : ""}
                              </span>
                            </span>
                          );
                        })}
                      </li>
                    );
                  })}
                </ul>

                {/* Veil over locked assistants */}
                <div
                  aria-hidden={!lockedCount}
                  className={`pointer-events-none absolute inset-y-0 right-0 flex w-[calc(4*var(--col)+4*8px+12px)] items-center justify-center rounded-xl transition-opacity duration-500 ${lockedCount ? "opacity-100" : "opacity-0"}`}
                  style={{ background: "linear-gradient(to right, transparent, color-mix(in srgb, var(--color-canvas) 70%, transparent) 18%)" }}
                >
                  <span className="flex items-center gap-1.5 rounded-full border border-line bg-paper px-3 py-1.5 text-[12px] font-medium text-text shadow-[0_8px_20px_-14px_rgba(23,26,31,0.5)]">
                    <Lock className="h-3 w-3 text-text-faint" />
                    <span className="sm:hidden">+{lockedCount} on paid</span>
                    <span className="hidden sm:inline">{lockedCount} more assistants on paid plans</span>
                  </span>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[12px]">
                <span className="text-text-muted">
                  {moreRows > 0 ? (
                    <>
                      <span className="font-semibold text-text tabular-nums">+{moreRows.toLocaleString("en-US")}</span> more questions tracked
                    </>
                  ) : (
                    `${rows} questions, one assistant`
                  )}
                </span>
                <span className="hidden flex-wrap items-center gap-3 font-mono text-[10.5px] text-text-faint sm:flex">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-3 rounded-sm" style={{ backgroundColor: blueTint(20) }} /> named, with rank
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-3 rounded-sm" style={{ boxShadow: "inset 0 0 0 1px var(--color-line)" }} /> not named
                  </span>
                  <span>Sample · {DEMO_BRAND.name}</span>
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* What paid plans add, beyond coverage */}
        <div className="mx-auto mt-6 max-w-6xl">
          {/* Phones: one tappable row that opens a short list */}
          <details className="group overflow-hidden rounded-2xl border border-line bg-paper sm:hidden">
            <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3.5 [&::-webkit-details-marker]:hidden">
              <span className="text-[14.5px] font-medium text-text">{paid ? `Also on ${def!.name}` : "Paid plans also add"}</span>
              <span className="rounded-full px-2 py-0.5 font-mono text-[10.5px]" style={{ color: BLUE, backgroundColor: blueTint(12) }}>
                {extrasOn(choice).length || PAID_EXTRAS.length} features
              </span>
              <ChevronDown className="ml-auto h-4 w-4 text-text-faint transition-transform duration-300 group-open:rotate-180" />
            </summary>
            <ul className="divide-y divide-line border-t border-line">
              {PAID_EXTRAS.map(({ label, icon: Icon, only }) => {
                const on = paid && (!only || only(choice as PaidPlanId));
                return (
                  <li key={label} className="flex items-center gap-3 px-4 py-3 text-[13.5px]">
                    <Icon className="h-4 w-4 shrink-0" style={{ color: on || !paid ? BLUE : "var(--color-text-faint)" }} />
                    <span className={on || !paid ? "text-text" : "text-text-faint"}>{label}</span>
                    {only && <span className="ml-auto font-mono text-[10px] text-text-faint">Pro+</span>}
                  </li>
                );
              })}
            </ul>
          </details>

          {/* Tablet and up: chips */}
          <p className="hidden text-center font-mono text-[11px] text-text-faint uppercase sm:block">{paid ? `Also on ${def!.name}` : "Paid plans also add"}</p>
          <ul className="mt-3 hidden flex-wrap justify-center gap-2 sm:flex">
            {PAID_EXTRAS.map(({ label, icon: Icon, only }) => {
              const on = paid && (!only || only(choice as PaidPlanId));
              const note = only && !(paid && only(choice as PaidPlanId)) ? " · Pro and Advanced" : "";
              return (
                <li
                  key={label}
                  className="flex items-center gap-2 rounded-full border px-3 py-1.5 text-[12.5px] transition-colors duration-500"
                  style={{ borderColor: on ? blueTint(30) : "var(--color-line)", backgroundColor: on ? blueTint(8) : "var(--color-paper)", color: on ? "var(--color-text)" : "var(--color-text-muted)" }}
                >
                  <Icon className="h-3.5 w-3.5" style={{ color: on ? BLUE : "var(--color-text-faint)" }} />
                  {label}
                  {note && <span className="font-mono text-[10px] text-text-faint">{note}</span>}
                </li>
              );
            })}
          </ul>
          <p className="mt-5 hidden text-center text-[12.5px] text-text-faint sm:block">You start every check yourself, on any plan. Prices in USD.</p>
        </div>
      </Container>
    </section>
  );
}

/** Whole number that springs to each new value. */
function Ticker({ value }: { value: number }) {
  const reduce = useReducedMotion();
  const spring = useSpring(value, { duration: 700, bounce: 0 });
  const [shown, setShown] = useState(value);

  useEffect(() => {
    spring.set(value);
  }, [spring, value]);
  useEffect(() => spring.on("change", (v) => setShown(Math.round(v))), [spring]);

  return <>{(reduce ? value : shown).toLocaleString("en-US")}</>;
}

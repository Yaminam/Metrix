"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Plus } from "lucide-react";
import { ENGINE_META, MARKETED_ENGINES, TRIAL_ENGINE_IDS } from "@/config/engines";
import { PAID_PLAN_ORDER, PLAN_DEFS, TRIAL_DEF, formatUsd } from "@/lib/billing/commercials";
import { EngineLogo } from "@/components/brand/engine-logo";
import { Container } from "../landing-ui";
import { EASE } from "../motion-primitives";
import { FREE_REPORT_FAQ, type FaqVisual } from "./faq-data";

/**
 * FAQ for /platform/get-a-free-brand-report. Desktop: a numbered question index beside one answer panel.
 * Mobile: an accordion. Some answers carry a small visual built from the app's real plan data.
 */

const num = (i: number) => String(i + 1).padStart(2, "0");

export function ReportFaq() {
  const [open, setOpen] = useState(0);
  const item = FREE_REPORT_FAQ[open];

  return (
    <section id="faq" className="scroll-mt-20 bg-canvas py-12 md:py-16">
      <Container>
        <div className="mx-auto max-w-2xl text-center">
          <p className="font-mono text-[12px] tracking-[0.08em] text-text-muted uppercase">Questions</p>
          <h2 className="mt-4 text-[32px] leading-[1.08] font-bold tracking-[-0.04em] text-balance text-text sm:text-[44px]">Before you run your report</h2>
        </div>

        {/* Desktop: index + answer panel */}
        <div className="mx-auto mt-12 hidden max-w-5xl overflow-hidden rounded-[26px] border border-line bg-paper md:grid md:grid-cols-[0.95fr_1.05fr]">
          <ol role="tablist" aria-label="Questions" className="border-r border-line p-3">
            {FREE_REPORT_FAQ.map((f, i) => {
              const active = i === open;
              return (
                <li key={f.q}>
                  <button
                    role="tab"
                    type="button"
                    aria-selected={active}
                    onClick={() => setOpen(i)}
                    className={`relative flex w-full items-baseline gap-4 rounded-2xl px-4 py-4 text-left transition-colors ${active ? "text-text" : "text-text-muted hover:text-text"}`}
                  >
                    {active && <motion.span layoutId="faq-active" className="absolute inset-0 rounded-2xl bg-canvas ring-1 ring-line" transition={{ duration: 0.3, ease: EASE }} />}
                    <span className="relative font-mono text-[11.5px] text-text-faint">{num(i)}</span>
                    <span className="relative text-[15.5px] font-medium">{f.q}</span>
                    {active && <ArrowRight className="relative ml-auto h-4 w-4 shrink-0 self-center text-text-faint" />}
                  </button>
                </li>
              );
            })}
          </ol>

          <div className="relative p-9">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={open} role="tabpanel" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25, ease: EASE }}>
                <p className="font-mono text-[11.5px] text-text-faint">{num(open)} / {String(FREE_REPORT_FAQ.length).padStart(2, "0")}</p>
                <h3 className="mt-3 text-[24px] leading-[1.15] font-bold tracking-[-0.03em] text-balance text-text">{item.q}</h3>
                <p className="mt-4 text-[15.5px] leading-[1.7] text-text-muted">{item.a}</p>
                {item.visual && (
                  <div className="mt-7">
                    <Visual kind={item.visual} />
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* Mobile: accordion */}
        <ul className="mt-10 divide-y divide-line overflow-hidden rounded-[22px] border border-line bg-paper md:hidden">
          {FREE_REPORT_FAQ.map((f, i) => {
            const active = i === open;
            return (
              <li key={f.q}>
                <button type="button" aria-expanded={active} onClick={() => setOpen(active ? -1 : i)} className="flex w-full items-baseline gap-3 px-5 py-4 text-left">
                  <span className="font-mono text-[11px] text-text-faint">{num(i)}</span>
                  <span className="text-[15px] font-medium text-text">{f.q}</span>
                  <Plus className={`ml-auto h-4 w-4 shrink-0 self-center text-text-faint transition-transform duration-300 ${active ? "rotate-45" : ""}`} />
                </button>
                <AnimatePresence initial={false}>
                  {active && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: EASE }} className="overflow-hidden">
                      <div className="px-5 pb-5 pl-[3.1rem]">
                        <p className="text-[14.5px] leading-[1.65] text-text-muted">{f.a}</p>
                        {f.visual && (
                          <div className="mt-5">
                            <Visual kind={f.visual} />
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </li>
            );
          })}
        </ul>

        <p className="mt-6 text-center text-[14px] text-text-muted">
          Still unsure?{" "}
          <a href="#get-report" className="font-semibold text-text underline decoration-line underline-offset-4 hover:decoration-text">
            Run the free report
          </a>{" "}
          and see your own answers.
        </p>
      </Container>
    </section>
  );
}

function Visual({ kind }: { kind: FaqVisual }) {
  if (kind === "trial") {
    const facts = [
      { v: `${TRIAL_DEF.days} days`, l: "trial" },
      { v: String(TRIAL_DEF.prompts), l: "questions" },
      { v: String(TRIAL_DEF.credits), l: "credits" },
      { v: "$0", l: "no card" },
    ];
    return (
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {facts.map((f) => (
          <div key={f.l} className="rounded-xl border border-line bg-canvas/60 px-3 py-3">
            <dd className="text-[18px] font-bold tracking-[-0.02em] text-text">{f.v}</dd>
            <dt className="mt-0.5 font-mono text-[10.5px] text-text-faint uppercase">{f.l}</dt>
          </div>
        ))}
      </dl>
    );
  }
  if (kind === "engines") {
    return (
      <ul className="flex flex-wrap gap-2">
        {MARKETED_ENGINES.map((id) => {
          const free = TRIAL_ENGINE_IDS.includes(id);
          return (
            <li key={id} className="flex items-center gap-2 rounded-full border border-line bg-canvas/60 py-1.5 pr-3 pl-2 text-[12.5px] text-text">
              <EngineLogo id={id} variant="brand" className="h-4 w-4" />
              {ENGINE_META[id].label}
              <span className="font-mono text-[10px] text-text-faint uppercase">{free ? "free" : "paid"}</span>
            </li>
          );
        })}
      </ul>
    );
  }
  return (
    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-3">
      {PAID_PLAN_ORDER.map((p) => {
        const d = PLAN_DEFS[p];
        return (
          <li key={p} className="rounded-xl border border-line bg-canvas/60 px-3 py-3">
            <p className="font-mono text-[10.5px] text-text-faint uppercase">{d.name}</p>
            <p className="mt-1 text-[18px] font-bold tracking-[-0.02em] text-text">
              {formatUsd(d.usdMonthly)}
              <span className="text-[12px] font-medium text-text-faint">/mo</span>
            </p>
            <p className="mt-1 text-[12px] text-text-muted">
              Strength {d.competitorStrength} · {d.prompts} questions
            </p>
          </li>
        );
      })}
    </ul>
  );
}

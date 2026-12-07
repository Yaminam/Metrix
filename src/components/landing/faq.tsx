"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { motion, useInView, useReducedMotion } from "framer-motion";
import { ArrowRight, Plus } from "lucide-react";
import { Container, Section } from "./landing-ui";
import { EASE } from "./motion-primitives";
import { PAPER_GRAIN, PAPER_SHADOW } from "./paper";
import { LANDING_FAQ } from "@/lib/landing-faq";

// Phones show this many questions, then a "show all" link. Every answer is always in the HTML.
const MOBILE_PREVIEW = 6;

/** A round sticker with text running around it, turning slowly while it is on screen. */
function SpinBadge() {
  const reduce = useReducedMotion() ?? false;
  const ref = useRef<HTMLDivElement>(null);
  const visible = useInView(ref);
  const text = "ASK US ANYTHING · ASK US ANYTHING · ";

  return (
    <div ref={ref} aria-hidden className="relative hidden h-[124px] w-[124px] shrink-0 sm:block">
      <motion.svg
        viewBox="0 0 120 120"
        className="absolute inset-0 h-full w-full"
        animate={reduce || !visible ? undefined : { rotate: 360 }}
        transition={{ duration: 18, ease: "linear", repeat: Infinity }}
      >
        <defs>
          <path id="faq-ring" d="M60,60 m-46,0 a46,46 0 1,1 92,0 a46,46 0 1,1 -92,0" />
        </defs>
        <circle cx="60" cy="60" r="58" fill="var(--color-signal)" />
        <text className="fill-ink text-[10.5px] font-bold tracking-[0.16em]">
          <textPath href="#faq-ring">{text}</textPath>
        </text>
      </motion.svg>
      <span className="absolute inset-[30px] grid place-items-center rounded-full bg-ink text-[30px] font-bold text-signal">?</span>
    </div>
  );
}

export function Faq({ items = LANDING_FAQ, heading = "Questions, answered plainly" }: { items?: { q: string; a: string }[]; heading?: string }) {
  const reduce = useReducedMotion() ?? false;
  const [open, setOpen] = useState<number | null>(0);
  const [showAll, setShowAll] = useState(false);

  return (
    <Section id="faq">
      <Container>
        <div className="flex items-end justify-between gap-8">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.16em] text-text-faint uppercase">FAQ</p>
            <h2 className="mt-3 text-[30px] leading-[1.08] font-medium tracking-[-0.025em] text-balance text-text sm:text-[40px] lg:text-[46px] short:lg:text-[36px] short:sm:text-[34px] tiny:text-[25px]">
              {heading}
            </h2>
            <p className="mt-3 hidden max-w-md text-[15.5px] leading-relaxed text-text-muted sm:block short:hidden">
              No hedging: exactly how the data is collected, and what you get.
            </p>
          </div>
          <SpinBadge />
        </div>

        {/* Two columns of question cards; each column flows on its own so an open card only pushes its neighbours below it */}
        <ul className="mt-9 columns-1 gap-3 lg:columns-2 short:mt-6">
          {items.map((item, i) => {
            const isOpen = open === i;
            const hiddenOnPhone = !showAll && i >= MOBILE_PREVIEW;
            return (
              <motion.li
                key={item.q}
                initial={reduce ? false : { opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.45, ease: EASE, delay: reduce ? 0 : (i % 7) * 0.05 }}
                className={`mb-3 break-inside-avoid ${hiddenOnPhone ? "max-lg:hidden" : ""}`}
              >
                <div
                  className={`relative overflow-hidden rounded-[18px] border bg-paper transition-[border-color,box-shadow,transform] duration-300 ${
                    isOpen ? `-translate-y-0.5 border-text/20 ${PAPER_SHADOW}` : "border-line hover:border-text/20"
                  }`}
                  style={{ backgroundImage: PAPER_GRAIN }}
                >
                  {/* Green accent bar on the open card */}
                  <motion.span
                    aria-hidden
                    className="absolute inset-y-0 left-0 w-1 origin-top bg-signal"
                    initial={false}
                    animate={{ scaleY: isOpen ? 1 : 0 }}
                    transition={{ duration: 0.35, ease: EASE }}
                  />
                  <button
                    type="button"
                    onClick={() => setOpen(isOpen ? null : i)}
                    aria-expanded={isOpen}
                    className="group flex w-full items-center gap-4 px-5 py-4 text-left short:py-3"
                  >
                    <span className="min-w-0 flex-1 text-[15px] font-medium text-text">{item.q}</span>
                    <motion.span
                      initial={false}
                      animate={{ rotate: isOpen ? 45 : 0 }}
                      transition={{ type: "spring", stiffness: 400, damping: 22 }}
                      className={`grid h-7 w-7 shrink-0 place-items-center rounded-full transition-colors ${isOpen ? "bg-text text-signal" : "bg-canvas text-text group-hover:bg-text group-hover:text-paper"}`}
                    >
                      <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
                    </motion.span>
                  </button>
                  {/* Answers stay mounted when closed so every one is in the served HTML */}
                  <motion.div
                    initial={false}
                    animate={{ height: isOpen ? "auto" : 0, opacity: isOpen ? 1 : 0 }}
                    transition={{ duration: 0.35, ease: EASE }}
                    className="overflow-hidden"
                    aria-hidden={!isOpen}
                  >
                    <p className="px-5 pb-5 text-[14px] leading-relaxed text-text-muted">{item.a}</p>
                  </motion.div>
                </div>
              </motion.li>
            );
          })}
        </ul>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          {!showAll && items.length > MOBILE_PREVIEW ? (
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="text-[13.5px] font-semibold text-text underline decoration-line underline-offset-4 hover:decoration-text lg:hidden"
            >
              Show all {items.length} questions
            </button>
          ) : (
            <span className="lg:hidden" />
          )}
          <p className="text-[13.5px] text-text-muted">
            Still deciding?{" "}
            <Link href="/signup" className="group inline-flex items-center gap-1 font-semibold text-text">
              Add one domain free
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </p>
        </div>
      </Container>
    </Section>
  );
}

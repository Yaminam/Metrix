"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Check } from "lucide-react";
import { EASE } from "./motion-primitives";
import { Container } from "./landing-ui";
import { HeroDial } from "./hero-dial";
import { trackEvent } from "@/lib/analytics";
import { SITE_NAME } from "@/lib/site";

const PROOF = ["Official APIs, no scraping", "Every answer stored", "No card required"];

export function Hero({
  isAuthenticated = false,
  subcopy = "Track your brand against competitors, measure change over time, and inspect the answers behind every result.",
  ctaLabel = "Check my brand",
}: {
  isAuthenticated?: boolean;
  subcopy?: string;
  ctaLabel?: string;
}) {
  const reduce = useReducedMotion() ?? false;
  const rise = (delay: number) => ({
    initial: reduce ? false : { opacity: 0, y: 18 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.7, ease: EASE, delay },
  });

  return (
    <section className="relative isolate overflow-hidden bg-canvas pt-28 pb-20 text-text lg:pt-32 short:lg:pt-24 short:lg:pb-14 tiny:pt-20 tiny:pb-12">
      {/* Calm app background: faint dot grid and a soft signal-green glow */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 opacity-70 [mask-image:radial-gradient(ellipse_70%_60%_at_50%_35%,black,transparent)]"
        style={{ backgroundImage: "radial-gradient(circle, var(--color-line) 1.2px, transparent 1.2px)", backgroundSize: "22px 22px" }}
      />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-32 -z-10 mx-auto h-[560px] max-w-4xl rounded-full bg-[radial-gradient(closest-side,rgba(198,255,61,0.32),transparent)] blur-2xl" />

      <Container className="relative w-full">
        <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-16">
        {/* Desktop: the column stretches to the dial's height so the welcome line can sit level with the step tracker */}
        <div className="flex flex-col items-center text-center lg:relative lg:items-start lg:self-stretch lg:justify-center lg:pt-12 lg:pb-6 lg:text-left">

          <motion.p {...rise(0)} className="mb-6 flex flex-col items-center short:mb-4 lg:absolute lg:top-5 lg:left-0 lg:mb-0 lg:items-start">
            <span className="text-[15px] font-semibold tracking-[0.22em] text-text-faint uppercase lg:text-[16px]">Welcome to</span>
            <span className="mt-2 text-[42px] leading-[0.98] font-semibold tracking-[-0.045em] text-text sm:text-[58px] lg:text-[clamp(56px,5vw,74px)] short:lg:text-[clamp(48px,4.2vw,60px)] tiny:text-[34px]">
              {SITE_NAME}
            </span>
          </motion.p>

          <motion.h1
            {...rise(0.08)}
            className="text-[42px] leading-[0.98] font-semibold lg:-mt-2 tracking-[-0.045em] text-balance sm:text-[58px] lg:text-[clamp(56px,5vw,74px)] short:lg:text-[clamp(48px,4.2vw,60px)] tiny:text-[34px] short:mt-4"
          >
            See where your brand stands in AI answers.
          </motion.h1>

          <motion.p {...rise(0.16)} className="mt-5 max-w-lg text-[16.5px] leading-relaxed text-pretty text-text-muted sm:text-[18px] short:mt-3">
            {subcopy}
          </motion.p>

          <motion.div {...rise(0.24)} className="mt-8 flex w-full flex-col items-center short:mt-5 lg:items-start">
            {isAuthenticated ? (
              <Link
                href="/dashboard"
                className="group inline-flex h-12 items-center gap-2 rounded-full bg-text px-6 text-[15px] font-semibold text-paper transition-transform active:scale-[0.98]"
              >
                Open your dashboard
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
            ) : (
              <>
                <form
                  action="/signup"
                  method="GET"
                  onSubmit={() => trackEvent("cta_click", { label: "hero_check_my_brand" })}
                  className="flex w-full max-w-md items-center gap-2 rounded-full border border-line bg-paper p-1.5 pl-5 shadow-[0_18px_40px_-24px_rgba(29,29,31,0.45)] transition-[border-color] focus-within:border-text-faint"
                >
                  <input
                    type="text"
                    name="domain"
                    placeholder="yourbrand.com"
                    aria-label="Your brand's domain"
                    autoComplete="url"
                    className="min-w-0 flex-1 bg-transparent py-2 text-[15.5px] text-text placeholder:text-text-faint focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="group/btn inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-text px-5 text-[14.5px] font-semibold text-paper transition-transform active:scale-[0.97]"
                  >
                    {ctaLabel}
                    <ArrowRight className="h-4 w-4 transition-transform group-hover/btn:translate-x-0.5" />
                  </button>
                </form>
                <ul className="mt-4 hidden flex-wrap items-center justify-center gap-x-4 gap-y-2 sm:flex lg:justify-start">
                  {PROOF.map((item) => (
                    <li key={item} className="inline-flex items-center gap-1.5 text-[12.5px] text-text-muted">
                      <Check className="h-3.5 w-3.5 text-chart-positive" strokeWidth={3} />
                      {item}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </motion.div>
        </div>

        {/* The visibility score, measured live across the five assistants */}
        <motion.div {...rise(0.3)} className="px-8 sm:px-12 lg:px-6">
          <HeroDial />
        </motion.div>
        </div>
      </Container>
    </section>
  );
}

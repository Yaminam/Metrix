"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Check, Lock } from "lucide-react";
import { ENGINE_META, MARKETED_ENGINES, TRIAL_ENGINE_IDS } from "@/config/engines";
import { BRAND_ORANGE } from "@/components/brand/logo";
import { EngineLogo } from "@/components/brand/engine-logo";
import { EASE } from "../motion-primitives";
import { TryNowHeroBackdrop } from "./hero-backdrop";
import { PauseOffscreen } from "./interactions";

/**
 * Closing CTA: a dark card (the `dark` class re-scopes the theme tokens) over the same 3D
 * colonnade as the hero. Typing a domain previews the first check: the trial engine lights
 * up and gets ready, the paid-plan engines show as locked, so the preview never promises more
 * than the trial gives. Submits to /signup?domain=, the same hand-off as the home hero.
 */

const clean = (v: string) =>
  v
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/.*$/, "")
    .toLowerCase();

export function TryNowFinalCtaPanel({ isAuthenticated }: { isAuthenticated: boolean }) {
  const [value, setValue] = useState("");
  const domain = clean(value);
  const looksValid = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain);
  // Settle a moment after typing stops before "checking" the preview.
  const [settled, setSettled] = useState("");
  useEffect(() => {
    const id = setTimeout(() => setSettled(looksValid ? domain : ""), 550);
    return () => clearTimeout(id);
  }, [domain, looksValid]);
  const ready = looksValid && settled === domain;

  return (
    <section id="get-started" className="scroll-mt-24 px-5 pt-6 pb-20 sm:px-6 lg:px-8">
      <div className="dark relative mx-auto max-w-6xl overflow-hidden rounded-[32px] bg-canvas text-text ring-1 ring-white/10">
        <PauseOffscreen className="absolute inset-0">
          <TryNowHeroBackdrop />
        </PauseOffscreen>
        <div className="relative mx-auto flex max-w-2xl flex-col items-center px-6 py-16 text-center sm:py-24">
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-paper px-3.5 py-1 text-[12px] font-medium text-text-muted">
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: BRAND_ORANGE }} />
            7-day free trial · no card
          </span>
          <h2 className="mt-6 text-[36px] leading-[1.02] font-bold tracking-[-0.04em] text-balance sm:text-[56px]">
            Ask AI about your brand.{" "}
            <span style={{ color: BRAND_ORANGE }}>Before</span>{" "}
            your buyers do.
          </h2>

          {isAuthenticated ? (
            <Link href="/dashboard" className="group mt-10 inline-flex h-12 items-center gap-2 rounded-full bg-text px-7 text-[15px] font-semibold text-canvas">
              Open your dashboard <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          ) : (
            <form action="/signup" method="get" className="mt-10 w-full">
              <div className="flex w-full flex-col gap-2 rounded-[26px] border border-line bg-paper p-2 sm:flex-row sm:items-center sm:rounded-full sm:p-1.5 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.8)] focus-within:border-text/30">
                <input
                  type="text"
                  name="domain"
                  required
                  maxLength={253}
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  placeholder="yourbrand.com"
                  aria-label="Your brand's domain"
                  autoComplete="url"
                  className="h-12 min-w-0 flex-none bg-transparent px-4 text-center text-[16px] sm:h-11 sm:flex-1 sm:text-left text-text outline-none placeholder:text-text-faint"
                />
                <button
                  type="submit"
                  className="group inline-flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-full px-5 sm:h-11 text-[14.5px] font-semibold text-white transition-transform active:scale-[0.97]"
                  style={{ backgroundColor: BRAND_ORANGE }}
                >
                  Check my brand
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </button>
              </div>

              {/* Live preview of the first check */}
              <ul className="mt-5 flex flex-wrap justify-center gap-2">
                {MARKETED_ENGINES.map((id, k) => {
                  const inTrial = TRIAL_ENGINE_IDS.includes(id);
                  const lit = inTrial && ready;
                  return (
                    <motion.li
                      key={id}
                      animate={{ opacity: inTrial || !ready ? 1 : 0.45, y: lit ? -2 : 0 }}
                      transition={{ duration: 0.35, ease: EASE, delay: ready ? k * 0.06 : 0 }}
                      className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] transition-colors ${
                        lit ? "border-transparent bg-text font-semibold text-canvas" : "border-line bg-paper/60 text-text-muted"
                      }`}
                    >
                      <EngineLogo id={id} variant={lit ? "mono" : "brand"} className="h-3.5 w-3.5" />
                      {ENGINE_META[id].label}
                      {ready && (inTrial ? <Check className="h-3 w-3" strokeWidth={3} /> : <Lock className="h-3 w-3" />)}
                    </motion.li>
                  );
                })}
              </ul>
              <div className="mt-3 min-h-10 text-[13px] text-text-muted sm:min-h-5">
                <AnimatePresence mode="wait">
                  <motion.p key={ready ? `r-${domain}` : "idle"} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.2 }}>
                    {ready ? (
                      <>
                        Ready to ask ChatGPT about <span className="font-semibold text-text">{domain}</span>. Paid plans add the other four.
                      </>
                    ) : (
                      "Type your domain to preview your first check."
                    )}
                  </motion.p>
                </AnimatePresence>
              </div>
            </form>
          )}

          <Link href="/contact" className="mt-6 py-3 text-[13.5px] font-medium text-text-muted underline-offset-4 hover:text-text hover:underline">
            Prefer a walkthrough? Book a demo
          </Link>
        </div>
      </div>
    </section>
  );
}

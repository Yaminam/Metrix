"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { MARKETED_ENGINES, ENGINE_META } from "@/lib/engines";
import { Container } from "./landing-ui";
import { EngineLogo } from "./engine-logo";
import { ENGINE_BRAND } from "./engine-brand";
import { trackEvent } from "@/lib/analytics";

// Homepage closer. The shared FinalCta stays as-is for the campaign and marketing pages.

// Where each assistant sticker lands around the panel edge (desktop), and its angle.
const SPOTS = [
  { className: "left-[4%] top-[12%]", rotate: -12 },
  { className: "left-[9%] bottom-[10%]", rotate: 9 },
  { className: "right-[5%] top-[10%]", rotate: 11 },
  { className: "right-[10%] bottom-[12%]", rotate: -8 },
  { className: "right-[24%] top-[4%]", rotate: -4 },
];

const VIEW = { once: true, amount: 0.4 } as const;

export function HomeCta({
  isAuthenticated = false,
  heading = "Find out what AI says about your brand today.",
  body = "One domain is all it takes. We'll draft your prompts, find your competitors and run your first check, free on ChatGPT, with all five assistants on paid plans.",
}: {
  isAuthenticated?: boolean;
  heading?: string;
  body?: string;
}) {
  const reduce = useReducedMotion() ?? false;

  return (
    <section className="bg-canvas px-3 py-[clamp(48px,8vh,96px)] sm:px-6 lg:px-8 short:py-12">
      <Container className="px-0">
        <div className="relative isolate overflow-hidden rounded-[32px] bg-signal px-6 py-16 text-center text-ink sm:px-12 md:py-24 short:md:py-16 tiny:py-12">
          {/* A soft light pool so the green reads as a surface, not a flat fill */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-10 opacity-60"
            style={{ backgroundImage: "radial-gradient(60% 70% at 50% 0%, rgba(255,255,255,0.55), transparent 70%)" }}
          />

          {/* Assistant stickers slapped around the edges (desktop) */}
          {MARKETED_ENGINES.map((id, i) => {
            const brand = ENGINE_BRAND[id];
            const spot = SPOTS[i];
            return (
              <motion.span
                key={id}
                aria-hidden
                className={`absolute hidden h-[76px] w-[76px] place-items-center rounded-[22px] border-[4px] border-white shadow-[0_14px_26px_-12px_rgba(29,29,31,0.45)] lg:grid ${spot.className}`}
                style={{ background: brand.background, color: brand.ink }}
                initial={reduce ? false : { opacity: 0, scale: 1.7, rotate: spot.rotate * 2.5 }}
                whileInView={{ opacity: 1, scale: 1, rotate: spot.rotate }}
                viewport={VIEW}
                whileHover={reduce ? undefined : { rotate: [spot.rotate, spot.rotate - 8, spot.rotate + 6, spot.rotate], scale: 1.08, transition: { duration: 0.45 } }}
                transition={{ type: "spring", stiffness: 480, damping: 20, delay: reduce ? 0 : 0.15 + i * 0.12 }}
              >
                <EngineLogo id={id} className="h-8 w-8" />
              </motion.span>
            );
          })}

          <div className="relative mx-auto max-w-2xl">
            <p className="text-[11px] font-bold tracking-[0.18em] text-ink/60 uppercase">Be seen. Be considered.</p>
            <h2 className="mt-4 text-[36px] leading-[1.02] font-semibold tracking-[-0.035em] text-balance sm:text-[56px] short:sm:text-[44px] tiny:text-[28px]">{heading}</h2>
            <p className="mx-auto mt-5 max-w-xl text-[16.5px] leading-relaxed text-ink/70 tiny:text-[15px]">{body}</p>

            <div className="mx-auto mt-9 max-w-md short:mt-7">
              {isAuthenticated ? (
                <Link
                  href="/dashboard"
                  className="group inline-flex h-12 items-center gap-2 rounded-[14px] bg-ink px-6 text-[15px] font-semibold text-white shadow-[0_3px_0_0_#000] transition-[transform,box-shadow] duration-100 active:translate-y-[3px] active:shadow-none"
                >
                  Open your dashboard
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </Link>
              ) : (
                <>
                  <form
                    action="/signup"
                    method="GET"
                    onSubmit={() => trackEvent("cta_click", { label: "final_check_my_brand" })}
                    className="flex items-center gap-2 rounded-[20px] bg-white p-2 pl-5 shadow-[0_18px_40px_-20px_rgba(29,29,31,0.5)]"
                  >
                    <input
                      type="text"
                      name="domain"
                      placeholder="yourbrand.com"
                      aria-label="Your brand's domain"
                      autoComplete="url"
                      className="min-w-0 flex-1 bg-transparent py-2 text-left text-[15px] text-ink placeholder:text-ink/40 focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="group/btn mb-[3px] inline-flex h-11 shrink-0 items-center gap-1.5 rounded-[14px] bg-ink px-5 text-[14.5px] font-semibold text-white shadow-[0_3px_0_0_#000] transition-[transform,box-shadow] duration-100 active:translate-y-[3px] active:shadow-none"
                    >
                      Start free
                      <ArrowRight className="h-4 w-4 transition-transform group-hover/btn:translate-x-0.5" />
                    </button>
                  </form>
                  <p className="mt-4 text-[13px] text-ink/65">
                    No card needed. Already have an account?{" "}
                    <Link href="/login" className="font-semibold text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink">
                      Log in
                    </Link>
                  </p>
                </>
              )}
            </div>

            {/* Phones and tablets: the five assistants as a small fanned row instead of scattered stickers */}
            <div aria-hidden className="mt-8 flex items-center justify-center gap-2 lg:hidden">
              {MARKETED_ENGINES.map((id, i) => (
                <span
                  key={id}
                  className="grid h-10 w-10 place-items-center rounded-[12px] border-[3px] border-white"
                  style={{ background: ENGINE_BRAND[id].background, color: ENGINE_BRAND[id].ink, rotate: `${(i - 2) * 6}deg` }}
                >
                  <EngineLogo id={id} className="h-4 w-4" />
                </span>
              ))}
            </div>
            <span className="sr-only">Tracks {MARKETED_ENGINES.map((id) => ENGINE_META[id].label).join(", ")}.</span>
          </div>
        </div>
      </Container>
    </section>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Check, Loader2, Lock } from "lucide-react";
import { ENGINE_META, MARKETED_ENGINES, TRIAL_ENGINE_IDS } from "@/config/engines";
import { TRIAL_DEF } from "@/lib/billing/commercials";
import { signInWithGoogle } from "@/app/(auth)/login/actions";
import { GoogleIcon } from "@/features/auth/components/google-icon";
import { EngineLogo } from "@/components/brand/engine-logo";
import { PendingDomain } from "@/features/auth/components/pending-domain";

/**
 * Shown after a visitor submits their domain on /platform/get-a-free-brand-report. A short set-up sequence
 * (the assistants line up one by one), then a sign-up dialog: the report itself runs once they have an account.
 * Nothing is fetched or analysed here; the copy says "setting up", not "running", so it stays true.
 */

const BLUE = "var(--color-signal-strong)";
const blueTint = (pct: number) => `color-mix(in srgb, var(--color-signal) ${pct}%, transparent)`;
const STEP_MS = 850;

export function ReportLoader({ domain, name }: { domain: string; name: string }) {
  const reduce = useReducedMotion();
  // 0..MARKETED_ENGINES.length: how many assistants are lined up. One more step, then the dialog.
  const [step, setStep] = useState(0);
  const total = MARKETED_ENGINES.length;
  const done = reduce || step > total;

  useEffect(() => {
    if (done) return;
    const t = setTimeout(() => setStep((s) => s + 1), step === 0 ? 500 : STEP_MS);
    return () => clearTimeout(t);
  }, [step, done]);

  const lined = reduce ? total : Math.min(step, total);
  const status =
    lined === 0
      ? `Preparing buyer questions for ${name}…`
      : lined < total
        ? `Lining up ${ENGINE_META[MARKETED_ENGINES[lined]].label}…`
        : "Putting your competitor view together…";

  return (
    <>
      {/* Saved for onboarding, whichever way the visitor signs up. */}
      <PendingDomain domain={domain} />

      <div className="mx-auto w-full max-w-xl">
        <div className="rounded-[28px] border border-line bg-paper p-6 shadow-[0_40px_80px_-50px_rgba(23,26,31,0.45)] sm:p-9">
          <div className="flex items-center gap-4">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full border border-line bg-canvas text-[24px] font-bold text-text">{name[0]}</span>
            <div className="min-w-0">
              <p className="font-mono text-[11px] text-text-faint uppercase">Setting up your report</p>
              <h1 className="truncate text-[28px] leading-tight font-bold tracking-[-0.03em] text-text">{name}</h1>
              <p className="font-mono text-[12px] text-text-faint">{domain}</p>
            </div>
          </div>

          {/* Assistants lining up */}
          <ul className="mt-8 grid grid-cols-5 gap-2">
            {MARKETED_ENGINES.map((id, i) => {
              const ready = i < lined;
              const active = !done && i === lined;
              const free = TRIAL_ENGINE_IDS.includes(id);
              return (
                <li
                  key={id}
                  className="relative flex flex-col items-center gap-2 rounded-2xl border px-1 py-4 transition-[border-color,background-color,box-shadow] duration-500"
                  style={{
                    borderColor: ready ? blueTint(35) : active ? "var(--color-text-faint)" : "var(--color-line)",
                    backgroundColor: ready ? blueTint(5) : "transparent",
                    boxShadow: active ? `0 0 0 4px ${blueTint(10)}` : "none",
                  }}
                >
                  <span className={`transition-[filter,opacity] duration-500 ${ready || active ? "" : "opacity-35 grayscale"}`}>
                    <EngineLogo id={id} variant="brand" className="h-6 w-6" />
                  </span>
                  <span className="hidden text-[11px] text-text-muted sm:block">{ENGINE_META[id].label}</span>
                  <span className="grid h-4 place-items-center">
                    {ready ? (
                      <Check className="h-3.5 w-3.5" style={{ color: BLUE }} />
                    ) : active ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-text-faint" />
                    ) : (
                      <span className="h-1 w-1 rounded-full bg-line" />
                    )}
                  </span>
                  {!free && <span className="absolute top-1.5 right-2 font-mono text-[8.5px] text-text-faint uppercase">paid</span>}
                </li>
              );
            })}
          </ul>

          {/* Progress */}
          <div className="mt-7 h-1.5 overflow-hidden rounded-full bg-line/70">
            <motion.div
              className="h-full rounded-full"
              style={{ backgroundColor: BLUE }}
              initial={{ width: "4%" }}
              animate={{ width: done ? "92%" : `${8 + (lined / total) * 80}%` }}
              transition={{ duration: 0.6, ease: "easeOut" }}
            />
          </div>
          <div className="mt-3 h-5">
            <AnimatePresence mode="wait" initial={false}>
              <motion.p key={status} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.2 }} className="text-[13.5px] text-text-muted">
                {status}
              </motion.p>
            </AnimatePresence>
          </div>
        </div>
      </div>

      <AnimatePresence>{done && <AlmostReady domain={domain} name={name} />}</AnimatePresence>
    </>
  );
}

function AlmostReady({ domain, name }: { domain: string; name: string }) {
  const primary = useRef<HTMLButtonElement>(null);
  useEffect(() => primary.current?.focus(), []);

  return (
    <motion.div className="fixed inset-0 z-50 grid place-items-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }}>
      <div aria-hidden className="absolute inset-0 bg-[#171A1F]/35 backdrop-blur-[2px]" />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="almost-ready-title"
        className="relative w-full max-w-md rounded-[28px] border border-line bg-paper p-7 shadow-[0_40px_90px_-30px_rgba(0,0,0,0.5)] sm:p-9"
        initial={{ opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 26 }}
      >
        <span className="grid h-11 w-11 place-items-center rounded-full" style={{ backgroundColor: blueTint(12), color: BLUE }}>
          <Lock className="h-5 w-5" />
        </span>
        <h2 id="almost-ready-title" className="mt-5 text-[26px] leading-tight font-bold tracking-[-0.03em] text-text">
          Your report is almost ready
        </h2>
        <p className="mt-2 text-[15px] leading-relaxed text-text-muted">
          Create your free account and we&apos;ll run the report for <span className="font-semibold text-text">{name}</span> on ChatGPT.
        </p>

        <form action={signInWithGoogle} className="mt-7">
          <button
            ref={primary}
            type="submit"
            className="flex h-12 w-full items-center justify-center gap-2.5 rounded-full border border-line bg-paper text-[15px] font-semibold text-text transition-colors hover:bg-canvas"
          >
            <GoogleIcon />
            Continue with Google
          </button>
        </form>
        <Link
          href={`/signup?domain=${encodeURIComponent(domain)}`}
          className="group mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-full text-[15px] font-semibold text-white transition-[filter] hover:brightness-110"
          style={{ backgroundColor: BLUE }}
        >
          Sign up with email
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </Link>

        <p className="mt-5 text-center text-[13.5px] text-text-muted">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-text underline decoration-line underline-offset-4 hover:decoration-text">
            Log in
          </Link>
        </p>
        <p className="mt-4 text-center font-mono text-[11px] text-text-faint">
          Free on ChatGPT · {TRIAL_DEF.days}-day trial · no card
        </p>
      </motion.div>
    </motion.div>
  );
}

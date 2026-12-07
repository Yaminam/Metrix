"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ChevronLeft } from "lucide-react";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { AuthLogoWall } from "./auth-logo-wall";
import { EASE } from "@/features/marketing/components/motion-primitives";
import "@/features/marketing/components/marketing.css";
import { LogoMark, Wordmark } from "@/components/brand/logo";

function BrandMark() {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark className="h-4 w-auto shrink-0 text-text" />
      <Wordmark className="text-[20px] text-text" />
    </span>
  );
}

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-atmosphere grid min-h-screen w-full text-text lg:grid-cols-2">
      {/* `isolate` + `[contain:paint]` keep the looping artwork on its own
          layer so it never affects the form side. */}
      <aside className="mx-ink relative isolate m-4 mr-0 hidden overflow-hidden rounded-[28px] p-10 [contain:paint] lg:flex lg:flex-col">
        {/* Engine tiles drift behind the copy, dimmed so the panel stays Ink. */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.22 }}
          transition={{ duration: 1.2, ease: EASE, delay: 0.1 }}
          className="absolute inset-0 -z-10"
        >
          <AuthLogoWall />
        </motion.div>
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(180deg,#171A1F_0%,rgba(23,26,31,0.35)_35%,rgba(23,26,31,0.6)_60%,#171A1F_88%)]" />
        {/* The identity sheet's Orange geometry, cropped by the panel edge. */}
        <svg aria-hidden viewBox="0 0 400 400" className="pointer-events-none absolute -right-10 -bottom-10 -z-10 h-[46%] w-auto">
          <path fill="#F05A36" d="M400 40V400H150Z" />
          <path fill="#F05A36" d="M210 400H400V250Z" opacity="0.9" />
        </svg>

        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }}>
          <Link href="/" className="inline-flex items-center gap-2.5 text-white">
            <LogoMark className="h-5 w-auto shrink-0 text-[#F05A36]" />
            <Wordmark className="text-[22px] text-white" />
          </Link>
        </motion.div>

        <div className="flex-1" />

        <motion.figure
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: EASE, delay: 0.2 }}
          className="max-w-lg"
        >
          <p className="mx-display text-[48px] text-white xl:text-[60px]">
            Your next customer is{" "}
            <span className="inline-block bg-[#F05A36] px-2 pb-1 leading-[1.02] box-decoration-clone">asking AI.</span>
          </p>
          <figcaption className="mt-6 max-w-sm text-[15px] leading-relaxed text-white/65">
            See how ChatGPT, Gemini, Claude, Perplexity and Grok talk about your brand, and what to fix so you show up more often.
          </figcaption>
        </motion.figure>
      </aside>

      <main className="relative flex min-h-screen flex-col px-6 py-6 sm:px-10">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(ellipse_55%_60%_at_50%_0%,var(--color-signal-wash),transparent)] opacity-70"
        />

        <div className="relative flex items-center justify-between gap-4">
          <Link
            href="/"
            className="group inline-flex items-center gap-1 rounded-md py-1.5 pr-2.5 pl-1.5 text-sm font-medium text-text-muted transition-colors hover:bg-canvas hover:text-text"
          >
            <ChevronLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" />
            Home
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/" className="lg:hidden">
              <BrandMark />
            </Link>
            <ThemeToggle />
          </div>
        </div>

        <div className="relative flex flex-1 items-center justify-center py-12">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: EASE, delay: 0.05 }}
            className="mx-card mx-card-lift w-full max-w-[440px] !rounded-[26px] p-7 sm:p-9"
          >
            {children}
          </motion.div>
        </div>
      </main>
    </div>
  );
}

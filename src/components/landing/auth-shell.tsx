"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ChevronLeft } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { AuthLogoWall } from "./auth-logo-wall";
import { EASE } from "./motion-primitives";
import { LogoMark, Wordmark } from "@/components/brand/logo";

function BrandMark() {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark className="h-3.5 w-auto shrink-0 text-text" />
      <Wordmark className="font-[family-name:var(--font-display)] text-[17px] text-text" />
    </span>
  );
}

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-atmosphere grid min-h-screen w-full text-text lg:grid-cols-2">
      {/* `isolate` + `[contain:paint]` keep the looping artwork on its own
          layer so it never affects the form side. */}
      <aside className="relative isolate m-4 mr-0 hidden overflow-hidden rounded-[28px] border border-paper/70 bg-paper/35 p-10 dark:border-line [contain:paint] lg:flex lg:flex-col">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_55%_45%_at_50%_45%,var(--color-signal-wash),transparent)]"
        />
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1.2, ease: EASE, delay: 0.1 }}
          className="absolute inset-0 -z-10"
        >
          <AuthLogoWall />
        </motion.div>
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-32 bg-gradient-to-b from-canvas to-transparent"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-80 bg-gradient-to-t from-canvas via-canvas/90 to-transparent"
        />

        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: EASE }}
        >
          <Link href="/" className="inline-flex">
            <BrandMark />
          </Link>
        </motion.div>

        <div className="flex-1" />

        <motion.figure
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: EASE, delay: 0.2 }}
          className="max-w-md"
        >
          <blockquote className="font-[family-name:var(--font-display)] text-2xl leading-snug font-medium tracking-tight text-text xl:text-[28px]">
            &ldquo;See exactly how AI answers talk about your brand, and what to fix so you show up more
            often.&rdquo;
          </blockquote>
          <figcaption className="mt-3 font-mono text-xs text-text-muted">
            ~ Tracking ChatGPT, Gemini, Claude, Perplexity &amp; Grok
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
            className="surface-panel w-full max-w-[440px] p-7 sm:p-9"
          >
            {children}
          </motion.div>
        </div>
      </main>
    </div>
  );
}

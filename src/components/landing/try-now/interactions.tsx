"use client";

import { createContext, useContext, useEffect, useRef } from "react";
import Link from "next/link";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { motion, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform, type MotionValue } from "framer-motion";
import { BRAND_ORANGE } from "@/components/brand/logo";
import { EASE } from "../motion-primitives";

/**
 * Page-wide interactions for /platform/try-now, built to stay on the compositor:
 * - SmoothScroll: Lenis inertial scrolling (off under prefers-reduced-motion).
 * - PointerField + Parallax: the cursor drives spring-smoothed motion values, and only the
 *   Parallax layers transform. No CSS variables on big subtrees, no React re-renders.
 * - PauseOffscreen: pauses CSS loops inside it while it is off screen.
 * - SpotlightTracker: one rAF-throttled listener lighting `.tn-spotlight` cards.
 * - ScrollProgress, RevealHeading.
 */

export function SmoothScroll() {
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce) return;
    const lenis = new Lenis({ lerp: 0.1, smoothWheel: true, anchors: { offset: -80 }, autoRaf: true });
    return () => lenis.destroy();
  }, [reduce]);
  return null;
}

/** Sets data-offscreen on the element while it is out of view; CSS pauses its animations. */
function useOffscreenFlag(ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => el.toggleAttribute("data-offscreen", !e.isIntersecting), { rootMargin: "120px" });
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
}

export function PauseOffscreen({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useOffscreenFlag(ref);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

const PointerCtx = createContext<{ x: MotionValue<number>; y: MotionValue<number> } | null>(null);

export function PointerField({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  // Springs turn raw mouse jumps into a soft follow.
  const x = useSpring(rawX, { stiffness: 90, damping: 22, mass: 0.6 });
  const y = useSpring(rawY, { stiffness: 90, damping: 22, mass: 0.6 });
  useOffscreenFlag(ref);
  return (
    <PointerCtx.Provider value={{ x, y }}>
      <div
        ref={ref}
        className={className}
        onPointerMove={(e) => {
          if (reduce || e.pointerType !== "mouse" || !ref.current) return;
          const r = ref.current.getBoundingClientRect();
          rawX.set(((e.clientX - r.left) / r.width) * 2 - 1);
          rawY.set(((e.clientY - r.top) / r.height) * 2 - 1);
        }}
        onPointerLeave={() => {
          rawX.set(0);
          rawY.set(0);
        }}
      >
        {children}
      </div>
    </PointerCtx.Provider>
  );
}

/** A layer that shifts (px) and tilts (deg) with the cursor inside the nearest PointerField. */
export function Parallax({
  children,
  className = "",
  shift = [0, 0],
  tilt = [0, 0],
}: {
  children?: React.ReactNode;
  className?: string;
  shift?: [number, number];
  tilt?: [number, number];
}) {
  const ctx = useContext(PointerCtx);
  const zero = useMotionValue(0);
  const px = ctx?.x ?? zero;
  const py = ctx?.y ?? zero;
  const x = useTransform(px, (v) => v * shift[0]);
  const y = useTransform(py, (v) => v * shift[1]);
  const rotateY = useTransform(px, (v) => v * tilt[1]);
  const rotateX = useTransform(py, (v) => -v * tilt[0]);
  return (
    <motion.div className={className} style={{ x, y, rotateX, rotateY, transformPerspective: 1400 }}>
      {children}
    </motion.div>
  );
}

export function SpotlightTracker() {
  useEffect(() => {
    let frame = 0;
    let last: PointerEvent | null = null;
    const paint = () => {
      frame = 0;
      const e = last;
      if (!e) return;
      const el = (e.target as Element | null)?.closest?.(".tn-spotlight") as HTMLElement | null;
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${e.clientX - r.left}px`);
      el.style.setProperty("--my", `${e.clientY - r.top}px`);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      last = e;
      if (!frame) frame = requestAnimationFrame(paint);
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      window.removeEventListener("pointermove", move);
      cancelAnimationFrame(frame);
    };
  }, []);
  return null;
}

export function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 200, damping: 40, restDelta: 0.001 });
  return <motion.div aria-hidden className="fixed inset-x-0 top-0 z-[60] h-[3px] origin-left will-change-transform" style={{ scaleX, backgroundColor: BRAND_ORANGE }} />;
}

export function RevealHeading({ eyebrow, title, description }: { eyebrow?: string; title: string; description?: string }) {
  const reduce = useReducedMotion();
  const words = title.split(" ");
  return (
    <div className="mx-auto max-w-2xl text-center">
      {eyebrow && (
        <motion.p
          initial={{ opacity: 0, y: 8 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.5, ease: EASE }}
          className="inline-flex items-center gap-2 rounded-full border border-line bg-paper px-3 py-1 text-[11px] font-semibold tracking-[0.16em] text-text-muted uppercase"
        >
          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: BRAND_ORANGE }} />
          {eyebrow}
        </motion.p>
      )}
      <motion.h2
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, margin: "-80px" }}
        transition={{ staggerChildren: reduce ? 0 : 0.045 }}
        className="mt-4 text-[28px] leading-[1.08] font-bold tracking-[-0.035em] text-balance text-text sm:text-[36px] lg:text-[44px]"
        aria-label={title}
      >
        {words.map((w, i) => (
          <span key={i} aria-hidden className="inline-block overflow-hidden pb-[0.08em] align-bottom">
            <motion.span
              className="inline-block"
              variants={{ hidden: { y: reduce ? 0 : "100%", opacity: reduce ? 1 : 0 }, show: { y: 0, opacity: 1 } }}
              transition={{ duration: 0.7, ease: EASE }}
            >
              {w}
              {i < words.length - 1 ? " " : ""}
            </motion.span>
          </span>
        ))}
      </motion.h2>
      {description && (
        <motion.p
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.6, delay: 0.3 }}
          className="mt-3 text-[15.5px] leading-relaxed text-pretty text-text-muted"
        >
          {description}
        </motion.p>
      )}
    </div>
  );
}

/**
 * Phone-only sticky CTA. Appears once the hero is scrolled past and hides again when the final
 * CTA (#get-started) comes into view, so it never covers a form. Respects the home-indicator
 * safe area (the page sets viewport-fit=cover).
 */
export function MobileCtaBar({ isAuthenticated }: { isAuthenticated: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const el = ref.current;
      if (!el) return;
      const cta = document.getElementById("get-started");
      const pastHero = window.scrollY > window.innerHeight * 0.9;
      const beforeCta = !cta || cta.getBoundingClientRect().top > window.innerHeight - 40;
      el.toggleAttribute("data-show", pastHero && beforeCta);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);
  return (
    <div
      ref={ref}
      className="pointer-events-none fixed inset-x-0 bottom-0 z-50 translate-y-full px-3 pb-[max(12px,env(safe-area-inset-bottom))] opacity-0 transition-[transform,opacity] duration-300 ease-out data-[show]:pointer-events-auto data-[show]:translate-y-0 data-[show]:opacity-100 md:hidden"
    >
      <div className="flex items-center gap-3 rounded-full border border-line bg-paper p-1.5 pl-4 shadow-[0_16px_40px_-16px_rgba(0,0,0,0.45)]">
        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-text-muted">
          {isAuthenticated ? "Your dashboard is ready" : "7-day free trial · no card"}
        </span>
        <Link
          href={isAuthenticated ? "/dashboard" : "/signup"}
          className="inline-flex h-11 shrink-0 items-center rounded-full bg-text px-5 text-[14px] font-semibold text-paper active:scale-[0.97]"
        >
          {isAuthenticated ? "Open" : "Try it free"}
        </Link>
      </div>
    </div>
  );
}

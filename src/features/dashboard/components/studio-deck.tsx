"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { SceneField, type SceneMeta } from "@/features/dashboard/components/studio-scenes";

/* Horizontal "deck" layout for the Studio: full-screen panels side by side,
   moved one at a time with See more / Back, wheel, arrow keys or swipe.
   On desktop the page never scrolls vertically (tall panels are scaled to
   fit); on smaller screens each panel scrolls vertically on its own. */

export type DeckPanel = SceneMeta & { node: React.ReactNode };

export type DeckControl = { goTo: (index: number) => void };

const EASE = [0.16, 1, 0.3, 1] as const;

// Desktop (>=1024px) fits every panel on screen; smaller screens scroll
// vertically inside the panel instead of shrinking text to unreadable sizes.
const DESKTOP_QUERY = "(min-width: 1024px)";
function subscribeDesktop(onChange: () => void) {
  const mq = window.matchMedia(DESKTOP_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}
function useIsDesktop() {
  return useSyncExternalStore(subscribeDesktop, () => window.matchMedia(DESKTOP_QUERY).matches, () => true);
}

/** Desktop: scales content down (never up) to fit. Mobile: scrolls inside the panel. */
function FitToScreen({ children }: { children: React.ReactNode }) {
  const desktop = useIsDesktop();
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useLayoutEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i || !desktop) return;
    const measure = () => {
      // clientHeight includes the p-3 breathing room (12px top + bottom).
      const available = o.clientHeight - 24;
      const needed = i.scrollHeight;
      setScale(needed > available && needed > 0 ? Math.max(0.6, available / needed) : 1);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(o);
    observer.observe(i);
    return () => observer.disconnect();
  }, [desktop]);

  if (!desktop) {
    return (
      <div data-deck-scroll="" className="flex h-full w-full flex-col overflow-y-auto overscroll-contain p-1 pb-16 [scrollbar-width:none]">
        <div className="my-auto w-full">{children}</div>
      </div>
    );
  }

  return (
    <div ref={outer} className="flex h-full w-full items-center justify-center overflow-hidden p-3">
      <div ref={inner} className="w-full origin-center" style={{ transform: scale < 1 ? `scale(${scale})` : undefined }}>
        {children}
      </div>
    </div>
  );
}

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
function subscribeReducedMotion(onChange: () => void) {
  const mq = window.matchMedia(REDUCED_MOTION_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}
/** Server renders the full-motion version; the client switches after hydration. */
function usePrefersReducedMotion() {
  return useSyncExternalStore(subscribeReducedMotion, () => window.matchMedia(REDUCED_MOTION_QUERY).matches, () => false);
}

/** True when the gesture should scroll something inside the panel instead of paging. */
function isScrollableTarget(target: EventTarget | null, axis: "x" | "y", delta = 0) {
  let node = target instanceof HTMLElement ? target : null;
  while (node && node !== document.body) {
    if (node.getAttribute("role") === "dialog") return true;
    if (node.dataset.deckScroll !== undefined) {
      const pos = axis === "x" ? node.scrollLeft : node.scrollTop;
      const max = axis === "x" ? node.scrollWidth - node.clientWidth : node.scrollHeight - node.clientHeight;
      if (max > 1) {
        // Page only once the inner area has hit its edge in the gesture's direction.
        if (delta === 0) return true;
        if (delta > 0 && pos < max - 1) return true;
        if (delta < 0 && pos > 1) return true;
      }
    }
    node = node.parentElement;
  }
  return false;
}

export function DeckStage({
  panels,
  controlRef,
  onCreate,
  createDisabled = false,
}: {
  panels: DeckPanel[];
  controlRef?: React.RefObject<DeckControl | null>;
  /** Shown on every panel; receives the panel index so callers can adapt. */
  onCreate?: (index: number) => void;
  createDisabled?: boolean;
}) {
  const [index, setIndex] = useState(0);
  const reduce = usePrefersReducedMotion();
  const lock = useRef(false);
  const count = panels.length;
  const current = panels[index];
  const next = panels[index + 1];

  const indexRef = useRef(0);
  const [prev, setPrev] = useState<number | null>(null);
  const explored = prev !== null;

  const goTo = useCallback(
    (target: number) => {
      const clamped = Math.max(0, Math.min(count - 1, target));
      if (clamped === indexRef.current) return;
      setPrev(indexRef.current);
      indexRef.current = clamped;
      setIndex(clamped);
      lock.current = true;
      window.setTimeout(() => {
        lock.current = false;
      }, 750);
    },
    [count],
  );

  useEffect(() => {
    if (controlRef) controlRef.current = { goTo };
  }, [controlRef, goTo]);

  // Wheel / trackpad / keys / swipe: one gesture = one panel.
  useEffect(() => {
    const step = (dir: 1 | -1) => {
      if (!lock.current) goTo(indexRef.current + dir);
    };

    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || document.querySelector('[role="dialog"]')) return;
      const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
      const delta = horizontal ? event.deltaX : event.deltaY;
      if (isScrollableTarget(event.target, horizontal ? "x" : "y", delta)) return;
      event.preventDefault();
      if (Math.abs(delta) < 8) return;
      step(delta > 0 ? 1 : -1);
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (["ArrowRight", "PageDown"].includes(event.key)) {
        event.preventDefault();
        step(1);
      } else if (["ArrowLeft", "PageUp"].includes(event.key)) {
        event.preventDefault();
        step(-1);
      }
    };

    let startX = 0;
    let startY = 0;
    const onTouchStart = (event: TouchEvent) => {
      startX = event.touches[0].clientX;
      startY = event.touches[0].clientY;
    };
    const onTouchEnd = (event: TouchEvent) => {
      if (document.querySelector('[role="dialog"]')) return;
      const dx = event.changedTouches[0].clientX - startX;
      const dy = event.changedTouches[0].clientY - startY;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.2 && !isScrollableTarget(event.target, "x", -dx)) step(dx < 0 ? 1 : -1);
    };

    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKey);
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchend", onTouchEnd);
    };
  }, [goTo]);

  return (
    <div className="relative flex h-full min-h-0 flex-col">
      <SceneField accent={current.accent} accents={panels.map((panel) => panel.accent)} />

      {/* Panels */}
      <div className="relative min-h-0 flex-1 overflow-hidden" aria-roledescription="carousel">
        {panels.map((panel, i) => {
          const isCurrent = i === index;
          const isLeaving = i === prev && !isCurrent;
          const moving = isCurrent || isLeaving;
          // Waiting panels sit just off-screen on the side they'll open from.
          const fromRight = i > index;
          const leaveDir = prev !== null && prev < index ? -1 : 1;

          // Reveal wipe with transforms only: the window slides in while its
          // content counter-slides, so the content appears uncovered in place.
          const outer = reduce
            ? { x: "0%", opacity: isCurrent ? 1 : 0, scale: 1 }
            : isCurrent
              ? { x: "0%", opacity: 1, scale: 1 }
              : isLeaving
                ? { x: `${leaveDir * 12}%`, opacity: 0, scale: 0.94 }
                : { x: fromRight ? "100%" : "-100%", opacity: 1, scale: 1 };
          const inner = reduce || isCurrent || isLeaving ? { x: "0%" } : { x: fromRight ? "-94%" : "94%" };
          const settle = reduce || isCurrent ? { y: 0, opacity: 1 } : { y: 20, opacity: 0 };

          const wipe = { duration: 0.9, ease: EASE };
          const outerT = reduce ? { duration: 0 } : isCurrent ? wipe : isLeaving ? { duration: 0.8, ease: EASE } : { duration: 0 };
          const innerT = reduce ? { duration: 0 } : isCurrent ? wipe : { duration: 0 };
          const settleT = reduce ? { duration: 0 } : isCurrent ? { duration: 0.75, ease: EASE, delay: prev === null ? 0 : 0.22 } : { duration: 0.3 };

          return (
            <motion.section
              key={panel.id}
              id={panel.id}
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${count}: ${panel.label}`}
              aria-hidden={!isCurrent}
              inert={!isCurrent}
              className="absolute inset-0 overflow-hidden"
              initial={false}
              animate={outer}
              transition={outerT}
              style={{
                zIndex: isCurrent ? 2 : isLeaving ? 1 : 0,
                pointerEvents: isCurrent ? "auto" : "none",
                visibility: moving ? "visible" : "hidden",
                willChange: moving ? "transform, opacity" : "auto",
                backfaceVisibility: "hidden",
              }}
            >
              {!reduce && isCurrent && prev !== null && (
                <motion.span
                  key={`edge-${index}`}
                  aria-hidden
                  className="pointer-events-none absolute inset-y-0 z-10 w-32"
                  style={{
                    [leaveDir === -1 ? "left" : "right"]: 0,
                    background: `linear-gradient(${leaveDir === -1 ? "90deg" : "270deg"}, color-mix(in srgb, ${panel.accent} 20%, transparent), transparent)`,
                  }}
                  initial={{ opacity: 1 }}
                  animate={{ opacity: 0 }}
                  transition={{ duration: 1.1, ease: "easeOut" }}
                />
              )}
              <motion.div
                className="h-full py-6 pr-10 pl-4 sm:pl-6 md:px-16 lg:px-20"
                initial={false}
                animate={inner}
                transition={innerT}
                style={{ willChange: moving ? "transform" : "auto" }}
              >
                <motion.div className="mx-auto h-full max-w-6xl" initial={false} animate={settle} transition={settleT}>
                  <FitToScreen>{panel.node}</FitToScreen>
                </motion.div>
              </motion.div>
            </motion.section>
          );
        })}

        {/* Right-edge fade in the next slide's colour: the page visibly continues. */}
        {next && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-y-0 right-0 z-10 w-12 transition-[background] duration-700 md:w-40"
            style={{ background: `linear-gradient(to left, color-mix(in srgb, ${next.accent} 14%, transparent), transparent)` }}
          />
        )}

        {/* Next tab: labelled until the first move, then a compact arrow. */}
        {next && (
          <button
            type="button"
            onClick={() => goTo(index + 1)}
            aria-label={`Next: ${next.label}`}
            className={`group absolute top-1/2 right-0 z-20 hidden -translate-y-1/2 items-center gap-2 border border-r-0 border-white/15 bg-ink text-white shadow-[0_18px_40px_-16px_rgba(0,0,0,0.6)] transition-[padding,border-radius] duration-500 md:flex ${
              explored ? "h-12 w-10 justify-center rounded-l-2xl" : "rounded-l-full py-3 pr-4 pl-5"
            }`}
            style={{ boxShadow: `inset 3px 0 0 ${next.accent}, 0 18px 40px -16px rgba(0,0,0,0.6)` }}
          >
            {!explored && (
              <span className="flex flex-col items-start leading-tight whitespace-nowrap">
                <span className="text-[10.5px] font-semibold tracking-[0.14em] text-white/55 uppercase">Next</span>
                <span className="text-[13.5px] font-semibold">{next.label}</span>
              </span>
            )}
            <span className={`flex items-center ${explored ? "" : "animate-nudge-x"}`} style={{ color: next.accent }}>
              <ChevronRight className="h-4 w-4" strokeWidth={2.75} />
              {!explored && <ChevronRight className="-ml-2.5 h-4 w-4 opacity-60" strokeWidth={2.75} />}
              {!explored && <ChevronRight className="-ml-2.5 h-4 w-4 opacity-30" strokeWidth={2.75} />}
            </span>
          </button>
        )}
        {index > 0 && (
          <button
            type="button"
            onClick={() => goTo(index - 1)}
            aria-label={`Back: ${panels[index - 1].label}`}
            className="absolute top-1/2 left-0 z-20 hidden h-12 w-10 -translate-y-1/2 md:grid place-items-center rounded-r-2xl border border-l-0 border-line bg-paper/95 text-text-muted shadow-[0_18px_40px_-20px_rgba(23,26,31,0.55)] transition-colors hover:bg-paper hover:text-text"
          >
            <ChevronLeft className="h-4 w-4" strokeWidth={2.5} />
          </button>
        )}

        {!explored && count > 1 && (
          <div
            aria-hidden
            className="pointer-events-none absolute bottom-4 left-1/2 z-20 hidden -translate-x-1/2 items-center gap-2.5 rounded-full border border-line bg-paper/95 py-1.5 pr-3.5 pl-2 text-[12.5px] text-text-muted shadow-[0_10px_30px_-18px_rgba(23,26,31,0.5)] md:flex"
          >
            <span className="relative grid h-7 w-[18px] place-items-start justify-center rounded-full border-[1.5px] border-text-faint pt-1">
              <span className="animate-wheel-dot block h-1.5 w-[3px] rounded-full bg-text-muted" />
            </span>
            Scroll, swipe or press <kbd className="rounded border border-line bg-canvas px-1 font-mono text-[11px]">→</kbd> to explore {count - 1} more screens
          </div>
        )}
        {!explored && count > 1 && (
          <div
            aria-hidden
            className="pointer-events-none absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-line bg-paper/95 px-3 py-1.5 text-[12px] whitespace-nowrap text-text-muted shadow-[0_10px_30px_-18px_rgba(23,26,31,0.5)] md:hidden"
          >
            Swipe to explore {count - 1} more screens
            <span className="animate-nudge-x flex items-center text-text">
              <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.5} />
              <ChevronRight className="-ml-2 h-3.5 w-3.5 opacity-50" strokeWidth={2.5} />
            </span>
          </div>
        )}
        {/* Phones: slim "next" tab on the right edge instead of the card stack. */}
        {next && (
          <button
            type="button"
            onClick={() => goTo(index + 1)}
            aria-label={`Next slide: ${next.label}`}
            className="absolute top-1/2 right-0 z-20 grid h-20 w-7 -translate-y-1/2 place-items-center rounded-l-2xl bg-ink text-white shadow-[0_12px_30px_-12px_rgba(0,0,0,0.6)] md:hidden"
            style={{ boxShadow: `inset 3px 0 0 ${next.accent}` }}
          >
            <span className="animate-nudge-x" style={{ color: next.accent }}>
              <ChevronRight className="h-4 w-4" strokeWidth={2.75} />
            </span>
          </button>
        )}
      </div>

      {/* Controls */}
      <div className="relative z-30 border-t border-line bg-paper px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-3">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-2 gap-y-2.5 sm:flex-nowrap sm:gap-3">
          <button
            type="button"
            onClick={() => goTo(index - 1)}
            disabled={index === 0}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-line bg-paper px-4 text-sm font-medium text-text transition-colors hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Back</span>
          </button>
          <span aria-hidden className="flex-1 sm:hidden" />

          <div className="order-first flex w-full min-w-0 flex-col items-center gap-2 sm:order-none sm:w-auto sm:flex-1">
            <ol className="flex items-center gap-1.5" aria-label="Sections">
              {panels.map((panel, i) => {
                const on = i === index;
                return (
                  <li key={panel.id}>
                    <button
                      type="button"
                      onClick={() => goTo(i)}
                      aria-current={on ? "step" : undefined}
                      title={panel.label}
                      className={`inline-flex h-7 items-center rounded-full px-2 text-[11.5px] font-medium transition-[background-color,color,padding] duration-300 ${on ? "px-3 text-paper" : "text-text-faint hover:text-text"}`}
                      style={on ? { backgroundColor: panel.accent } : undefined}
                    >
                      {on ? panel.label : <span className="block h-1.5 w-1.5 rounded-full bg-current" />}
                    </button>
                  </li>
                );
              })}
            </ol>
            <span className="block h-[2px] w-full max-w-md overflow-hidden rounded-full bg-line">
              <motion.span
                className="block h-full origin-left rounded-full"
                animate={{ scaleX: (index + 1) / count }}
                transition={{ duration: 0.6, ease: EASE }}
                style={{ backgroundImage: "linear-gradient(90deg, var(--color-engine-gemini), var(--color-engine-chatgpt), var(--color-engine-grok))" }}
              />
            </span>
          </div>

          {onCreate && (
            <button
              type="button"
              onClick={() => onCreate(index)}
              disabled={createDisabled}
              title={createDisabled ? "Your plan's workspaces are all in use" : "Create workspace"}
              className="group inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-line bg-paper px-4 text-sm font-semibold text-text shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="h-4 w-4 transition-transform group-hover:rotate-90" />
              <span className="hidden md:inline">Create workspace</span>
              <span className="md:hidden">New</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => goTo(index + 1)}
            disabled={!next}
            className="group relative inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-text pr-4 pl-5 text-sm font-semibold text-paper shadow-[0_12px_26px_-12px_rgba(23,26,31,0.7)] transition-[transform,opacity] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-30"
          >
            {!explored && next && !reduce && (
              <span aria-hidden className="pointer-events-none absolute inset-0 animate-ping rounded-full bg-text opacity-20 [animation-duration:2s]" />
            )}
            <span className="hidden sm:inline">{next ? `See more: ${next.label}` : "You're at the end"}</span>
            <span className="sm:hidden">See more</span>
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

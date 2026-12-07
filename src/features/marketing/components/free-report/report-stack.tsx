"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useMotionValueEvent, useReducedMotion, useScroll, useTransform, type MotionValue } from "framer-motion";
import { ArrowRight, ExternalLink, Minus } from "lucide-react";
import { ENGINE_META, MARKETED_ENGINES, type MarketedEngineId } from "@/config/engines";
import { DEMO_BRAND } from "@/content/demo-data";
import { EngineLogo } from "@/components/brand/engine-logo";
import { Container } from "../landing-ui";
import { EASE } from "../motion-primitives";

/**
 * "Inside the report" for /platform/get-a-free-brand-report: a scroll-driven zoom. One pinned stage shows the
 * report at four depths (score, questions, one answer, the fix). Scrolling zooms through each layer toward the
 * item that opens the next. With reduced motion the layers simply stack. All content is sample data.
 */


const BLUE = "var(--color-signal-strong)";
const blueTint = (pct: number) => `color-mix(in srgb, var(--color-signal) ${pct}%, transparent)`;
const CLAY = "var(--color-engine-claude)";
const clayTint = (pct: number) => `color-mix(in srgb, var(--color-engine-claude) ${pct}%, transparent)`;
const YOU = DEMO_BRAND.name;

type Layer = {
  label: string;
  title: string;
  body: string;
  /** Where the zoom heads as this layer gives way to the next (the item that opens it). */
  origin: string;
  content: React.ReactNode;
};

const LAYERS: Layer[] = [
  { label: "Score", title: "Start with the score", body: "How often assistants name you across the questions your buyers ask.", origin: "50% 45%", content: <ScoreLayer /> },
  { label: "Questions", title: "Open the questions", body: "Every score breaks down into the questions you win, and the ones you lose.", origin: "50% 68%", content: <QuestionsLayer /> },
  { label: "Answer", title: "Read the answer", body: "Each question opens to the reply, word for word, with the sources behind it.", origin: "50% 80%", content: <AnswerLayer /> },
  { label: "Fix", title: "Fix what matters", body: "Every gap ends in a plain next step, tied to the answer it came from.", origin: "50% 50%", content: <FixLayer /> },
];
const N = LAYERS.length;

export function ReportStack() {
  const reduce = useReducedMotion();
  return reduce ? <StackedReport /> : <ZoomReport />;
}

function ZoomReport() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const [active, setActive] = useState(0);
  const { outer: fitOuter, inner: fitInner, scale: fitScale } = useFitToHeight();
  useMotionValueEvent(scrollYProgress, "change", (v) => setActive(Math.min(N - 1, Math.max(0, Math.floor(v * N)))));

  const jump = (i: number) => {
    const el = ref.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const span = el.offsetHeight - window.innerHeight;
    window.scrollTo({ top: top + span * ((i + 0.5) / N), behavior: "smooth" });
  };

  // While the section is pinned, one wheel tick, swipe or key press moves exactly one depth. Momentum from
  // trackpads and flicks is swallowed until the step lands. On the first or last depth, scrolling outward
  // leaves the section normally, so the page never traps the visitor.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let lockUntil = 0;
    let touchStartY: number | null = null;

    const bounds = () => {
      const top = el.getBoundingClientRect().top + window.scrollY;
      return { top, span: el.offsetHeight - window.innerHeight };
    };
    const engaged = () => {
      const { top, span } = bounds();
      return window.scrollY >= top - 2 && window.scrollY <= top + span + 2;
    };
    const current = () => {
      const { top, span } = bounds();
      return Math.min(N - 1, Math.max(0, Math.floor(((window.scrollY - top) / span) * N)));
    };
    /** Moves one depth in `dir`. True when the gesture belongs to the section and must not scroll the page. */
    const step = (dir: 1 | -1) => {
      if (!engaged()) return false;
      const now = performance.now();
      if (now < lockUntil) {
        // Still landing: keep swallowing momentum until it pauses.
        lockUntil = Math.max(lockUntil, now + 180);
        return true;
      }
      const next = current() + dir;
      if (next < 0 || next >= N) return false;
      lockUntil = now + 750;
      const { top, span } = bounds();
      window.scrollTo({ top: top + span * ((next + 0.5) / N), behavior: "smooth" });
      return true;
    };
    /** Whether a gesture in `dir` would stay inside the section (used to block native touch panning). */
    const staysInside = (dir: 1 | -1) => {
      if (!engaged()) return false;
      if (performance.now() < lockUntil) return true;
      const next = current() + dir;
      return next >= 0 && next < N;
    };

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaY) < 2) return;
      if (step(e.deltaY > 0 ? 1 : -1)) e.preventDefault();
    };
    const onTouchStart = (e: TouchEvent) => {
      touchStartY = e.touches[0]?.clientY ?? null;
    };
    const onTouchMove = (e: TouchEvent) => {
      if (touchStartY === null) return;
      const dy = touchStartY - (e.touches[0]?.clientY ?? touchStartY);
      if (Math.abs(dy) < 6) return;
      if (staysInside(dy > 0 ? 1 : -1)) e.preventDefault();
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (touchStartY === null) return;
      const dy = touchStartY - (e.changedTouches[0]?.clientY ?? touchStartY);
      touchStartY = null;
      if (Math.abs(dy) > 30) step(dy > 0 ? 1 : -1);
    };
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      const dir = e.key === "ArrowDown" || e.key === "PageDown" || (e.key === " " && !e.shiftKey) ? 1 : e.key === "ArrowUp" || e.key === "PageUp" || (e.key === " " && e.shiftKey) ? -1 : 0;
      if (dir && step(dir)) e.preventDefault();
    };

    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("keydown", onKey);
    };
  }, []);


  // About 0.7 of a screen of scrolling per depth on phones, 0.85 from tablet up.
  return (
    <section ref={ref} className="relative h-[320svh] bg-canvas sm:h-[380svh]">
      <div className="sticky top-0 flex h-svh flex-col overflow-hidden pt-24 pb-6 [@media(max-height:720px)]:pt-[76px] [@media(max-height:720px)]:pb-3">
        <div ref={fitOuter} className="mx-auto flex h-full w-full max-w-6xl flex-col justify-center px-5 sm:px-6 lg:px-8">
          <div ref={fitInner} className="origin-center" style={{ transform: fitScale < 1 ? `scale(${fitScale})` : undefined }}>
          {/* Caption */}
          <div className="mx-auto w-full max-w-2xl text-center">
            <p className="font-mono text-[12px] tracking-[0.08em] text-text-muted uppercase">
              Inside the report · {String(active + 1).padStart(2, "0")}/{String(N).padStart(2, "0")}
            </p>
            <div className="mt-3 grid [@media(max-height:720px)]:mt-1.5">
              {LAYERS.map((l, i) => (
                <div
                  key={l.label}
                  aria-hidden={i !== active}
                  className={`[grid-area:1/1] transition-[opacity,transform] duration-300 ${i === active ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-2 opacity-0"}`}
                >
                  {i === active ? (
                    <h2 className="text-[28px] leading-[1.08] font-bold tracking-[-0.04em] text-text sm:text-[40px]">{l.title}</h2>
                  ) : (
                    <p className="text-[28px] leading-[1.08] font-bold tracking-[-0.04em] text-text sm:text-[40px]">{l.title}</p>
                  )}
                  <p className="mx-auto mt-2 max-w-md text-[15px] leading-relaxed text-text-muted [@media(max-height:720px)]:hidden">{l.body}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Stage */}
          <div className="relative mx-auto mt-4 w-full max-w-2xl shrink-0 overflow-hidden rounded-[28px] border border-line bg-paper [@media(max-height:720px)]:mt-3">
            <div aria-hidden className="pointer-events-none absolute inset-0 opacity-70 [background-image:radial-gradient(var(--color-line)_1px,transparent_1px)] [background-size:20px_20px]" />
            <div className="relative grid px-4 pt-6 pb-2 sm:px-8 sm:pt-8 [@media(max-height:720px)]:pt-4">
              {LAYERS.map((l, i) => (
                <ZoomLayer key={l.label} index={i} active={active} origin={l.origin}>
                  {l.content}
                </ZoomLayer>
              ))}
            </div>
            <p className="relative px-5 pb-4 text-right font-mono text-[10.5px] text-text-faint">Sample data · {YOU}</p>
          </div>

          {/* Progress rail */}
          <div className="mx-auto mt-5 grid w-full max-w-2xl grid-cols-4 gap-2 [@media(max-height:720px)]:mt-3">
            {LAYERS.map((l, i) => (
              <RailSegment key={l.label} index={i} label={l.label} active={i === active} progress={scrollYProgress} onClick={() => jump(i)} />
            ))}
          </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * One depth of the report. All depths share one grid cell, so the stage sizes itself to the tallest at any width.
 * Behind the active depth a layer has zoomed through (large, gone); ahead of it, it waits small.
 */
function ZoomLayer({ index, active, origin, children }: { index: number; active: number; origin: string; children: React.ReactNode }) {
  const state = index < active ? "past" : index === active ? "current" : "future";
  return (
    <motion.div
      className="flex items-center justify-center [grid-area:1/1]"
      style={{ transformOrigin: origin, pointerEvents: state === "current" ? "auto" : "none", willChange: "transform, opacity" }}
      initial={false}
      animate={state}
      variants={{
        past: { opacity: 0, scale: 1.9 },
        current: { opacity: 1, scale: 1 },
        future: { opacity: 0, scale: 0.86 },
      }}
      transition={{ duration: 0.7, ease: EASE }}
      aria-hidden={state !== "current"}
    >
      <div className="w-full max-w-xl">{children}</div>
    </motion.div>
  );
}

function RailSegment({ index, label, active, progress, onClick }: { index: number; label: string; active: boolean; progress: MotionValue<number>; onClick: () => void }) {
  const fill = useTransform(progress, [index / N, (index + 1) / N], [0, 1]);
  return (
    <button type="button" onClick={onClick} className="group text-left" aria-label={`Go to ${label}`}>
      <span className="block h-1 overflow-hidden rounded-full bg-line">
        <motion.span className="block h-full origin-left rounded-full bg-text" style={{ scaleX: fill }} />
      </span>
      <span className={`mt-2 block truncate font-mono text-[11px] whitespace-nowrap uppercase transition-colors ${active ? "text-text" : "text-text-faint group-hover:text-text-muted"}`}>
        {String(index + 1).padStart(2, "0")}
        <span className="hidden sm:inline"> {label}</span>
      </span>
    </button>
  );
}

/** Reduced motion: the same four layers, one after another. */
function StackedReport() {
  return (
    <section className="bg-canvas py-12 md:py-16">
      <Container>
        <div className="mx-auto max-w-2xl text-center">
          <p className="font-mono text-[12px] tracking-[0.08em] text-text-muted uppercase">Inside the report</p>
          <h2 className="mt-4 text-[32px] leading-[1.08] font-bold tracking-[-0.04em] text-text sm:text-[44px]">From the score down to the answer</h2>
        </div>
        <ol className="mx-auto mt-10 max-w-3xl space-y-6">
          {LAYERS.map((l, i) => (
            <li key={l.label} className="rounded-[24px] border border-line bg-paper p-6 sm:p-8">
              <p className="font-mono text-[11px] text-text-faint uppercase">
                {String(i + 1).padStart(2, "0")} · {l.label}
              </p>
              <h3 className="mt-2 text-[22px] font-bold tracking-[-0.03em] text-text">{l.title}</h3>
              <p className="mt-1 text-[14.5px] text-text-muted">{l.body}</p>
              <div className="mt-6">{l.content}</div>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}

/* ---------- Layer contents ---------- */

const ENGINE_SCORES: Record<MarketedEngineId, number> = { chatgpt: 72, gemini: 64, claude: 48, perplexity: 74, grok: 50 };

function ScoreLayer() {
  const r = 70;
  const c = 2 * Math.PI * r;
  return (
    <div className="flex flex-col items-center text-center">
      <div className="relative h-[176px] w-[176px]">
        <svg viewBox="0 0 176 176" className="h-full w-full -rotate-90">
          <circle cx="88" cy="88" r={r} fill="none" stroke="var(--color-line)" strokeWidth="12" />
          <circle cx="88" cy="88" r={r} fill="none" stroke={BLUE} strokeWidth="12" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - 0.62)} />
        </svg>
        <div className="absolute inset-0 grid place-items-center">
          <div>
            <p className="text-[48px] leading-none font-bold tracking-[-0.04em] text-text">62%</p>
            <p className="mt-1 font-mono text-[10.5px] text-text-faint uppercase">visibility</p>
          </div>
        </div>
      </div>
      <p className="mt-5 text-[13.5px] text-text-muted">Named in 62% of answers across 25 buyer questions</p>
      <ul className="mt-4 flex flex-wrap justify-center gap-1.5">
        {MARKETED_ENGINES.map((e) => (
          <li key={e} className="flex items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-1 text-[12px] text-text">
            <EngineLogo id={e} variant="brand" className="h-3.5 w-3.5" />
            <span className="font-mono tabular-nums">{ENGINE_SCORES[e]}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const QUESTION_ROWS: { q: string; named: number; focus?: boolean }[] = [
  { q: "Best running shoes for marathon training?", named: 4 },
  { q: "Which running brands last the longest?", named: 3 },
  { q: "Affordable shoes that don't feel cheap?", named: 4 },
  { q: "Most comfortable shoes for wide feet?", named: 1, focus: true },
  { q: "Best trail shoes for beginners?", named: 3 },
];

function QuestionsLayer() {
  return (
    <ul className="space-y-1.5">
      {QUESTION_ROWS.map((row) => (
        <li
          key={row.q}
          className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border bg-paper px-4 py-3 sm:flex-nowrap"
          style={row.focus ? { borderColor: clayTint(45), boxShadow: `0 0 0 4px ${clayTint(10)}` } : { borderColor: "var(--color-line)" }}
        >
          <span className={`w-full min-w-0 text-[13.5px] sm:w-auto sm:flex-1 sm:truncate ${row.focus ? "font-semibold text-text" : "text-text-muted"}`}>“{row.q}”</span>
          <span className="flex gap-1" aria-hidden>
            {Array.from({ length: 5 }, (_, i) => (
              <span key={i} className="h-2 w-2 rounded-full" style={i < row.named ? { backgroundColor: BLUE } : { boxShadow: "inset 0 0 0 1.5px var(--color-line)" }} />
            ))}
          </span>
          <span className="ml-auto w-[72px] shrink-0 text-right font-mono text-[11px]" style={{ color: row.focus ? CLAY : "var(--color-text-faint)" }}>
            {row.focus ? "4/5 missing" : `${row.named}/5 named`}
          </span>
        </li>
      ))}
    </ul>
  );
}

function AnswerLayer() {
  return (
    <div className="space-y-3">
      <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-text px-4 py-2.5 text-[13.5px] text-paper">Most comfortable shoes for wide feet?</div>
      <div className="rounded-2xl rounded-bl-md border border-line bg-paper p-5">
        <div className="flex items-center gap-2">
          <EngineLogo id="chatgpt" variant="brand" className="h-4 w-4" />
          <span className="text-[13px] font-medium text-text">{ENGINE_META.chatgpt.label}</span>
          <span className="ml-auto flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10.5px]" style={{ color: CLAY, backgroundColor: clayTint(12) }}>
            <Minus className="h-3 w-3" /> You&apos;re missing
          </span>
        </div>
        <p className="mt-3 text-[14px] leading-[1.7] text-text-muted">
          For wide feet, most runners are pointed to <span className="font-semibold text-text">Vello</span> for its roomy toe box
          <sup className="ml-0.5 font-mono text-[10px] text-text-faint">[1]</sup>, with <span className="font-semibold text-text">Pacer Athletics</span> wide fits close
          behind<sup className="ml-0.5 font-mono text-[10px] text-text-faint">[2]</sup>. Both come in extra-wide sizes.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-dashed border-line pt-3">
          {["runnersworld.com", "reddit.com"].map((d, i) => (
            <span key={d} className="inline-flex items-center gap-1 rounded-md border border-line px-1.5 py-0.5 font-mono text-[10.5px] text-text-muted">
              <span className="text-text-faint">[{i + 1}]</span>
              {d}
              <ExternalLink className="h-2.5 w-2.5 text-text-faint" />
            </span>
          ))}
          <span className="ml-auto text-[12px] text-text-faint">
            Not named: <span className="text-text-muted line-through">{YOU}</span>
          </span>
        </div>
      </div>
    </div>
  );
}

function FixLayer() {
  return (
    <div className="rounded-2xl border p-5 sm:p-6" style={{ borderColor: blueTint(35), backgroundColor: blueTint(5) }}>
      <div className="flex items-center gap-2">
        <span className="rounded px-1.5 py-px font-mono text-[10.5px]" style={{ color: BLUE, backgroundColor: blueTint(14) }}>
          High impact
        </span>
        <span className="font-mono text-[10.5px] text-text-faint">Next step 1 of 3</span>
      </div>
      <p className="mt-3 text-[20px] font-bold tracking-[-0.02em] text-text">Publish a wide-fit buying guide</p>
      <p className="mt-2 text-[14px] leading-relaxed text-text-muted">
        Four of five assistants name Vello for wide feet and skip you. The answers lean on runnersworld.com and reddit.com, so a guide those
        sources can point to is where to start.
      </p>
      <div className="mt-5 flex flex-wrap gap-1.5 text-[12px]">
        <span className="rounded-full border border-line bg-paper px-2.5 py-1 text-text-muted">From: “Most comfortable shoes for wide feet?”</span>
        <span className="hidden rounded-full border border-line bg-paper px-2.5 py-1 text-text-muted sm:inline">Sources: runnersworld.com, reddit.com</span>
      </div>
      <a href="#get-report" className="group mt-6 inline-flex items-center gap-1.5 text-[14px] font-semibold text-text">
        Find your own gaps
        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
      </a>
    </div>
  );
}

/**
 * Keeps a block inside its container's height at any screen size: when the block's natural height is larger
 * than the space available, it is scaled down just enough to fit (never up). A no-op on screens with room.
 */
function useFitToHeight() {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    const update = () => {
      const available = o.clientHeight;
      const natural = i.offsetHeight; // layout height, unaffected by the transform
      const next = natural > available && available > 0 ? Math.max(0.6, available / natural) : 1;
      setScale((prev) => (Math.abs(prev - next) < 0.005 ? prev : next));
    };
    update();
    // Content changes come through the observer; viewport changes (rotation, mobile address bar) through the
    // window and visual viewport, since height units can change without the observer being told.
    const ro = new ResizeObserver(update);
    ro.observe(o);
    ro.observe(i);
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    window.visualViewport?.addEventListener("resize", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
      window.visualViewport?.removeEventListener("resize", update);
    };
  }, []);

  return { outer, inner, scale };
}

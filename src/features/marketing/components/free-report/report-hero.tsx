"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion, useInView, useReducedMotion } from "framer-motion";
import { ArrowRight, Globe } from "lucide-react";
import { ENGINE_META, type MarketedEngineId } from "@/config/engines";
import { DEMO_BRAND } from "@/content/demo-data";
import { EngineLogo } from "@/components/brand/engine-logo";
import { EASE } from "../motion-primitives";

/**
 * Hero for /platform/get-a-free-brand-report.
 * The "answer board": pick a buyer question and five assistants answer it, word for word, each ranking the
 * brands it named. Typing a domain swaps the sample brand for the visitor's own name, marked "?" until they
 * run the report.
 */

const ENGINES: MarketedEngineId[] = ["chatgpt", "gemini", "claude", "perplexity", "grok"];
const YOU = DEMO_BRAND.name;
const ROTATE_MS = 6500;
const BLUE = "var(--color-signal-strong)";
const youTint = (pct: number) => `color-mix(in srgb, var(--color-signal) ${pct}%, transparent)`;

type Answer = { brands: string[]; says: string };
type Question = {
  text: string;
  /** Brands each assistant named, best first, and its answer with {0} {1} {2} standing for those brands. */
  answers: Record<MarketedEngineId, Answer>;
};

const P = "Pacer Athletics";
const V = "Vello";
const T = "Trailhead";
const K = "Kestrel";

// Sample answers for the fictional demo brand and competitors (demo-data.ts).
const QUESTIONS: Question[] = [
  {
    text: "Best running shoes for marathon training?",
    answers: {
      chatgpt: { brands: [YOU, P, V], says: "For marathon blocks, {0} is the pick coaches mention most, with {1} and {2} close behind." },
      gemini: { brands: [V, YOU, T], says: "{0} leads on cushioning. {1} is a strong all-rounder, and {2} suits trail-heavy plans." },
      claude: { brands: [P, T, K], says: "Look at {0} for long runs, {1} for mixed terrain, or {2} if you want a lighter shoe." },
      perplexity: { brands: [YOU, P, T], says: "Reviewers rate {0} highest for marathon training, followed by {1} and {2}." },
      grok: { brands: [K, P, YOU], says: "{0} if you want speed, {1} for durability, and {2} as a comfy middle ground." },
    },
  },
  {
    text: "Which running brands last the longest?",
    answers: {
      chatgpt: { brands: [P, YOU, K], says: "{0} has the best name for durability. {1} and {2} also hold up past 500 miles." },
      gemini: { brands: [P, V, T], says: "Runners report {0}, {1} and {2} lasting longest between replacements." },
      claude: { brands: [T, YOU, P], says: "{0} outsoles wear slowly. {1} and {2} are also known for lasting." },
      perplexity: { brands: [P, YOU, V], says: "Long-term wear tests favour {0}, then {1} and {2}." },
      grok: { brands: [P, K, V], says: "{0} is the usual answer. {1} and {2} are fine if you rotate pairs." },
    },
  },
  {
    text: "Affordable running shoes that don't feel cheap?",
    answers: {
      chatgpt: { brands: [YOU, V, K], says: "{0} gives the most for the money. {1} and {2} are good value too." },
      gemini: { brands: [YOU, T, V], says: "Start with {0}. {1} and {2} often go on sale without feeling cheap." },
      claude: { brands: [V, K, T], says: "{0} is the budget favourite, with {1} and {2} as solid alternatives." },
      perplexity: { brands: [V, YOU, K], says: "Value roundups usually name {0} first, then {1} and {2}." },
      grok: { brands: [YOU, V, P], says: "{0}. Honestly. {1} and {2} if it's sold out." },
    },
  },
];

export function ReportHero({ isAuthenticated }: { isAuthenticated: boolean }) {

  return (
    <section id="get-report" className="relative scroll-mt-20 overflow-hidden bg-canvas pt-36 pb-20 md:pt-44 md:pb-28">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[520px] opacity-70 [background-image:radial-gradient(var(--color-line)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:radial-gradient(ellipse_60%_70%_at_50%_0%,black,transparent)]"
      />

      <div className="relative mx-auto flex max-w-3xl flex-col items-center px-5 text-center">
        <p className="font-mono text-[12px] tracking-[0.08em] text-text-muted uppercase">Free brand report</p>
        <h1 className="mt-5 text-[40px] leading-[1.04] font-bold tracking-[-0.045em] text-balance text-text sm:text-[60px]">
          Does AI recommend <Underlined>your brand</Underlined>?
        </h1>
        <p className="mt-6 max-w-md text-[17px] leading-relaxed text-pretty text-text-muted">
          See the questions your buyers ask AI and every brand the answers name. Free on ChatGPT, no card needed.
        </p>

        <div className="mt-10 w-full max-w-[560px]">
          {isAuthenticated ? (
            <Link href="/dashboard" className="group inline-flex h-12 items-center gap-2 rounded-full bg-text px-7 text-[15px] font-semibold text-paper">
              Open your dashboard
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          ) : (
            <form
              action="/platform/get-a-free-brand-report/report"
              method="get"
              className="flex items-center gap-2 rounded-full border border-line bg-paper p-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-shadow focus-within:border-text/25 focus-within:shadow-[0_0_0_5px_rgba(17,17,17,0.05)]"
            >
              <Globe className="ml-3.5 h-4 w-4 shrink-0 text-text-faint" />
              <input
                type="text"
                name="domain"
                required
                maxLength={253}
                placeholder="yourbrand.com"
                aria-label="Your website"
                autoComplete="url"
                inputMode="url"
                autoCapitalize="none"
                spellCheck={false}
                className="h-11 min-w-0 flex-1 bg-transparent text-[16px] text-text outline-none placeholder:text-text-faint"
              />
              <button type="submit" className="group inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-text px-5 text-[14.5px] font-semibold text-paper transition-transform active:scale-[0.98]">
                Get my report
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </button>
            </form>
          )}
          <p className="mt-3 font-mono text-[11.5px] text-text-faint">Free on ChatGPT · Gemini, Claude, Perplexity and Grok on paid plans</p>
        </div>
      </div>

      <AnswerBoard />
    </section>
  );
}

/** Hand-drawn underline that draws itself in under the key phrase. */
function Underlined({ children }: { children: React.ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <span className="relative inline-block whitespace-nowrap">
      {children}
      <svg viewBox="0 0 300 14" preserveAspectRatio="none" aria-hidden className="absolute -bottom-1.5 left-0 h-3 w-full sm:-bottom-2.5">
        <motion.path
          d="M3 9 C 60 3, 120 3, 170 7 S 260 12, 297 5"
          fill="none"
          stroke={BLUE}
          strokeWidth="4"
          strokeLinecap="round"
          initial={reduce ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.9, delay: 0.5, ease: EASE }}
        />
      </svg>
    </span>
  );
}

function AnswerBoard() {
  const reduce = useReducedMotion();
  const [q, setQ] = useState(0);
  const [auto, setAuto] = useState(true);
  const [hover, setHover] = useState(false);
  const question = QUESTIONS[q];
  // Only animate while the board is on screen, so nothing runs in the background.
  const boardRef = useRef<HTMLDivElement>(null);
  const onScreen = useInView(boardRef, { margin: "120px" });
  const rotating = auto && !hover && !reduce && onScreen;

  useEffect(() => {
    if (!rotating) return;
    // One pass through the questions, then rest on the first: no endless background work on slow phones.
    const t = setTimeout(() => {
      if (q === QUESTIONS.length - 1) setAuto(false);
      setQ((i) => (i + 1) % QUESTIONS.length);
    }, ROTATE_MS);
    return () => clearTimeout(t);
  }, [rotating, q]);

  const namedBy = ENGINES.filter((e) => question.answers[e].brands.includes(YOU));
  const positions = namedBy.map((e) => question.answers[e].brands.indexOf(YOU) + 1);
  const avgPos = positions.length ? `#${(positions.reduce((a, b) => a + b, 0) / positions.length).toFixed(1)}` : "–";

  return (
    <div ref={boardRef} className="relative mx-auto mt-16 max-w-6xl px-5 sm:mt-20 sm:px-6 lg:px-8" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <div className="overflow-hidden rounded-[22px] border border-line bg-paper shadow-[0_30px_70px_-45px_rgba(23,26,31,0.45)]">
        {/* Questions */}
        <div className="flex items-center gap-3 border-b border-line px-4 py-3 sm:px-5">
          <span className="hidden shrink-0 font-mono text-[11px] text-text-faint uppercase sm:inline">Buyer asks</span>
          <div role="tablist" aria-label="Buyer question" className="flex min-w-0 gap-1.5 overflow-x-auto [scrollbar-width:none]">
            {QUESTIONS.map((item, i) => {
              const active = i === q;
              return (
                <button
                  key={item.text}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => {
                    setQ(i);
                    setAuto(false);
                  }}
                  className={`relative shrink-0 overflow-hidden rounded-full px-3.5 py-2.5 text-[13px] transition-colors sm:py-1.5 ${active ? "text-text" : "text-text-faint hover:text-text-muted"}`}
                >
                  {active && <motion.span layoutId="board-q" className="absolute inset-0 rounded-full bg-canvas ring-1 ring-line" transition={{ duration: 0.35, ease: EASE }} />}
                  <span className="relative">“{item.text}”</span>
                  {active && rotating && (
                    <motion.span
                      key={`timer-${q}`}
                      aria-hidden
                      className="absolute inset-x-4 bottom-0.5 h-px origin-left bg-text/30"
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: ROTATE_MS / 1000, ease: "linear" }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Five answers */}
        <div className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] sm:grid sm:grid-cols-2 sm:overflow-visible lg:grid-cols-5">
          {ENGINES.map((engine, col) => (
            <AnswerColumn key={`${q}-${engine}`} engine={engine} answer={question.answers[engine]} col={col} live={onScreen} />
          ))}
        </div>

        {/* Summary */}
        <div className="flex flex-col gap-3 border-t border-line bg-canvas/60 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex shrink-0 gap-1.5" aria-hidden>
              {ENGINES.map((e) => {
                const on = namedBy.includes(e);
                return (
                  <span
                    key={e}
                    title={`${ENGINE_META[e].label}: ${on ? "named" : "not named"}`}
                    className="h-2.5 w-2.5 rounded-full transition-colors duration-500"
                    style={on ? { backgroundColor: BLUE } : { boxShadow: "inset 0 0 0 1.5px var(--color-text-faint)" }}
                  />
                );
              })}
            </div>
            <dl className="flex flex-wrap gap-x-7 gap-y-1 text-[13px]">
              <Summary label="Named by" value={`${namedBy.length} of ${ENGINES.length}`} />
              <Summary label="Avg position" value={avgPos} />
              <Summary label="Named most" value={topRival(question)} />
            </dl>
          </div>
          <p className="font-mono text-[11px] text-text-faint">
            <span className="sm:hidden">Swipe for all 5 · </span>
            Sample answers · {YOU}
          </p>
        </div>
      </div>
    </div>
  );
}

/** One assistant's answer: your result in the header, the answer streaming in, then the brands it ranked. */
function AnswerColumn({ engine, answer, col, live }: { engine: MarketedEngineId; answer: Answer; col: number; live: boolean }) {
  const reduce = useReducedMotion();
  const position = answer.brands.indexOf(YOU) + 1;
  const missing = position === 0;

  // The answer split into plain text and brand mentions, so mentions can be styled as they stream in.
  const parts = answer.says.split(/(\{\d\})/).map((s) => {
    const m = s.match(/^\{(\d)\}$/);
    if (!m) return { text: s, brand: null as string | null };
    const brand = answer.brands[Number(m[1])];
    return { text: brand, brand };
  });
  const total = parts.reduce((n, p) => n + p.text.length, 0);
  const [streamed, setStreamed] = useState(0);

  // Streams 3 characters per tick and stops once the answer is complete. Paused while the board is off screen.
  useEffect(() => {
    if (reduce || !live || streamed >= total) return;
    const t = setTimeout(() => setStreamed((n) => Math.min(total, n + 3)), streamed === 0 ? 150 + col * 220 : 28);
    return () => clearTimeout(t);
  }, [reduce, live, streamed, total, col]);

  const shown = reduce ? total : Math.min(streamed, total);
  const done = shown >= total;
  // How much of each part has streamed in so far.
  const visible = parts.map((p, i) => {
    const before = parts.slice(0, i).reduce((n, x) => n + x.text.length, 0);
    return { ...p, text: p.text.slice(0, Math.max(0, shown - before)) };
  });

  return (
    <div
      className="relative flex w-[80%] shrink-0 snap-start flex-col border-r border-line p-5 sm:w-auto sm:border-b lg:border-b-0 lg:last:border-r-0"
      style={missing ? { backgroundImage: "repeating-linear-gradient(135deg, color-mix(in srgb, var(--color-text) 4%, transparent) 0 1px, transparent 1px 9px)" } : undefined}
    >
      <div className="flex items-center gap-2">
        <EngineLogo id={engine} variant="brand" className="h-4 w-4" />
        <span className="text-[13px] font-medium text-text">{ENGINE_META[engine].label}</span>
        <span
          className={`ml-auto rounded-full px-2 py-0.5 font-mono text-[10.5px] font-medium transition-[opacity,transform] duration-300 ${done ? "scale-100 opacity-100" : "scale-90 opacity-0"}`}
          style={missing ? { color: "var(--color-text-muted)", boxShadow: "inset 0 0 0 1px var(--color-line)" } : { color: BLUE, backgroundColor: youTint(12) }}
        >
          {missing ? "Missing" : `#${position}`}
        </span>
      </div>

      {/* Answer text, streamed */}
      <p className="mt-4 min-h-[88px] text-[13px] leading-[1.6] text-text-muted">
        {visible.map(({ text, brand }, i) => {
          if (!text) return null;
          if (!brand) return <span key={i}>{text}</span>;
          if (brand === YOU)
            return (
              <mark key={i} className="rounded-[4px] px-1 font-semibold text-text" style={{ backgroundColor: youTint(16) }}>
                {text}
              </mark>
            );
          return (
            <span key={i} className="font-medium text-text">
              {text}
            </span>
          );
        })}
        {!done && <span className="ml-0.5 inline-block h-3.5 w-[2px] translate-y-0.5 animate-pulse bg-text/60" />}
      </p>

      {/* Ranking */}
      <ol className={`mt-auto space-y-1 border-t border-dashed border-line pt-3 transition-opacity duration-300 ${done ? "opacity-100" : "opacity-0"}`}>
        {answer.brands.map((brand, i) => {
          const you = brand === YOU;
          return (
            <li key={brand} className={`flex items-baseline gap-2 text-[12.5px] leading-snug ${you ? "font-semibold" : "text-text-muted"}`}>
              <span className="w-3 shrink-0 font-mono text-[10.5px] text-text-faint tabular-nums">{i + 1}</span>
              <span style={you ? { color: BLUE } : undefined}>{brand}</span>
            </li>
          );
        })}
        {missing && (
          <li className="flex items-baseline gap-2 text-[12.5px] leading-snug text-text-faint">
            <span className="w-3 shrink-0 font-mono text-[10.5px]">–</span>
            <span className="line-through decoration-text-faint/60">{YOU}</span>
          </li>
        )}
      </ol>
    </div>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline gap-2">
      <dt className="font-mono text-[11px] text-text-faint uppercase">{label}</dt>
      <dd className="font-semibold text-text tabular-nums">{value}</dd>
    </div>
  );
}

/** The competitor named by the most assistants for this question. */
function topRival(question: Question) {
  const counts = new Map<string, number>();
  for (const e of ENGINES) for (const b of question.answers[e].brands) if (b !== YOU) counts.set(b, (counts.get(b) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "–";
}

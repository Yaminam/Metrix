"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion, useSpring } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { ENGINE_META, MARKETED_ENGINES, type MarketedEngineId } from "@/config/engines";
import { DEMO_BRAND } from "@/content/demo-data";
import { EngineLogo } from "@/components/brand/engine-logo";
import { Container } from "../landing-ui";
import { EASE } from "../motion-primitives";

/**
 * "Where you sit in the answers" for /platform/get-a-free-brand-report. Tablet and up: a rank chart, one line per
 * brand across the five assistants, beside a readout for the selected brand. Phones: the same data as a live
 * ranking. Pick an assistant with the tabs (or a chart column); pick a brand by hovering or tapping it. All values
 * are sample data for the fictional demo brand.
 */

type Tab = "all" | MarketedEngineId;
const TABS: Tab[] = ["all", ...MARKETED_ENGINES];
const AUTOPLAY_MS = 4200;
const BLUE = "var(--color-signal-strong)";
const blueTint = (pct: number) => `color-mix(in srgb, var(--color-signal) ${pct}%, transparent)`;

const YOU = DEMO_BRAND.name;
type Brand = { name: string; you?: boolean; base: { vis: number; pos: number } };
const BRANDS: Brand[] = [
  { name: YOU, you: true, base: { vis: 62, pos: 1.6 } },
  { name: "Pacer Athletics", base: { vis: 66, pos: 1.4 } },
  { name: "Vello", base: { vis: 41, pos: 2.4 } },
  { name: "Trailhead", base: { vis: 38, pos: 2.7 } },
  { name: "Kestrel", base: { vis: 30, pos: 3.1 } },
];

// How each assistant shifts each brand from the all-assistant picture: [visibility points, rank].
const ADJUST: Record<MarketedEngineId, [number, number][]> = {
  chatgpt: [[10, -0.1], [4, 0], [-3, 0.2], [-6, 0.3], [2, -0.2]],
  gemini: [[2, 0.5], [-8, 0.4], [30, -1.2], [4, 0], [-5, 0.3]],
  claude: [[-14, 1], [-2, 0.1], [-6, 0.2], [25, -1.4], [2, -0.1]],
  perplexity: [[12, -0.2], [3, 0.1], [-5, 0.1], [6, -0.3], [-4, 0.2]],
  grok: [[-12, 0.7], [-6, 0.3], [2, 0], [-4, 0.2], [28, -1.6]],
};

type Metrics = { vis: number; pos: number; sov: number };

function metricsFor(tab: Tab): Metrics[] {
  const raw = BRANDS.map((b, i) => {
    const [dv, dp] = tab === "all" ? [0, 0] : ADJUST[tab][i];
    return { vis: Math.max(5, Math.min(95, b.base.vis + dv)), pos: Math.max(1, Math.round((b.base.pos + dp) * 10) / 10) };
  });
  const total = raw.reduce((n, r) => n + r.vis, 0);
  // Share of voice across these brands, leaving 10% for brands outside the sample.
  return raw.map((r) => ({ ...r, sov: Math.round((r.vis / total) * 90) }));
}

const SOURCES: { domain: string; cites: string[] }[] = [
  { domain: "consumerreports.org", cites: ["Pacer Athletics", YOU, "Vello"] },
  { domain: "runnersworld.com", cites: [YOU, "Kestrel", "Pacer Athletics"] },
  { domain: "northwindrunning.com", cites: [YOU] },
  { domain: "reddit.com", cites: ["Vello", "Trailhead", YOU] },
  { domain: "gearjunkie.com", cites: ["Trailhead", "Kestrel"] },
];


export function ReportOrbit() {
  const reduce = useReducedMotion();
  const [tab, setTab] = useState<Tab>("all");
  const [selected, setSelected] = useState(0);
  const [auto, setAuto] = useState(true);
  const [hover, setHover] = useState(false);
  // Nothing animates while the section is off screen.
  const sectionRef = useRef<HTMLElement>(null);
  const onScreen = useInView(sectionRef, { margin: "120px" });
  const playing = auto && !hover && !reduce && onScreen;

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => setTab((cur) => TABS[(TABS.indexOf(cur) + 1) % TABS.length]), AUTOPLAY_MS);
    return () => clearTimeout(t);
  }, [playing, tab]);

  const pick = (t: Tab) => {
    setTab(t);
    setAuto(false);
  };

  const metrics = metricsFor(tab);
  const brand = BRANDS[selected];
  const m = metrics[selected];
  const rankOrder = [...metrics.map((x, i) => ({ ...x, i }))].sort((a, b) => a.pos - b.pos);
  const place = rankOrder.findIndex((x) => x.i === selected) + 1;
  const citedBy = SOURCES.filter((s) => s.cites.includes(brand.name));
  const perEngine = MARKETED_ENGINES.map((e) => ({ e, vis: metricsFor(e)[selected].vis }));

  return (
    <section ref={sectionRef} className="bg-canvas py-12 md:py-16">
      <Container>
        <div className="mx-auto max-w-2xl text-center">
          <p className="font-mono text-[12px] tracking-[0.08em] text-text-muted uppercase">Your report, at a glance</p>
          <h2 className="mt-4 text-[32px] leading-[1.08] font-bold tracking-[-0.04em] text-balance text-text sm:text-[44px]">Where you sit in the answers</h2>
          <p className="mt-4 text-[15.5px] leading-relaxed text-text-muted">
            How often each assistant names you, against the brands you compete with. Pick an assistant to re-run the race.
          </p>
        </div>

        {/* Assistant tabs */}
        <div className="mt-8 flex justify-center">
          <div role="tablist" aria-label="AI assistant" className="flex max-w-full gap-1 overflow-x-auto rounded-full border border-line bg-paper p-1 [scrollbar-width:none]">
            {TABS.map((id) => {
              const active = id === tab;
              return (
                <button
                  key={id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => pick(id)}
                  className={`relative inline-flex h-10 shrink-0 items-center gap-2 overflow-hidden rounded-full px-3.5 sm:h-9 text-[13px] font-medium transition-colors ${active ? "text-paper" : "text-text-muted hover:text-text"}`}
                >
                  {active && <motion.span layoutId="orbit-tab" className="absolute inset-0 rounded-full bg-text" transition={{ duration: 0.35, ease: EASE }} />}
                  <span className="relative flex items-center gap-2">
                    {id === "all" ? "All assistants" : (
                      <>
                        <EngineLogo id={id} className="h-4 w-4" />
                        {ENGINE_META[id].label}
                      </>
                    )}
                  </span>
                  {active && playing && (
                    <motion.span key={`p-${tab}`} className="absolute right-3 bottom-1 left-3 h-[2px] origin-left rounded-full bg-paper/50" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: AUTOPLAY_MS / 1000, ease: "linear" }} />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div
          className="mx-auto mt-8 grid max-w-6xl overflow-hidden rounded-[28px] border border-line bg-paper lg:grid-cols-[1.35fr_1fr]"
          onMouseEnter={() => setHover(true)}
          onMouseLeave={() => setHover(false)}
        >
          {/* The race: every screen size */}
          <div className="relative flex flex-col justify-center border-b border-line p-5 sm:p-7 lg:border-r lg:border-b-0">
            <RaceTrack metrics={metrics} tab={tab} selected={selected} onSelect={setSelected} running={onScreen || !!reduce} reduce={!!reduce} />
            <p className="mt-4 text-center font-mono text-[10.5px] text-text-faint">Sample data · {YOU}</p>
          </div>

          {/* Readout for the selected brand (tablet and up) */}
          <div className="hidden flex-col p-6 sm:flex sm:p-8">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: brand.you ? BLUE : "var(--color-text-faint)" }} />
              <AnimatePresence mode="wait" initial={false}>
                <motion.h3 key={brand.name} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }} className="text-[22px] font-bold tracking-[-0.03em] text-text">
                  {brand.name}
                </motion.h3>
              </AnimatePresence>
              {brand.you && (
                <span className="rounded px-1.5 font-mono text-[10.5px]" style={{ color: BLUE, backgroundColor: blueTint(12) }}>
                  you
                </span>
              )}
            </div>
            <p className="mt-1 text-[13px] text-text-muted">
              {tab === "all" ? "Across all assistants" : `On ${ENGINE_META[tab].label}`} · {place === 1 ? "ranked first of the brands named" : `#${place} of ${BRANDS.length} brands`}
            </p>

            <dl className="mt-6 grid grid-cols-3 gap-3">
              {[
                { l: "Visibility", v: `${m.vis}%` },
                { l: "Avg position", v: `#${m.pos.toFixed(1)}` },
                { l: "Share of voice", v: `${m.sov}%` },
              ].map((x) => (
                <div key={x.l} className="rounded-xl border border-line bg-canvas/50 px-3 py-3">
                  <dd className="text-[22px] leading-none font-bold tracking-[-0.03em] text-text tabular-nums">{x.v}</dd>
                  <dt className="mt-1.5 font-mono text-[10.5px] text-text-faint uppercase">{x.l}</dt>
                </div>
              ))}
            </dl>

            <p className="mt-7 font-mono text-[11px] text-text-faint uppercase">Visibility by assistant</p>
            <ul className="mt-3 space-y-2">
              {perEngine.map(({ e, vis }) => {
                const active = tab === e;
                return (
                  <li key={e}>
                    <button type="button" onClick={() => pick(e)} className={`flex w-full items-center gap-3 rounded-lg px-1.5 py-1 text-left text-[12.5px] transition-colors hover:bg-canvas ${active ? "bg-canvas" : ""}`}>
                      <EngineLogo id={e} variant="brand" className="h-3.5 w-3.5 shrink-0" />
                      <span className="w-[74px] shrink-0 text-text-muted">{ENGINE_META[e].label}</span>
                      <span className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-line/70">
                        <motion.span className="absolute inset-y-0 left-0 rounded-full" style={{ backgroundColor: brand.you ? BLUE : "var(--color-text-muted)" }} animate={{ width: `${vis}%` }} transition={{ duration: 0.5, ease: EASE }} />
                      </span>
                      <span className="w-9 shrink-0 text-right font-mono text-[11.5px] text-text tabular-nums">{vis}%</span>
                    </button>
                  </li>
                );
              })}
            </ul>

            <p className="mt-7 font-mono text-[11px] text-text-faint uppercase">Cited via</p>
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {citedBy.map((s) => (
                <li key={s.domain} className="rounded-md border border-line px-2 py-1 font-mono text-[11px] text-text-muted">
                  {s.domain}
                </li>
              ))}
            </ul>

            <a href="#get-report" className="group mt-8 inline-flex items-center gap-1.5 self-start text-[14px] font-semibold text-text lg:mt-auto lg:pt-8">
              See where your brand sits
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </a>
          </div>
        </div>
      </Container>
    </section>
  );
}

const PLACE = ["1st", "2nd", "3rd", "4th", "5th"];

/**
 * The race: one lane per brand, each runner racing out to its visibility for the chosen assistant. Lanes stay
 * put so the motion reads as a race; a place chip shows who finished where. Switching assistant re-runs it.
 */
function RaceTrack({ metrics, tab, selected, onSelect, running, reduce }: { metrics: Metrics[]; tab: Tab; selected: number; onSelect: (i: number) => void; running: boolean; reduce: boolean }) {
  const order = metrics.map((m, i) => ({ i, vis: m.vis })).sort((a, b) => b.vis - a.vis);
  const placeOf = (i: number) => order.findIndex((x) => x.i === i);
  const youIndex = BRANDS.findIndex((b) => b.you);
  const you = metrics[youIndex].vis;
  const leader = order[0];
  const bestRival = order.find((x) => x.i !== youIndex)!;
  const takeaway =
    leader.i === youIndex
      ? `You lead ${BRANDS[bestRival.i].name} by ${you - bestRival.vis} pts`
      : `${leader.vis - you} pts behind ${BRANDS[leader.i].name}`;

  return (
    <div className="w-full">
      {/* Scale */}
      <div className="relative mx-6 hidden h-5 sm:mr-[68px] sm:ml-[164px] sm:block">
        {[0, 25, 50, 75, 100].map((v) => (
          <span key={v} className="absolute -translate-x-1/2 font-mono text-[10px] text-text-faint" style={{ left: `${v}%` }}>
            {v}%
          </span>
        ))}
      </div>

      <ol className="space-y-1.5">
        {BRANDS.map((b, i) => {
          const vis = metrics[i].vis;
          const place = placeOf(i);
          const isSel = i === selected;
          const shown = running ? vis : 0;
          const delay = reduce ? 0 : 0.08 * i;
          const motionT = reduce ? { duration: 0 } : { type: "spring" as const, stiffness: 60, damping: 14, delay };
          return (
            <li key={b.name}>
              <button
                type="button"
                onMouseEnter={() => onSelect(i)}
                onFocus={() => onSelect(i)}
                onClick={() => onSelect(i)}
                className={`grid w-full grid-cols-[1fr_auto] items-center gap-x-3 rounded-2xl px-2 py-1.5 text-left transition-colors sm:flex ${isSel ? "bg-canvas" : "hover:bg-canvas/60"}`}
              >
                <span
                  className={`min-w-0 truncate text-[14px] sm:w-[140px] sm:shrink-0 ${b.you ? "font-semibold" : "text-text-muted"}`}
                  style={b.you ? { color: BLUE } : undefined}
                >
                  {b.name}
                </span>

                {/* Lane */}
                <span className="relative order-last col-span-2 h-10 sm:order-none sm:col-span-1 sm:flex-1">
                  <span className="absolute inset-x-0 top-1/2 h-[6px] -translate-y-1/2 rounded-full bg-line/70" />
                  {[25, 50, 75].map((v) => (
                    <span key={v} className="absolute top-1.5 bottom-1.5 w-px bg-line" style={{ left: `${v}%` }} />
                  ))}
                  {/* Finish line */}
                  <span className="absolute top-1 right-0 bottom-1 w-[3px] rounded-full opacity-30 [background:repeating-linear-gradient(to_bottom,var(--color-text)_0_3px,transparent_3px_6px)]" />
                  {/* Trail */}
                  <motion.span
                    key={`trail-${tab}`}
                    className="absolute top-1/2 left-0 h-[6px] -translate-y-1/2 rounded-full"
                    style={{ backgroundColor: b.you ? blueTint(55) : "color-mix(in srgb, var(--color-text) 20%, transparent)" }}
                    initial={{ width: "0%" }}
                    animate={{ width: `${shown}%` }}
                    transition={motionT}
                  />
                  {/* Runner */}
                  <motion.span
                    key={`runner-${tab}`}
                    className="absolute top-1/2 grid h-8 w-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full text-[12px] font-bold"
                    style={
                      b.you
                        ? { backgroundColor: BLUE, color: "white", boxShadow: `0 0 0 5px ${blueTint(18)}, 0 6px 16px -6px ${blueTint(80)}` }
                        : { backgroundColor: "var(--color-paper)", color: "var(--color-text-muted)", boxShadow: `inset 0 0 0 1.5px ${isSel ? "var(--color-text)" : "var(--color-text-faint)"}` }
                    }
                    initial={{ left: "0%" }}
                    animate={{ left: `${shown}%` }}
                    transition={motionT}
                  >
                    {b.name[0]}
                  </motion.span>
                </span>

                {/* Result */}
                <span className="flex shrink-0 items-baseline gap-2 leading-tight sm:w-12 sm:flex-col sm:items-end sm:gap-0">
                  <span className="font-mono text-[14px] font-semibold tabular-nums" style={{ color: b.you ? BLUE : "var(--color-text)" }}>
                    <Ticker key={`t-${tab}`} value={shown} delay={delay} />%
                  </span>
                  <span className={`font-mono text-[10px] ${place === 0 ? "font-semibold text-text" : "text-text-faint"}`}>{PLACE[place]}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <AnimatePresence mode="wait" initial={false}>
        <motion.p
          key={`${tab}-${takeaway}`}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.25, delay: reduce ? 0 : 0.7 }}
          className="mt-5 text-center text-[14px] text-text-muted"
        >
          <span className="mr-2 inline-block h-2 w-2 rounded-full align-middle" style={{ backgroundColor: BLUE }} />
          {tab === "all" ? "Across all assistants" : `On ${ENGINE_META[tab].label}`}: <span className="font-semibold text-text">{takeaway}</span>
        </motion.p>
      </AnimatePresence>
    </div>
  );
}

/** Whole number that counts up from 0 to `value` with a spring, after `delay` seconds. Remount it to restart. */
function Ticker({ value, delay = 0 }: { value: number; delay?: number }) {
  const [shown, setShown] = useState(0);
  const spring = useSpring(0, { stiffness: 60, damping: 14 });
  useEffect(() => {
    const t = setTimeout(() => spring.set(value), delay * 1000);
    return () => clearTimeout(t);
  }, [spring, value, delay]);
  useEffect(() => spring.on("change", (v) => setShown(Math.round(v))), [spring]);
  return <>{shown}</>;
}

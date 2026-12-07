"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import {
  ArrowRight,
  Building2,
  Check,
  ChevronDown,
  Globe2,
  Link2,
  LoaderCircle,
  MessageSquare,
  Minus,
  Radar,
  Sparkles,
  UserCheck,
  X,
} from "lucide-react";
import { createOrg } from "@/app/(workspace)/dashboard/actions";
import { EngineLogo } from "@/components/brand/engine-logo";
import { EntityAvatar } from "@/components/ui/entity-avatar";
import {
  DEMO_BRAND,
  DEMO_CITATIONS,
  DEMO_COMPETITORS,
  DEMO_ENGINES,
  DEMO_PROMPTS,
  DEMO_SOV,
  DEMO_TREND_ALL,
} from "@/content/demo-data";
import { LANDING_FAQ } from "@/content/landing-faq";
import { DecodeText, type SceneMeta } from "@/features/dashboard/components/studio-scenes";
import { DeckStage, type DeckControl } from "@/features/dashboard/components/studio-deck";
import { ENGINE_META, MARKETED_ENGINES, type EngineId } from "@/config/engines";

const BRAND_GRADIENT = `linear-gradient(100deg, ${ENGINE_META.gemini.colorVar}, ${ENGINE_META.chatgpt.colorVar} 55%, ${ENGINE_META.grok.colorVar})`;

function Eyebrow({ children, accent }: { children: React.ReactNode; accent?: string }) {
  return (
    <span
      className="inline-flex items-center gap-2 rounded-full border border-line bg-paper px-3 py-1 text-[11px] font-semibold tracking-[0.14em] text-text-muted uppercase shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: accent ?? "var(--color-chart-positive)" }} />
      {children}
    </span>
  );
}

function SectionHead({ eyebrow, title, body, accent }: { eyebrow: string; title: React.ReactNode; body?: string; accent?: string }) {
  return (
    <div className="max-w-2xl">
      <Eyebrow accent={accent}>{eyebrow}</Eyebrow>
      <h2 className="font-display mt-3 text-[26px] leading-[1.1] font-bold tracking-[-0.03em] text-balance text-text sm:text-[32px]">
        {typeof title === "string" ? <DecodeText text={title} /> : title}
      </h2>
      {body && <p className="mt-2.5 text-[15px] leading-relaxed text-pretty text-text-muted">{body}</p>}
    </div>
  );
}

function SampleTag() {
  return (
    <span className="rounded-full border border-dashed border-line px-2 py-0.5 text-[11px] font-medium text-text-faint">
      Sample data · fictional brand
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* 1. Hero: real create form + anatomy of an AI answer                */
/* ------------------------------------------------------------------ */

const NAME_EXAMPLES = ["Northwind Running", "Acme Analytics", "Blue Harbor Coffee", "Client: Lumen Studio"];

const JOURNEY = ["Account", "Workspace", "Brand", "Questions", "First check"] as const;

function firstNameOf(email: string) {
  const part = (email.split("@")[0] ?? "").split(/[._\-+0-9]+/)[0] ?? "";
  return part ? part[0].toUpperCase() + part.slice(1) : "there";
}

function CreateSubmit({ ready }: { ready: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={!ready || pending}
      className={`group/btn inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-semibold transition-[transform,background-color,color,box-shadow] active:scale-[0.98] disabled:cursor-not-allowed ${
        ready || pending ? "bg-text text-paper shadow-[0_14px_30px_-14px_rgba(23,26,31,0.75)]" : "bg-transparent text-text-muted ring-1 ring-line ring-inset"
      }`}
    >
      {pending ? (
        <>
          <LoaderCircle className="h-4 w-4 animate-spin" />
          Creating…
        </>
      ) : (
        <>
          Create workspace
          <ArrowRight className="h-4 w-4 transition-transform group-hover/btn:translate-x-0.5" />
        </>
      )}
    </button>
  );
}

/** Onboarding track: the account is done, the workspace is the live step. */
function JourneyTrack({ ready }: { ready: boolean }) {
  return (
    <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-2">
      {JOURNEY.map((step, i) => {
        const done = i === 0 || (i === 1 && ready);
        const current = i === 1;
        return (
          <li key={step} className="flex items-center gap-1.5">
            <span
              className={`inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-medium transition-colors duration-300 ${
                done
                  ? "bg-chart-positive/12 text-chart-positive"
                  : current
                    ? "bg-text text-paper"
                    : "border border-line text-text-faint"
              }`}
            >
              {done ? (
                <Check className="h-3.5 w-3.5" strokeWidth={3} />
              ) : current ? (
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute h-full w-full animate-ping rounded-full bg-paper opacity-60" />
                  <span className="relative h-1.5 w-1.5 rounded-full bg-paper" />
                </span>
              ) : (
                <span className="font-mono text-[11px]">{i + 1}</span>
              )}
              {step}
            </span>
            {i < JOURNEY.length - 1 && <span aria-hidden className={`h-px w-3 ${i === 0 ? "bg-chart-positive/50" : "bg-line"}`} />}
          </li>
        );
      })}
    </ol>
  );
}

/** Preview of the user's own (still empty) dashboard, filled live from the name. */
function WorkspacePreview({ name }: { name: string }) {
  const ready = name.length >= 2;
  const nav = ["Overview", "Prompts", "Competitors", "Citations", "Reports"];

  return (
    <div className="relative overflow-hidden rounded-[22px] border border-line bg-paper shadow-[0_40px_80px_-40px_rgba(23,26,31,0.45),0_8px_24px_-16px_rgba(23,26,31,0.25)]">
      <div className="flex items-center gap-2 border-b border-line bg-canvas/70 px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-line" />
        <span className="h-2.5 w-2.5 rounded-full bg-line" />
        <span className="h-2.5 w-2.5 rounded-full bg-line" />
        <span className="mx-auto text-[12px] font-medium text-text-muted">Your workspace · preview</span>
      </div>

      <div className="grid min-h-[380px] grid-cols-1 sm:grid-cols-[150px_minmax(0,1fr)]">
        {/* Sidebar */}
        <aside className="hidden border-r border-line bg-canvas/50 p-3 sm:block">
          <div className="flex items-center gap-2 rounded-xl bg-paper p-2 ring-1 ring-line">
            {ready ? (
              <EntityAvatar key={name[0]} name={name} size="sm" className="animate-in duration-300 zoom-in-75" />
            ) : (
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px] border border-dashed border-line text-text-faint">
                <Building2 className="h-3.5 w-3.5" />
              </span>
            )}
            <span className={`min-w-0 truncate text-[12.5px] font-semibold ${ready ? "text-text" : "text-text-faint"}`}>{ready ? name : "Untitled"}</span>
          </div>
          <ul className="mt-3 space-y-0.5">
            {nav.map((item, i) => (
              <li
                key={item}
                className={`rounded-lg px-2.5 py-1.5 text-[12.5px] ${i === 0 ? "bg-paper font-medium text-text ring-1 ring-line" : "text-text-faint"}`}
              >
                {item}
              </li>
            ))}
          </ul>
        </aside>

        {/* Main */}
        <div className="min-w-0 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[15px] font-bold tracking-[-0.02em] text-text">Overview</p>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-chart-neutral/12 px-2 py-0.5 text-[11px] font-semibold text-chart-neutral">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-chart-neutral" />
              Awaiting first check
            </span>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            {["Visibility", "Mentions", "Share of voice"].map((label) => (
              <div key={label} className="rounded-xl border border-line p-2.5">
                <p className="truncate text-[11px] text-text-faint">{label}</p>
                <p className="mt-1 text-[18px] leading-none font-bold text-text-faint">—</p>
                <span className="mt-2 block h-1 w-2/3 animate-pulse rounded-full bg-line" />
              </div>
            ))}
          </div>

          <div className="mt-3 rounded-xl border border-line p-3">
            <p className="text-[11px] font-semibold tracking-[0.1em] text-text-faint uppercase">Assistants</p>
            <ul className="mt-2 space-y-1.5">
              {MARKETED_ENGINES.map((id, i) => (
                <li key={id} className="flex items-center gap-2">
                  <EngineLogo id={id} variant="brand" className="h-3.5 w-3.5 text-text" />
                  <span className="w-[70px] truncate text-[12px] text-text-muted">{ENGINE_META[id].label}</span>
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-canvas ring-1 ring-line ring-inset">
                    <span
                      className="block h-full rounded-full transition-[width] duration-700 ease-out"
                      style={{ width: ready ? "12%" : "0%", backgroundColor: ENGINE_META[id].colorVar, transitionDelay: `${i * 90}ms`, opacity: 0.5 }}
                    />
                  </span>
                  <span className="w-12 text-right text-[11px] text-text-faint">{ready ? "ready" : "—"}</span>
                </li>
              ))}
            </ul>
          </div>

          <div
            className={`mt-3 flex items-center gap-2.5 rounded-xl border border-dashed px-3 py-2.5 transition-[border-color,background-color] duration-500 ${ready ? "border-engine-gemini/50 bg-engine-gemini/[0.06]" : "border-line"}`}
          >
            <Globe2 className={`h-4 w-4 shrink-0 ${ready ? "text-engine-gemini" : "text-text-faint"}`} />
            <p className="min-w-0 text-[12.5px] text-text-muted">
              {ready ? (
                <>
                  <span className="font-semibold text-text">Next:</span> add {name}&apos;s website
                </>
              ) : (
                "Name your workspace to unlock the next step"
              )}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function Hero({
  inputRef,
  userEmail,
  displayName,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>;
  userEmail: string;
  displayName: string;
}) {
  const [name, setName] = useState("");
  const [focused, setFocused] = useState(false);
  const [exampleIndex, setExampleIndex] = useState(0);
  const trimmed = name.trim();
  const ready = trimmed.length >= 2;

  useEffect(() => {
    if (name || focused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setExampleIndex((i) => (i + 1) % NAME_EXAMPLES.length), 2400);
    return () => window.clearInterval(timer);
  }, [name, focused]);

  return (
    <section className="relative isolate">
      <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-14">
        <div className="animate-rise-in">
          <span className="inline-flex max-w-full items-center gap-2 rounded-full border border-line bg-paper py-1 pr-3 pl-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
            <span className="rounded-full bg-chart-positive/12 px-2 py-0.5 text-[11px] font-semibold text-chart-positive">Get started</span>
            <span className="truncate text-[12.5px] text-text-muted">Signed in as {userEmail}</span>
          </span>

          <h1 className="font-display mt-6 text-[36px] leading-[1.05] font-bold tracking-[-0.04em] text-balance text-text sm:text-[48px]">
            Welcome, {firstNameOf(displayName)}.{" "}
            <span className="bg-clip-text text-transparent" style={{ backgroundImage: BRAND_GRADIENT }}>
              One step left.
            </span>
          </h1>
          <p className="mt-4 max-w-md text-[16px] leading-relaxed text-pretty text-text-muted">
            Your account is ready. Create a workspace to hold your brand, and we&apos;ll walk you through the rest.
          </p>

          <div className="mt-6">
            <JourneyTrack ready={ready} />
          </div>

          <form
            action={createOrg}
            className="mt-7 max-w-lg rounded-[22px] border border-line bg-paper p-5 shadow-[0_24px_50px_-32px_rgba(23,26,31,0.45)] transition-[border-color,box-shadow] focus-within:border-text-faint focus-within:shadow-[0_0_0_4px_var(--color-signal-wash),0_24px_50px_-32px_rgba(23,26,31,0.45)]"
          >
            <label htmlFor="studio-workspace-name" className="text-[12px] font-semibold tracking-[0.12em] text-text-faint uppercase">
              Workspace name
            </label>
            <input
              ref={inputRef}
              id="studio-workspace-name"
              name="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              placeholder={NAME_EXAMPLES[exampleIndex]}
              autoComplete="organization"
              maxLength={80}
              className="font-display mt-1.5 w-full bg-transparent text-[26px] leading-tight font-bold tracking-[-0.03em] text-text caret-engine-gemini placeholder:font-semibold placeholder:text-text-faint/50 focus:outline-none"
            />
            <span aria-hidden className="mt-2 block h-[3px] rounded-full transition-opacity duration-300" style={{ backgroundImage: BRAND_GRADIENT, opacity: ready || focused ? 1 : 0.35 }} />
            <p className="mt-3 text-[13px] leading-relaxed text-text-muted">Usually your brand, company or a client&apos;s name. You can rename it later.</p>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <span className="text-[12.5px] text-text-faint">
                {ready ? (
                  <>
                    Press <kbd className="rounded border border-line bg-canvas px-1 font-mono text-[11px]">Enter</kbd> to create
                  </>
                ) : (
                  "Takes about 10 seconds"
                )}
              </span>
              <CreateSubmit ready={ready} />
            </div>
          </form>
        </div>

        <div className="animate-rise-in" style={{ animationDelay: "120ms" }}>
          <WorkspacePreview name={trimmed} />
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 2. Ask-an-assistant simulator                                       */
/* ------------------------------------------------------------------ */

const REASONS = [
  "known for durable, well-cushioned outsoles",
  "a favourite for lightweight race-day shoes",
  "often picked as the best-value option",
  "praised for wide fits and comfort",
  "a steady all-rounder for daily miles",
];
const SOURCES = ["runnersworld.com", "consumerreports.org", "reddit.com", "gearjunkie.com", DEMO_BRAND.domain];

function seedOf(text: string) {
  let hash = 7;
  for (const ch of text) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return hash;
}

// Deterministic sample answer: whether the demo brand is named follows each
// engine's demo visibility, so the simulator matches the metrics below.
function simulate(question: string, engine: EngineId) {
  const seed = seedOf(`${question}|${engine}`);
  const visibility = DEMO_ENGINES.find((e) => e.id === engine)?.visibility ?? 50;
  const mentioned = seed % 100 < visibility;
  const rivals = [...DEMO_COMPETITORS].sort((a, b) => (seedOf(a + seed) % 97) - (seedOf(b + seed) % 97));
  const list = rivals.slice(0, 3);
  let position: number | null = null;
  if (mentioned) {
    position = ((seed >> 4) % 3) + 1;
    list.splice(position - 1, 0, DEMO_BRAND.name);
    list.length = 3;
    if (!list.includes(DEMO_BRAND.name)) {
      list[2] = DEMO_BRAND.name;
      position = 3;
    }
  }
  const lines = list.map((brand, i) => ({ brand, reason: REASONS[(seed + i * 3) % REASONS.length], you: brand === DEMO_BRAND.name }));
  const cited = [SOURCES[seed % 4], SOURCES[(seed >> 2) % 4], ...(mentioned && seed % 2 === 0 ? [DEMO_BRAND.domain] : [])].filter((v, i, a) => a.indexOf(v) === i);
  const sentiment = DEMO_PROMPTS.find((p) => p.text === question)?.sentiment ?? "neutral";
  return { mentioned, position, lines, cited, sentiment };
}

function AskSimulator() {
  const questions = DEMO_PROMPTS.slice(0, 3).map((p) => p.text);
  const [question, setQuestion] = useState(questions[0]);
  const [engine, setEngine] = useState<EngineId>("chatgpt");
  const result = simulate(question, engine);
  const namedIn = MARKETED_ENGINES.filter((id) => simulate(question, id).mentioned).length;

  return (
    <div>
      <SectionHead
        eyebrow="How a check works"
        accent="var(--color-engine-gemini)"
        title="This is what happens when you run a check."
        body={`We ask each assistant your buyers' questions and record who gets named. Try it with a sample brand, ${DEMO_BRAND.name}, before you set up your own.`}
      />

      <div className="mt-8 grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="rounded-[22px] border border-line bg-paper p-5">
          <p className="text-[11px] font-semibold tracking-[0.14em] text-text-faint uppercase">1 · Buyer question</p>
          <div className="mt-3 space-y-2">
            {questions.map((q) => {
              const on = q === question;
              return (
                <button
                  key={q}
                  type="button"
                  onClick={() => setQuestion(q)}
                  aria-pressed={on}
                  className={`flex w-full items-start gap-3 rounded-xl border px-3.5 py-3 text-left text-[14px] leading-snug transition-[border-color,box-shadow,background-color] ${on ? "border-text bg-paper text-text shadow-[0_0_0_1px_var(--color-text)]" : "border-line bg-canvas/40 text-text-muted hover:border-text-faint/60 hover:text-text"}`}
                >
                  <MessageSquare className={`mt-0.5 h-4 w-4 shrink-0 ${on ? "text-engine-gemini" : "text-text-faint"}`} />
                  {q}
                </button>
              );
            })}
          </div>

          <p className="mt-6 text-[11px] font-semibold tracking-[0.14em] text-text-faint uppercase">2 · Assistant</p>
          <div className="mt-3 grid grid-cols-5 gap-1.5">
            {MARKETED_ENGINES.map((id) => {
              const on = id === engine;
              const hit = simulate(question, id).mentioned;
              const color = ENGINE_META[id].colorVar;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setEngine(id)}
                  aria-pressed={on}
                  title={ENGINE_META[id].label}
                  className={`relative flex flex-col items-center gap-1.5 rounded-xl border px-1 py-2.5 transition-[border-color,box-shadow,background-color] ${on ? "border-transparent" : "border-line hover:border-text-faint/60"}`}
                  style={on ? { backgroundColor: `color-mix(in srgb, ${color} 12%, transparent)`, boxShadow: `inset 0 0 0 1.5px ${color}` } : undefined}
                >
                  <EngineLogo id={id} variant="brand" className="h-5 w-5 text-text" />
                  <span className="max-w-full truncate text-[11px] font-medium text-text-muted">{ENGINE_META[id].label}</span>
                  <span
                    className={`absolute -top-1.5 -right-1.5 grid h-4 w-4 place-items-center rounded-full border-2 border-paper ${hit ? "bg-chart-positive text-white" : "bg-line text-text-faint"}`}
                    aria-label={hit ? "Names the brand" : "Doesn't name the brand"}
                  >
                    {hit ? <Check className="h-2.5 w-2.5" strokeWidth={3.5} /> : <Minus className="h-2.5 w-2.5" strokeWidth={3.5} />}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-[12.5px] text-text-muted">
            Named by <span className="font-semibold text-text">{namedIn} of 5</span> assistants for this question.
          </p>
        </div>

        <div key={`${question}-${engine}`} className="flex animate-in flex-col overflow-hidden rounded-[22px] border border-white/10 bg-ink text-white duration-500 fade-in">
          <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-3">
            <span className="inline-flex items-center gap-2 text-[13px] font-medium text-white/80">
              <EngineLogo id={engine} variant="brand" className="h-4 w-4 text-white" />
              {ENGINE_META[engine].label} answers
            </span>
            <span className="rounded-full border border-dashed border-white/20 px-2 py-0.5 text-[11px] text-white/45">Sample</span>
          </div>
          <div className="flex-1 p-5">
            <p className="text-[13px] text-white/45">“{question}”</p>
            <ol className="mt-4 space-y-2.5">
              {result.lines.map((line, i) => (
                <li
                  key={line.brand}
                  className={`flex items-start gap-3 rounded-xl px-3 py-2.5 ${line.you ? "bg-white/10 ring-1 ring-chart-positive/60" : "bg-white/[0.03]"}`}
                >
                  <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-bold ${line.you ? "bg-chart-positive text-white" : "bg-white/10 text-white/60"}`}>{i + 1}</span>
                  <p className="text-[14px] leading-snug text-white/70">
                    <span className={`font-semibold ${line.you ? "text-white" : "text-white/90"}`}>{line.brand}</span>, {line.reason}.
                  </p>
                </li>
              ))}
            </ol>
            <div className="mt-4 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-white/40">Sources:</span>
              {result.cited.map((source) => (
                <span
                  key={source}
                  className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] ${source === DEMO_BRAND.domain ? "bg-chart-positive/20 text-chart-positive" : "bg-white/8 text-white/55"}`}
                >
                  <Link2 className="h-3 w-3" />
                  {source}
                </span>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-3 divide-x divide-white/10 border-t border-white/10">
            {[
              { label: "Mentioned", value: result.mentioned ? "Yes" : "No", color: result.mentioned ? "var(--color-chart-positive)" : "var(--color-chart-negative)" },
              { label: "Position", value: result.position ? `#${result.position}` : "—", color: "white" },
              {
                label: "Sentiment",
                value: result.mentioned ? (result.sentiment === "positive" ? "Positive" : "Neutral") : "—",
                color: result.mentioned && result.sentiment === "positive" ? "var(--color-chart-positive)" : "white",
              },
            ].map((stat) => (
              <div key={stat.label} className="px-4 py-3.5">
                <p className="text-[11px] tracking-[0.08em] text-white/40 uppercase">{stat.label}</p>
                <p className="mt-1 text-[18px] font-bold tracking-tight" style={{ color: stat.color }}>
                  {stat.value}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 3. Metrics explorer                                                 */
/* ------------------------------------------------------------------ */

function Sparkline({ values }: { values: number[] }) {
  const max = Math.max(...values);
  const min = Math.min(...values);
  const points = values.map((v, i) => `${(i / (values.length - 1)) * 100},${40 - ((v - min) / (max - min || 1)) * 34 - 3}`).join(" ");
  return (
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="h-28 w-full overflow-visible">
      <defs>
        <linearGradient id="studio-spark" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--color-engine-gemini)" stopOpacity="0.28" />
          <stop offset="1" stopColor="var(--color-engine-gemini)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,40 ${points} 100,40`} fill="url(#studio-spark)" />
      <polyline points={points} fill="none" stroke="var(--color-engine-gemini)" strokeWidth={1.6} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

const METRICS = [
  {
    key: "visibility",
    label: "Visibility score",
    value: `${Math.round(DEMO_ENGINES.reduce((s, e) => s + e.visibility, 0) / DEMO_ENGINES.length)}%`,
    what: "The share of answers that mention your brand, across the questions and assistants you track in the selected window.",
    use: "Your headline number. Watch it per assistant to see where you're strong and where you're missing.",
  },
  {
    key: "position",
    label: "Average position",
    value: `#${(DEMO_PROMPTS.reduce((s, p) => s + p.position, 0) / DEMO_PROMPTS.length).toFixed(1)}`,
    what: "Where you land in the answer when you are named. Lower is better: #1 is the first recommendation.",
    use: "Separates \"mentioned in passing\" from \"the one they recommend\".",
  },
  {
    key: "sov",
    label: "Share of voice",
    value: `${DEMO_SOV.find((s) => s.you)?.pct ?? 0}%`,
    what: "Your share of all brand mentions in your category, measured against competitors on the same questions, assistants and time window.",
    use: "Shows who AI favours in your market, and by how much.",
  },
  {
    key: "citations",
    label: "Citations",
    value: `${DEMO_CITATIONS.length} top sources`,
    what: "The websites the assistants cite when answering your questions, including your own.",
    use: "Tells you which publications and communities to earn coverage in.",
  },
  {
    key: "trend",
    label: "Trend",
    value: `+${DEMO_TREND_ALL[DEMO_TREND_ALL.length - 1] - DEMO_TREND_ALL[0]} pts`,
    what: "How your visibility moves between checks, so you can see if content and PR work is landing.",
    use: "Proof over time, not a one-off screenshot.",
  },
] as const;

function MetricVisual({ metric }: { metric: (typeof METRICS)[number]["key"] }) {
  if (metric === "visibility") {
    return (
      <div className="space-y-3">
        {DEMO_ENGINES.map((e, i) => (
          <div key={e.id} className="grid grid-cols-[92px_1fr_40px] items-center gap-3">
            <span className="inline-flex items-center gap-2 text-[13px] text-text">
              <EngineLogo id={e.id} variant="brand" className="h-3.5 w-3.5 text-text" />
              {ENGINE_META[e.id].label}
            </span>
            <span className="h-2.5 overflow-hidden rounded-full bg-canvas ring-1 ring-line ring-inset">
              <span className="block h-full rounded-full transition-[width] duration-700" style={{ width: `${e.visibility}%`, backgroundColor: ENGINE_META[e.id].colorVar, transitionDelay: `${i * 70}ms` }} />
            </span>
            <span className="text-right text-[13px] font-semibold text-text tabular-nums">{e.visibility}%</span>
          </div>
        ))}
      </div>
    );
  }
  if (metric === "position") {
    return (
      <div className="space-y-3.5">
        {DEMO_PROMPTS.map((p) => (
          <div key={p.text}>
            <p className="truncate text-[12.5px] text-text-muted">{p.text}</p>
            <div className="relative mt-1.5 h-6">
              <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-line" />
              {[1, 2, 3, 4, 5].map((n) => (
                <span key={n} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 text-[10px] text-text-faint" style={{ left: `${(n - 1) * 25}%`, marginTop: 14 }}>
                  #{n}
                </span>
              ))}
              <span
                className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-paper bg-engine-gemini shadow-[0_0_0_4px_color-mix(in_srgb,var(--color-engine-gemini)_20%,transparent)]"
                style={{ left: `${(p.position - 1) * 25}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    );
  }
  if (metric === "sov") {
    return (
      <div className="space-y-2.5">
        {DEMO_SOV.map((s) => (
          <div key={s.name} className="grid grid-cols-[130px_1fr_40px] items-center gap-3">
            <span className={`truncate text-[13px] ${s.you ? "font-semibold text-text" : "text-text-muted"}`}>{s.name}</span>
            <span className="h-2.5 overflow-hidden rounded-full bg-canvas ring-1 ring-line ring-inset">
              <span className="block h-full rounded-full" style={{ width: `${s.pct * 3}%`, backgroundColor: s.you ? "var(--color-chart-positive)" : "var(--color-text-faint)" }} />
            </span>
            <span className="text-right text-[13px] font-semibold text-text tabular-nums">{s.pct}%</span>
          </div>
        ))}
      </div>
    );
  }
  if (metric === "citations") {
    return (
      <ul className="divide-y divide-line">
        {DEMO_CITATIONS.map((c, i) => (
          <li key={c.domain} className="flex items-center gap-3 py-2.5">
            <span className="w-4 text-[12px] text-text-faint tabular-nums">{i + 1}</span>
            <Globe2 className={`h-4 w-4 ${c.you ? "text-chart-positive" : "text-text-faint"}`} />
            <span className={`flex-1 truncate text-[13.5px] ${c.you ? "font-semibold text-text" : "text-text"}`}>
              {c.domain}
              {c.you && <span className="ml-2 rounded-full bg-chart-positive/15 px-1.5 py-0.5 text-[10.5px] font-semibold text-chart-positive">You</span>}
            </span>
            <span className="text-[13px] text-text-muted tabular-nums">{c.pct}%</span>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <div>
      <Sparkline values={DEMO_TREND_ALL} />
      <div className="mt-2 flex justify-between text-[11px] text-text-faint">
        <span>10 checks ago</span>
        <span>Latest</span>
      </div>
    </div>
  );
}

function MetricsExplorer() {
  const [active, setActive] = useState<(typeof METRICS)[number]["key"]>("visibility");
  const metric = METRICS.find((m) => m.key === active)!;

  return (
    <div>
      <SectionHead
        eyebrow="Your dashboard"
        accent="var(--color-engine-grok)"
        title="What your dashboard will show."
        body="After your first check, these fill with your own data. Tap one to see how to read it."
      />
      <div className="mt-8 grid gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <div data-deck-scroll="" className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] lg:flex-col lg:overflow-visible" role="tablist" aria-label="Metrics">
          {METRICS.map((m) => {
            const on = m.key === active;
            return (
              <button
                key={m.key}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setActive(m.key)}
                className={`shrink-0 rounded-2xl border px-4 py-3 text-left transition-[border-color,background-color,box-shadow] lg:w-full ${on ? "border-text bg-paper shadow-[0_0_0_1px_var(--color-text)]" : "border-line bg-paper/60 hover:border-text-faint/60"}`}
              >
                <p className={`text-[14px] font-semibold ${on ? "text-text" : "text-text-muted"}`}>{m.label}</p>
                <p className="mt-0.5 text-[12.5px] text-text-faint tabular-nums">{m.value}</p>
              </button>
            );
          })}
        </div>

        <div key={active} className="animate-in rounded-[22px] border border-line bg-paper p-6 duration-300 fade-in">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[13px] font-semibold text-text-muted">{metric.label}</p>
              <p className="font-display mt-1 text-[36px] leading-none font-bold tracking-[-0.04em] text-text tabular-nums">{metric.value}</p>
            </div>
            <SampleTag />
          </div>
          <div className="mt-6">
            <MetricVisual metric={active} />
          </div>
          <div className="mt-6 grid gap-4 border-t border-line pt-5 sm:grid-cols-2">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.14em] text-text-faint uppercase">What it is</p>
              <p className="mt-1.5 text-[14px] leading-relaxed text-text">{metric.what}</p>
            </div>
            <div>
              <p className="text-[11px] font-semibold tracking-[0.14em] text-text-faint uppercase">Why it matters</p>
              <p className="mt-1.5 text-[14px] leading-relaxed text-text">{metric.use}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 4. Readiness check                                                  */
/* ------------------------------------------------------------------ */

const READINESS = [
  { q: "I know which AI assistants mention my brand.", fix: "Run one check across all five assistants." },
  { q: "I know which competitors AI recommends instead of me.", fix: "Add competitors so share of voice is tracked." },
  { q: "I know which websites AI cites in my category.", fix: "Open the Citations view after your first check." },
  { q: "I track how answers change over time.", fix: "Re-run checks after content or PR work to see the trend." },
];

function ReadinessCheck({ onStart }: { onStart: () => void }) {
  const [answers, setAnswers] = useState<(boolean | null)[]>(READINESS.map(() => null));
  const answered = answers.filter((a) => a !== null).length;
  const yes = answers.filter(Boolean).length;
  const done = answered === READINESS.length;
  const verdict =
    yes <= 1
      ? { label: "Flying blind", color: "var(--color-chart-negative)", body: "Right now you can't see what AI tells your buyers. One check changes that." }
      : yes <= 3
        ? { label: "Partial view", color: "var(--color-chart-neutral)", body: "You've got some signal. Metrix fills the gaps and keeps it consistent." }
        : { label: "Ahead of most", color: "var(--color-chart-positive)", body: "You already think this way. Now measure it on a fixed prompt set, every time." };
  const gaps = READINESS.filter((_, i) => answers[i] === false);
  const pct = Math.round((yes / READINESS.length) * 100);

  return (
    <div>
      <SectionHead
        eyebrow="Before you start"
        accent="var(--color-chart-neutral)"
        title="Where are you starting from?"
        body="Four quick ones. We'll point you to what to set up first."
      />
      <div className="mt-8 grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
        <ol className="space-y-2.5">
          {READINESS.map((item, i) => (
            <li key={item.q} className="flex flex-wrap items-center gap-3 surface-panel px-4 py-3.5 sm:flex-nowrap">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-canvas text-[12px] font-semibold text-text-muted ring-1 ring-line">{i + 1}</span>
              <p className="min-w-0 flex-1 text-[14.5px] text-text">{item.q}</p>
              <div className="inline-flex shrink-0 rounded-full border border-line bg-canvas p-0.5">
                {([true, false] as const).map((val) => {
                  const on = answers[i] === val;
                  return (
                    <button
                      key={String(val)}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setAnswers((prev) => prev.map((a, j) => (j === i ? val : a)))}
                      className={`inline-flex h-8 items-center gap-1 rounded-full px-3 text-[13px] font-medium transition-colors ${on ? (val ? "bg-chart-positive text-white" : "bg-text text-paper") : "text-text-muted hover:text-text"}`}
                    >
                      {val ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
                      {val ? "Yes" : "Not yet"}
                    </button>
                  );
                })}
              </div>
            </li>
          ))}
        </ol>

        <div className="relative overflow-hidden rounded-[22px] border border-white/10 bg-ink p-6 text-white">
          <div
            aria-hidden
            className="absolute inset-0 opacity-60 transition-[background] duration-700"
            style={{ background: `radial-gradient(70% 60% at 100% 0%, color-mix(in srgb, ${done ? verdict.color : "var(--color-engine-gemini)"} 40%, transparent), transparent 70%)` }}
          />
          <div className="relative">
            <div className="flex items-center gap-4">
              <div
                className="grid h-20 w-20 shrink-0 place-items-center rounded-full p-[5px] transition-[background] duration-700"
                style={{ background: `conic-gradient(${done ? verdict.color : "var(--color-engine-gemini)"} 0 ${done ? pct : (answered / READINESS.length) * 100}%, rgba(255,255,255,0.1) 0 100%)` }}
              >
                <div className="grid h-full w-full place-items-center rounded-full bg-ink">
                  <span className="text-[22px] font-bold tabular-nums">{done ? `${yes}/4` : `${answered}/4`}</span>
                </div>
              </div>
              <div>
                <p className="text-[11px] tracking-[0.14em] text-white/45 uppercase">{done ? "Your result" : "Answered"}</p>
                <p className="mt-1 text-[20px] font-bold tracking-tight" style={{ color: done ? verdict.color : "white" }}>
                  {done ? verdict.label : "Keep going…"}
                </p>
              </div>
            </div>
            <p className="mt-4 text-[14px] leading-relaxed text-white/70">{done ? verdict.body : "Your result appears once all four are answered."}</p>
            {done && gaps.length > 0 && (
              <ul className="mt-4 space-y-2">
                {gaps.map((g) => (
                  <li key={g.q} className="flex items-start gap-2 text-[13px] text-white/80">
                    <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-chart-positive" />
                    {g.fix}
                  </li>
                ))}
              </ul>
            )}
            {done && (
              <button
                type="button"
                onClick={onStart}
                className="group mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-ink transition-transform active:scale-[0.98]"
              >
                Create my workspace
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 5. Setup path, trial, FAQ                                           */
/* ------------------------------------------------------------------ */

const STEPS = [
  { icon: UserCheck, title: "Account", body: "Signed in and ready.", time: "Done", accent: "var(--color-chart-positive)", done: true },
  { icon: Building2, title: "Workspace", body: "Name it after your brand or client.", time: "10 sec", accent: "var(--color-engine-gemini)", current: true },
  { icon: Globe2, title: "Brand", body: "Paste your site. We draft the profile and find competitors.", time: "1 min", accent: "var(--color-engine-grok)" },
  { icon: MessageSquare, title: "Questions", body: "Pick the buyer questions to ask AI.", time: "1 min", accent: "var(--color-engine-perplexity)" },
  { icon: Radar, title: "First check", body: "We ask the assistants and build your first report.", time: "~1 min", accent: "var(--color-engine-claude)" },
];

function SetupAndFaq({ onStart }: { onStart: () => void }) {
  const faqs = [LANDING_FAQ[0], LANDING_FAQ[3], LANDING_FAQ[12]].filter(Boolean);
  const [open, setOpen] = useState<number | null>(0);

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div>
        <SectionHead eyebrow="Your setup" accent="var(--color-engine-claude)" title="Your setup checklist." />
        <ol className="relative mt-6 space-y-2">
          <span aria-hidden className="absolute top-5 bottom-5 left-[27px] w-px bg-line" />
          {STEPS.map((s, i) => {
            const Icon = "done" in s && s.done ? Check : s.icon;
            const isCurrent = "current" in s && s.current;
            return (
              <li
                key={s.title}
                className={`relative flex items-start gap-4 rounded-2xl border bg-paper px-4 py-3 ${isCurrent ? "border-transparent" : "border-line"} ${"done" in s && s.done ? "opacity-70" : ""}`}
                style={isCurrent ? { boxShadow: `inset 0 0 0 1.5px ${s.accent}` } : undefined}
              >
                <span className="relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-xl" style={{ color: s.accent, backgroundColor: `color-mix(in srgb, ${s.accent} 14%, var(--color-paper))` }}>
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[14.5px] font-semibold text-text">
                    <span className="mr-1.5 font-mono text-[12px] text-text-faint">{i + 1}</span>
                    {s.title}
                  </p>
                  <p className="mt-0.5 text-[13.5px] text-text-muted">{s.body}</p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[11.5px] font-medium ${"done" in s && s.done ? "bg-chart-positive/12 text-chart-positive" : isCurrent ? "bg-text text-paper" : "bg-canvas text-text-muted ring-1 ring-line ring-inset"}`}
                >
                  {isCurrent ? "You're here" : s.time}
                </span>
              </li>
            );
          })}
        </ol>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-chart-positive/25 bg-chart-positive/[0.06] p-4">
          <div>
            <p className="text-[14px] font-semibold text-text">Your plan: Free trial</p>
            <p className="text-[13px] text-text-muted">One brand, five questions, one assistant. Upgrade anytime from Billing.</p>
          </div>
          <button
            type="button"
            onClick={onStart}
            className="group inline-flex h-10 items-center gap-1.5 rounded-full bg-text px-4 text-sm font-semibold text-paper transition-transform active:scale-[0.98]"
          >
            Continue setup
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </button>
        </div>
      </div>

      <div>
        <SectionHead eyebrow="Help" accent="var(--color-engine-gemini)" title="Common questions." />
        <div className="mt-6 divide-y divide-line overflow-hidden surface-panel">
          {faqs.map((f, i) => {
            const on = open === i;
            return (
              <div key={f.q}>
                <button
                  type="button"
                  onClick={() => setOpen(on ? null : i)}
                  aria-expanded={on}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-[14.5px] font-semibold text-text transition-colors hover:bg-canvas/50"
                >
                  {f.q}
                  <ChevronDown className={`h-4 w-4 shrink-0 text-text-faint transition-transform duration-300 ${on ? "rotate-180" : ""}`} />
                </button>
                <div className={`grid transition-[grid-template-rows] duration-300 ${on ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
                  <div className="overflow-hidden">
                    <p className="px-5 pb-4 text-[14px] leading-relaxed text-text-muted">{f.a}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

const SCENES: SceneMeta[] = [
  { id: "scene-start", label: "Workspace", accent: "var(--color-engine-gemini)" },
  { id: "scene-try", label: "How it works", accent: "var(--color-engine-chatgpt)" },
  { id: "scene-metrics", label: "Dashboard", accent: "var(--color-engine-grok)" },
  { id: "scene-check", label: "Self-check", accent: "var(--color-chart-neutral)" },
  { id: "scene-setup", label: "Checklist", accent: "var(--color-engine-claude)" },
  { id: "scene-go", label: "Finish", accent: "var(--color-engine-perplexity)" },
];

export function StudioEmpty({
  userEmail,
  userName = null,
  onOpenCreate,
}: {
  userEmail: string;
  userName?: string | null;
  /** Opens the create-workspace dialog (used by the deck's per-panel button). */
  onOpenCreate?: () => void;
}) {
  const displayName = userName ?? userEmail;
  const inputRef = useRef<HTMLInputElement>(null);
  const deckRef = useRef<DeckControl | null>(null);

  // Every CTA past the first screen brings the user back to the one real form.
  const focusCreate = () => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    deckRef.current?.goTo(0);
    window.setTimeout(() => inputRef.current?.focus({ preventScroll: true }), reduce ? 0 : 850);
  };

  const nodes: Record<string, React.ReactNode> = {
    "scene-start": <Hero inputRef={inputRef} userEmail={userEmail} displayName={displayName} />,
    "scene-try": <AskSimulator />,
    "scene-metrics": <MetricsExplorer />,
    "scene-check": <ReadinessCheck onStart={focusCreate} />,
    "scene-setup": <SetupAndFaq onStart={focusCreate} />,
    "scene-go": (
      <section className="relative isolate overflow-hidden rounded-[28px] bg-ink px-6 py-12 text-center text-white sm:px-12">
        <div
          aria-hidden
          className="absolute inset-0 -z-10 opacity-70"
          style={{
            background:
              "radial-gradient(50% 80% at 20% 0%, color-mix(in srgb, var(--color-engine-gemini) 40%, transparent), transparent 70%), radial-gradient(45% 80% at 85% 100%, color-mix(in srgb, var(--color-engine-chatgpt) 35%, transparent), transparent 70%)",
          }}
        />
        <Sparkles className="mx-auto h-6 w-6 text-white/70" />
        <h2 className="font-display mx-auto mt-4 max-w-[20ch] text-[30px] leading-[1.08] font-bold tracking-[-0.03em] sm:text-[38px]">One step left, {firstNameOf(displayName)}.</h2>
        <p className="mx-auto mt-3 max-w-md text-[15px] text-white/60">Create your workspace and your first report is about three minutes away.</p>
        <button
          type="button"
          onClick={focusCreate}
          className="group mt-7 inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-[15px] font-semibold text-ink transition-transform active:scale-[0.98]"
        >
          Create workspace
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </button>
      </section>
    ),
  };

  return (
    <DeckStage
      controlRef={deckRef}
      panels={SCENES.map((scene) => ({ ...scene, node: nodes[scene.id] }))}
      // First panel already holds the form: just focus it. Elsewhere, open the dialog in place.
      onCreate={(index) => (index === 0 || !onOpenCreate ? focusCreate() : onOpenCreate())}
    />
  );
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Clock3, Globe2, Loader2, Lock, MessageSquare, Play, Quote, Radar, Sparkles, Swords, Target } from "lucide-react";
import type { EngineId } from "@/config/engines";
import { EngineLogo } from "@/components/brand/engine-logo";

type EngineRow = { id: EngineId; label: string; enabled: boolean; locked: boolean };

const ORANGE = "#F05A36";

/** Index that cycles every `ms` while `active`. */
function useCycle(length: number, active: boolean, ms = 1300) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!active || length < 2) return;
    const timer = window.setInterval(() => setI((v) => (v + 1) % length), ms);
    return () => window.clearInterval(timer);
  }, [active, length, ms]);
  return i;
}

/**
 * The check, previewed as a chat: the brand's own questions go to the assistant, and the answer is
 * still being written, with the one thing that matters highlighted: will the brand be named?
 */
function ChatPreview({ brandName, questions, engine, running }: { brandName: string; questions: string[]; engine: EngineRow | undefined; running: boolean }) {
  const shown = questions.length ? questions.slice(0, 3) : ["Which brands do you recommend for this?", "What are the best options in my market?"];
  const q = useCycle(shown.length, true, running ? 1600 : 3200);
  return (
    <div className="relative">
      {/* Glow behind the card */}
      <div aria-hidden className="absolute -inset-6 -z-10 rounded-[32px] opacity-60 blur-2xl" style={{ background: `radial-gradient(60% 60% at 60% 40%, rgba(240,90,54,0.18), transparent 70%)` }} />
      <div className="overflow-hidden rounded-[22px] border border-white/10 bg-white/[0.04] shadow-[0_30px_60px_-30px_rgba(0,0,0,0.9)] backdrop-blur">
        {/* Window bar */}
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3">
          <span className="flex items-center gap-2.5">
            <span className="grid size-7 place-items-center rounded-lg bg-white">
              {engine ? <EngineLogo id={engine.id} variant="brand" className="size-4 text-[#171A1F]" /> : <Sparkles className="size-4 text-[#171A1F]" />}
            </span>
            <span className="text-[13px] font-semibold text-white">{engine?.label ?? "AI assistant"}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-white/60">
            <span className={`size-1.5 rounded-full ${running ? "bg-[#F05A36] motion-safe:animate-pulse" : "bg-white/40"}`} />
            {running ? "Answering live" : "Waiting for your go"}
          </span>
        </div>

        <div className="space-y-3 p-4 sm:p-5">
          {/* Questions: the brand's real prompts */}
          {shown.map((text, i) => (
            <div
              key={text}
              className={`ml-auto w-fit max-w-[88%] rounded-2xl rounded-br-md px-3.5 py-2.5 text-[13px] leading-snug transition-all duration-500 ${
                i === q ? "bg-white text-[#171A1F] shadow-[0_8px_20px_-12px_rgba(255,255,255,0.5)]" : "bg-white/[0.07] text-white/55"
              }`}
            >
              {text}
            </div>
          ))}

          {/* The answer being written */}
          <div className="flex gap-2.5 pt-1">
            <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-white/10">
              <Sparkles className="size-3.5 text-[#F05A36]" />
            </span>
            <div className="min-w-0 flex-1 space-y-2 rounded-2xl rounded-tl-md bg-white/[0.05] px-3.5 py-3">
              <span className="block h-2 w-11/12 rounded-full bg-white/10" />
              <span className="block h-2 w-3/4 rounded-full bg-white/10" />
              <span className="flex flex-wrap items-center gap-2">
                <span className="block h-2 w-1/4 rounded-full bg-white/10" />
                <span
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[12px] font-semibold text-white motion-safe:animate-pulse"
                  style={{ backgroundColor: ORANGE }}
                >
                  {brandName}?
                </span>
                <span className="block h-2 w-1/5 rounded-full bg-white/10" />
              </span>
              <span className="flex items-center gap-1 pt-0.5">
                {[0, 1, 2].map((d) => (
                  <span key={d} className="size-1.5 rounded-full bg-white/40 motion-safe:animate-bounce" style={{ animationDelay: `${d * 150}ms` }} />
                ))}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function PreviewCard({ icon: Icon, title, children }: { icon: React.ComponentType<{ className?: string }>; title: string; children: React.ReactNode }) {
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-line bg-paper p-5">
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-2 text-[13px] font-semibold text-text">
          <span className="grid size-7 place-items-center rounded-lg bg-signal-wash text-signal-strong">
            <Icon className="size-3.5" />
          </span>
          {title}
        </p>
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-text-faint">
          <Lock className="size-3" />
          After first check
        </span>
      </div>
      <div className="mt-4 motion-safe:animate-pulse">{children}</div>
    </div>
  );
}

const bar = "block rounded-full bg-line";

export function FirstCheckLaunchpad({
  brandName,
  promptsCount,
  engines,
  maxEngines,
  competitorCount,
  base,
  isRunning,
  onRun,
  questions = [],
}: {
  brandName: string;
  promptsCount: number;
  engines: EngineRow[];
  maxEngines: number;
  competitorCount: number;
  base: string;
  isRunning: boolean;
  onRun: () => void;
  /** A few of the brand's own prompts, shown as the questions the assistant will be asked. */
  questions?: string[];
}) {
  const tracked = engines.filter((e) => e.enabled && !e.locked);
  const locked = engines.filter((e) => e.locked);
  const answers = promptsCount * tracked.length;
  const asking = tracked[useCycle(tracked.length, isRunning)] ?? tracked[0];
  const ready = promptsCount > 0 && tracked.length > 0;
  const billingPath = `${base.split("/projects/")[0]}/billing`;

  const steps = [
    { icon: Globe2, title: "Brand", detail: "Website and market", done: true, optional: false, href: `${base}/settings` },
    { icon: MessageSquare, title: `${promptsCount} question${promptsCount === 1 ? "" : "s"}`, detail: "What AI gets asked", done: promptsCount > 0, optional: false, href: `${base}/prompts` },
    { icon: Radar, title: `${tracked.length} assistant${tracked.length === 1 ? "" : "s"}`, detail: `${maxEngines} on your plan`, done: tracked.length > 0, optional: false, href: `${base}/engines` },
    { icon: Swords, title: competitorCount ? `${competitorCount} competitor${competitorCount === 1 ? "" : "s"}` : "Competitors", detail: "Unlocks share of voice", done: competitorCount > 0, optional: true, href: `${base}/competitors` },
  ];
  const essentialsDone = steps.filter((s) => !s.optional && s.done).length;
  const doneCount = steps.filter((s) => s.done).length;

  return (
    <div className="space-y-5">
      {/* Launch panel: the Ink "Your next customer is asking AI" panel of the identity sheet, framed by a thin orange border */}
      <section className="rounded-[28px] bg-[linear-gradient(135deg,rgba(240,90,54,0.55),rgba(240,90,54,0.05)_35%,rgba(255,255,255,0.06)_70%,rgba(240,90,54,0.25))] p-px shadow-[0_40px_80px_-40px_rgba(23,26,31,0.8)]">
        <div className="relative isolate overflow-hidden rounded-[27px] bg-[#171A1F] text-white">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-10"
            style={{
              backgroundImage:
                "radial-gradient(50% 65% at 85% 20%, rgba(240,90,54,0.16), transparent 60%), radial-gradient(45% 60% at 5% 110%, rgba(240,90,54,0.08), transparent 60%)",
            }}
          />
          {/* The mark, rising out of the bottom corner */}
          <svg aria-hidden viewBox="0 0 169 136" className="pointer-events-none absolute -right-16 -bottom-24 -z-10 hidden h-[340px] w-auto text-[#F05A36] opacity-[0.12] lg:block" fill="currentColor">
            <path d="M0 47 48 0H110V47H70L0 117ZM169 20V88L122 136H56V88H101Z" />
          </svg>
          <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 opacity-[0.07] [background-image:radial-gradient(rgba(255,255,255,0.9)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:radial-gradient(ellipse_75%_85%_at_70%_35%,black,transparent)]" />

          <div className="grid items-center gap-10 px-6 py-9 sm:px-11 sm:py-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(300px,0.95fr)]">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-[#F05A36]/25 bg-[#F05A36]/10 px-3 py-1 text-[11px] font-semibold tracking-[0.14em] text-[#F05A36] uppercase">
                <span className="relative flex size-1.5">
                  <span className="absolute inline-flex size-full rounded-full bg-[#F05A36] opacity-70 motion-safe:animate-ping" />
                  <span className="relative inline-flex size-1.5 rounded-full bg-[#F05A36]" />
                </span>
                {isRunning ? "Your first check is running" : ready ? "Ready for your first check" : "Finish setup"}
              </span>

              <h2 className="font-display mt-6 max-w-[15ch] text-[40px] leading-[1.06] font-extrabold tracking-[-0.045em] text-balance sm:text-[56px]">
                {isRunning ? (
                  <>
                    Asking AI about <span className="box-decoration-clone bg-[#F05A36] px-[0.14em] text-white">{brandName}</span>…
                  </>
                ) : (
                  <>
                    Does AI recommend <span className="box-decoration-clone bg-[#F05A36] px-[0.14em] text-white">{brandName}</span>?
                  </>
                )}
              </h2>
              <p aria-live="polite" className="mt-5 max-w-[44ch] text-[15.5px] leading-relaxed text-white/60">
                {isRunning
                  ? "Your questions are being asked right now. The report fills this page the moment the answers are in."
                  : "Find out in about a minute. We ask AI the questions your customers ask and show where you're named, who's named instead, and which sources AI trusts."}
              </p>

              {/* The check, as an equation */}
              <div className="mt-8 inline-flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-5 py-4">
                {[
                  { v: promptsCount, l: `question${promptsCount === 1 ? "" : "s"}` },
                  { op: "×" },
                  { v: tracked.length, l: `assistant${tracked.length === 1 ? "" : "s"}` },
                  { op: "=" },
                  { v: answers, l: "AI answers to read", accent: true },
                ].map((x, i) =>
                  "op" in x ? (
                    <span key={i} className="text-2xl font-light text-white/25">
                      {x.op}
                    </span>
                  ) : (
                    <span key={i}>
                      <span className={`block font-display text-[42px] leading-none font-extrabold tracking-[-0.04em] tabular-nums ${x.accent ? "text-[#F05A36]" : "text-white"}`}>{x.v}</span>
                      <span className="mt-1.5 block text-[12px] text-white/50">{x.l}</span>
                    </span>
                  ),
                )}
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={onRun}
                  disabled={isRunning || !ready}
                  className="group relative inline-flex h-[52px] items-center gap-2.5 overflow-hidden rounded-2xl bg-[#F05A36] px-7 text-[15px] font-semibold text-white shadow-[0_0_0_1px_rgba(240,90,54,0.4),0_16px_40px_-12px_rgba(240,90,54,0.55)] transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-[0_0_0_1px_rgba(240,90,54,0.6),0_22px_50px_-12px_rgba(240,90,54,0.7)] active:translate-y-0 disabled:cursor-not-allowed disabled:bg-white/15 disabled:text-white/60 disabled:shadow-none"
                >
                  {/* Sheen */}
                  <span aria-hidden className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/3 -skew-x-12 bg-white/40 opacity-0 transition-all duration-700 group-hover:left-[120%] group-hover:opacity-100" />
                  {isRunning ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4 fill-current" />}
                  {isRunning ? "Running your first check…" : "Run my first check"}
                  {!isRunning && <ArrowRight className="size-4 transition-transform motion-safe:group-hover:translate-x-1" />}
                </button>
                <span className="inline-flex items-center gap-1.5 text-[13px] text-white/50">
                  <Clock3 className="size-3.5" />
                  {isRunning ? "You can leave this page" : "About a minute · real answers, not estimates"}
                </span>
              </div>
              {!ready && <p className="mt-3 text-[13px] text-amber">Add at least one question and one assistant to run a check.</p>}
            </div>

            <div>
              <ChatPreview brandName={brandName} questions={questions} engine={asking} running={isRunning} />
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {tracked.map((e) => (
                  <span key={e.id} className="inline-flex items-center gap-1.5 rounded-full border border-[#F05A36]/30 bg-[#F05A36]/10 py-1 pr-2.5 pl-1 text-[12px] font-medium text-[#FFB59F]">
                    <span className="grid size-5 place-items-center rounded-full bg-white">
                      <EngineLogo id={e.id} variant="brand" className="size-3 text-[#171A1F]" />
                    </span>
                    {e.label}
                    <Check className="size-3" />
                  </span>
                ))}
                {locked.length > 0 && (
                  <Link
                    href={billingPath}
                    className="group inline-flex items-center gap-1.5 rounded-full border border-white/10 py-1 pr-2.5 pl-1 text-[12px] text-white/50 transition-colors hover:border-white/25 hover:text-white"
                  >
                    <span className="flex -space-x-1.5">
                      {locked.map((e) => (
                        <span key={e.id} className="grid size-5 place-items-center rounded-full border border-[#171A1F] bg-white/80 opacity-60 grayscale">
                          <EngineLogo id={e.id} variant="brand" className="size-2.5 text-[#171A1F]" />
                        </span>
                      ))}
                    </span>
                    <Lock className="size-3" />
                    +{locked.length} on paid plans
                  </Link>
                )}
              </div>
            </div>
          </div>
          {isRunning && (
            <div role="progressbar" aria-label="First check in progress" className="h-1 overflow-hidden bg-white/10">
              <span className="block h-full w-1/3 rounded-full bg-[#F05A36] motion-safe:animate-query-progress" />
            </div>
          )}
        </div>
      </section>

      {/* Setup, as a stepper with a progress line */}
      <section className="surface-panel p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[15px] font-semibold text-text">Your setup</h3>
            <p className="mt-0.5 text-[13px] text-text-muted">Everything the first check needs. Change it any time.</p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#171A1F] px-3 py-1 text-[12px] font-semibold text-[#F05A36] dark:bg-signal-wash">
            <Check className="size-3.5" />
            {essentialsDone} of 3 essentials ready
          </span>
        </div>
        <div className="relative mt-6">
          <span aria-hidden className="absolute top-5 right-[12.5%] left-[12.5%] hidden h-0.5 rounded-full bg-line lg:block" />
          <span
            aria-hidden
            className="absolute top-5 left-[12.5%] hidden h-0.5 rounded-full bg-[#F05A36] lg:block"
            style={{ width: `${(Math.max(0, doneCount - 1) / (steps.length - 1)) * 75}%` }}
          />
          <ol className="relative grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((s) => (
              <li key={s.title}>
                <Link href={s.href} className="group flex flex-col items-center rounded-2xl px-2 py-1 text-center transition-colors">
                  <span
                    className={`relative z-10 grid size-10 place-items-center rounded-full ring-[5px] ring-paper transition-transform group-hover:scale-110 ${
                      s.done ? "bg-[#171A1F] text-[#F05A36] dark:bg-[#F05A36] dark:text-white" : "border-2 border-dashed border-line bg-paper text-text-faint"
                    }`}
                  >
                    {s.done ? <Check className="size-4" strokeWidth={3} /> : <s.icon className="size-4" />}
                  </span>
                  <span className="mt-3 flex items-center gap-1.5 text-[14px] font-semibold text-text">
                    {s.title}
                    {s.optional && !s.done && <span className="rounded-full bg-canvas px-1.5 py-0.5 text-[10.5px] font-medium text-text-faint">Optional</span>}
                  </span>
                  <span className="mt-0.5 inline-flex items-center gap-1 text-[12.5px] text-text-muted group-hover:text-text">
                    {s.detail}
                    <ArrowRight className="size-3 opacity-0 transition-all group-hover:translate-x-0.5 group-hover:opacity-100" />
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* What the first check fills in */}
      <section className="grid gap-3 sm:grid-cols-3">
        <PreviewCard icon={Target} title="AI visibility">
          <div className="flex items-center gap-4">
            <span className="relative size-16 rounded-full border-[7px] border-line">
              <span className="absolute -inset-[7px] rounded-full border-[7px] border-transparent border-t-signal border-r-signal opacity-60" />
            </span>
            <span className="flex-1 space-y-2">
              <span className={`h-3 w-1/2 ${bar}`} />
              <span className={`h-2 w-3/4 ${bar}`} />
            </span>
          </div>
        </PreviewCard>
        <PreviewCard icon={Swords} title="You vs competitors">
          <div className="space-y-3">
            {[
              { w: "w-4/5", you: true },
              { w: "w-3/5" },
              { w: "w-2/5" },
            ].map((r) => (
              <span key={r.w} className={`h-2.5 ${r.w} ${r.you ? "block rounded-full bg-signal/70" : bar}`} />
            ))}
          </div>
        </PreviewCard>
        <PreviewCard icon={Quote} title="Sources AI trusts">
          <div className="space-y-2.5">
            {["w-3/4", "w-1/2", "w-2/3"].map((w) => (
              <span key={w} className="flex items-center gap-2">
                <span className="size-4 rounded-md bg-line" />
                <span className={`h-2 ${w} ${bar}`} />
              </span>
            ))}
          </div>
        </PreviewCard>
      </section>
    </div>
  );
}

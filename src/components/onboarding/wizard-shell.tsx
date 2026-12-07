"use client";

import Link from "next/link";
import { Check, LoaderCircle, X } from "lucide-react";
import { LogoMark, Wordmark } from "@/components/brand/logo";

export type WizardNav = {
  /** 1-based step number (Brand, Profile, Prompts, Engines). */
  current: number;
  canNext: boolean;
  onNext: () => void;
  /** Omit where going back isn't safe; Back renders disabled. */
  onBack?: () => void;
  nextLabel?: string;
};

const STEPS = [
  { title: "Brand", description: "Your website" },
  { title: "Profile", description: "Review the draft" },
  { title: "Prompts", description: "Questions to ask AI" },
  { title: "Engines", description: "Where to track" },
] as const;

// Follows the MentionIndex dashboard concept: a Mist sidebar with the step
// timeline and progress, white content, graphite pill actions, and the V mark
// as a faint watermark (as on the brand's website hero). Pass `nav={null}`
// once the steps are done (running the first check, results). `wide` gives
// form-heavy steps a two-column width.
export function WizardShell({
  orgId,
  nav,
  busy,
  wide = false,
  children,
}: {
  orgId: string;
  nav: WizardNav | null;
  busy: boolean;
  wide?: boolean;
  children: React.ReactNode;
}) {
  const current = nav?.current ?? STEPS.length + 1;
  const percent = nav ? Math.round(((nav.current - 1) / STEPS.length) * 100) : 100;
  const width = wide ? "max-w-4xl" : "max-w-2xl";

  const progressBar = (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-label="Setup progress"
      className="h-1 overflow-hidden rounded-full bg-[#d2d2d7]/60 dark:bg-white/10"
    >
      <div
        className="h-full origin-left rounded-full bg-signal transition-transform duration-500 ease-out"
        style={{ transform: `scaleX(${percent / 100})` }}
      />
    </div>
  );

  return (
    <div className="min-h-screen bg-paper lg:grid lg:grid-cols-[272px_minmax(0,1fr)]">
      <aside className="hidden bg-canvas lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
        <div className="flex h-16 shrink-0 items-center justify-between pr-3 pl-6">
          <Link href="/" className="flex items-center gap-2.5">
            <LogoMark className="h-3 w-auto shrink-0 text-text" />
            <Wordmark className="text-[16px] text-text" />
          </Link>
          <Link
            href={`/orgs/${orgId}`}
            aria-label="Exit setup"
            title="Exit setup"
            className="grid h-8 w-8 place-items-center rounded-full text-text-faint transition-colors hover:bg-paper hover:text-text"
          >
            <X className="h-4 w-4" />
          </Link>
        </div>

        <div className="px-4 sm:px-6 pt-8">
          <p className="text-[15px] font-bold tracking-tight text-text">Set up your brand</p>
          <p className="mt-1 mb-3 text-[13px] text-text-muted tabular-nums">
            {nav ? `Step ${current} of ${STEPS.length}` : "All steps complete"} · {percent}%
          </p>
          {progressBar}

          <ol className="mt-8">
            {STEPS.map((step, i) => {
              const n = i + 1;
              const state = n < current ? "done" : n === current ? "current" : "todo";
              return (
                <li
                  key={step.title}
                  aria-current={state === "current" ? "step" : undefined}
                  className="relative flex gap-3 pb-7 last:pb-0"
                >
                  {i < STEPS.length - 1 && (
                    <span
                      aria-hidden
                      className={`absolute top-6 bottom-1 left-[10.5px] w-px ${state === "done" ? "bg-text" : "bg-[#d2d2d7] dark:bg-white/10"}`}
                    />
                  )}
                  <span
                    className={`relative grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full text-[11px] font-semibold ${
                      state === "done"
                        ? "bg-text text-paper"
                        : state === "current"
                          ? "bg-text text-paper ring-4 ring-[#d2d2d7]/50 dark:ring-white/10"
                          : "border border-[#d2d2d7] bg-paper text-text-faint dark:border-white/15"
                    }`}
                  >
                    {state === "done" ? <Check className="h-3 w-3" strokeWidth={3} /> : n}
                  </span>
                  <span className="min-w-0">
                    <span
                      className={`block text-sm leading-[22px] ${
                        state === "todo" ? "text-text-muted" : "font-semibold text-text"
                      }`}
                    >
                      {step.title}
                    </span>
                    <span className="block text-[13px] text-text-faint">{step.description}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        </div>

        <p className="mt-auto px-4 sm:px-6 py-5 text-[13px] leading-relaxed text-text-faint">
          You can change any of this later in Settings.
        </p>
      </aside>

      {/* overflow-clip (not hidden) trims the watermark without creating a
          scroll container, so the sticky footer still sticks. */}
      <div className="relative flex min-h-screen flex-col overflow-clip">
        {/* Landing-hero backdrop: soft engine-colour wash + hairline grid fading out from the top. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[520px] opacity-[0.12] blur-[80px] dark:opacity-[0.16]"
          style={{
            backgroundImage:
              "radial-gradient(40% 50% at 20% 0%, var(--color-engine-gemini), transparent 60%), radial-gradient(35% 45% at 85% 5%, var(--color-engine-chatgpt), transparent 60%), radial-gradient(35% 45% at 60% 60%, var(--color-engine-grok), transparent 65%)",
          }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[560px] bg-[linear-gradient(to_right,var(--color-line)_1px,transparent_1px),linear-gradient(to_bottom,var(--color-line)_1px,transparent_1px)] bg-[size:56px_56px] opacity-50 [mask-image:radial-gradient(ellipse_70%_60%_at_50%_0%,black,transparent)]"
        />

        <header className="relative border-b border-line bg-paper lg:hidden">
          <div className="flex items-center justify-between px-5 py-3">
            <Link href="/" className="flex items-center gap-2.5">
              <LogoMark className="h-3 w-auto shrink-0 text-text" />
              <span className="text-sm text-text-muted">
                {nav ? `Step ${current} of ${STEPS.length}` : "Setup complete"}
              </span>
            </Link>
            <Link
              href={`/orgs/${orgId}`}
              aria-label="Exit setup"
              className="grid h-8 w-8 place-items-center rounded-full text-text-muted hover:bg-canvas hover:text-text"
            >
              <X className="h-4 w-4" />
            </Link>
          </div>
          {progressBar}
        </header>

        <main className="relative flex-1 px-5 py-10 sm:px-10 lg:px-16 lg:py-14">
          <div className={`mx-auto ${width}`}>{children}</div>
        </main>

        {nav && (
          <footer className="sticky bottom-0 z-10 border-t border-line bg-paper/90 px-5 py-3.5 backdrop-blur sm:px-10 lg:px-16">
            <div className={`mx-auto flex ${width} items-center justify-between gap-3`}>
              {nav.current > 1 ? (
                <button
                  type="button"
                  onClick={nav.onBack}
                  disabled={!nav.onBack || busy}
                  className="h-10 rounded-full border border-line bg-paper px-5 text-sm font-medium text-text transition-colors hover:bg-canvas disabled:cursor-not-allowed disabled:text-text-faint disabled:hover:bg-paper"
                >
                  Back
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={nav.onNext}
                disabled={!nav.canNext || busy}
                className="group inline-flex h-10 items-center gap-2 rounded-full bg-text pr-4 pl-5 text-sm font-medium text-paper transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-30"
              >
                {busy ? (
                  <>
                    <LoaderCircle className="h-4 w-4 animate-spin" />
                    Working…
                  </>
                ) : (
                  <>
                    {nav.nextLabel ?? "Continue"}
                    <span aria-hidden className="transition-transform group-hover:translate-x-0.5">
                      &gt;
                    </span>
                  </>
                )}
              </button>
            </div>
          </footer>
        )}
      </div>
    </div>
  );
}

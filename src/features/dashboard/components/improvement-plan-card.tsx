import Link from "next/link";
import { ArrowRight, Ban, ChevronDown, Compass, ListChecks, Target, TrendingUp, X } from "lucide-react";
import type { ImprovementPlan, PlanStep } from "@/lib/metrics/improvement-plan";

const TONE: Record<ImprovementPlan["tone"], { icon: string; band: string; label: string }> = {
  top: { icon: "bg-chart-positive/12 text-chart-positive", band: "from-chart-positive/10", label: "You're leading" },
  behind: { icon: "bg-amber-wash text-amber", band: "from-amber/10", label: "Room to move up" },
  absent: { icon: "bg-red-wash text-red", band: "from-red/10", label: "Not named yet" },
};

const percent = (s: string) => {
  const m = s.match(/^(\d+(?:\.\d+)?)%$/);
  return m ? Number(m[1]) : null;
};

/** From -> to as a bar when both ends are percentages, otherwise as plain text. */
function MetricRow({ metric }: { metric: NonNullable<PlanStep["metric"]> }) {
  const from = percent(metric.from);
  const to = percent(metric.to);
  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[12.5px]">
        <span className="text-text-muted">{metric.label}</span>
        <span className="flex items-center gap-1.5 font-semibold tabular-nums">
          <span className="text-text">{metric.from}</span>
          <ArrowRight className="h-3 w-3 text-text-faint" aria-hidden />
          <span className="font-semibold text-signal-strong">{metric.to}</span>
        </span>
      </div>
      {from !== null && to !== null && (
        <div className="relative mt-2 h-2 overflow-hidden rounded-full bg-canvas" aria-hidden>
          <span className="absolute inset-y-0 left-0 rounded-full bg-signal/30" style={{ width: `${Math.min(100, to)}%` }} />
          <span className="absolute inset-y-0 left-0 rounded-full bg-signal" style={{ width: `${Math.min(100, from)}%` }} />
        </div>
      )}
    </div>
  );
}

function Step({ step, index, base, open }: { step: PlanStep; index: number; base: string; open: boolean }) {
  return (
    <li>
      <details open={open} className="group rounded-2xl border border-line bg-paper transition-shadow open:shadow-[0_10px_28px_-20px_rgba(23,26,31,0.45)]">
        <summary className="flex cursor-pointer list-none items-center gap-3 p-4 marker:content-none [&::-webkit-details-marker]:hidden">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-text text-[12.5px] font-semibold text-paper">{index + 1}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-[14.5px] leading-snug font-semibold text-text">{step.title}</span>
            {(step.lift || step.metric) && (
              <span className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11.5px]">
                {step.lift && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-signal-wash px-2 py-0.5 font-semibold text-signal-strong">
                    <TrendingUp className="h-3 w-3" aria-hidden />
                    {step.lift}
                  </span>
                )}
                {step.metric && (
                  <span className="rounded-full bg-canvas px-2 py-0.5 text-text-muted tabular-nums">
                    {step.metric.from} → {step.metric.to}
                  </span>
                )}
              </span>
            )}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-text-faint transition-transform group-open:rotate-180" aria-hidden />
        </summary>

        <div className="border-t border-line px-4 pt-4 pb-4 sm:pl-14">
          <p className="text-[11px] font-semibold tracking-[0.1em] text-text-muted uppercase">What to do</p>
          <ul className="mt-2 space-y-2">
            {step.actions.map((a) => (
              <li key={a} className="flex gap-2.5 text-[13px] leading-snug text-text">
                <span aria-hidden className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-text-faint" />
                <span>{a}</span>
              </li>
            ))}
          </ul>

          <div className="mt-4 rounded-xl border border-signal/20 bg-signal-wash/60 p-3.5">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.1em] text-signal-strong uppercase">
              <Target className="h-3.5 w-3.5" aria-hidden />
              What should change
            </p>
            <p className="mt-1.5 text-[13px] leading-snug text-text">{step.effect}</p>
            {step.metric && <MetricRow metric={step.metric} />}
            <p className="mt-2.5 text-[11.5px] text-text-faint">Run a check after the change to see if it worked.</p>
          </div>

          {step.href && (
            <Link href={`${base}${step.href}`} className="group/link mt-3 inline-flex items-center gap-1 text-[13px] font-medium text-text underline-offset-4 hover:underline">
              {step.cta ?? "Open"}
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover/link:translate-x-0.5" aria-hidden />
            </Link>
          )}
        </div>
      </details>
    </li>
  );
}

/** Where the brand stands after the latest run, what to do about it and what to avoid. */
export function ImprovementPlanCard({ plan, base }: { plan: ImprovementPlan; base: string }) {
  const tone = TONE[plan.tone];
  return (
    <section id="improve" className="surface-panel scroll-mt-24 overflow-hidden" aria-labelledby="improve-heading">
      <div className={`flex flex-wrap items-start gap-4 bg-gradient-to-br ${tone.band} to-transparent p-5 sm:p-6`}>
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${tone.icon}`}>
          <Compass className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-[11px] font-semibold tracking-[0.12em] text-text-muted uppercase">
            How to improve
            <span className="rounded-full bg-paper/80 px-2 py-0.5 tracking-normal normal-case text-text ring-1 ring-line">{tone.label}</span>
          </p>
          <h2 id="improve-heading" className="font-display mt-1 text-xl leading-tight font-semibold tracking-tight text-text sm:text-2xl">
            {plan.headline}
          </h2>
          <p className="mt-1.5 max-w-2xl text-[13.5px] leading-snug text-text-muted">{plan.detail}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2 rounded-xl border border-line bg-paper/80 px-3.5 py-2 backdrop-blur">
          <ListChecks className="h-4 w-4 text-text-muted" aria-hidden />
          <span className="text-[13px] text-text-muted">
            <span className="font-semibold text-text tabular-nums">{plan.steps.length}</span> step{plan.steps.length === 1 ? "" : "s"} for you
          </span>
        </div>
      </div>

      <div className="grid gap-6 border-t border-line p-5 sm:p-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div>
          <h3 className="text-[13px] font-semibold text-text">What to do, in order</h3>
          <ol className="mt-3 space-y-3">
            {plan.steps.map((s, i) => (
              <Step key={s.title} step={s} index={i} base={base} open={i === 0} />
            ))}
          </ol>
        </div>

        <aside className="self-start rounded-2xl border border-red/20 bg-red-wash/40 p-4">
          <h3 className="flex items-center gap-2 text-[13px] font-semibold text-text">
            <Ban className="h-4 w-4 text-red" aria-hidden />
            What not to do
          </h3>
          <ul className="mt-3 space-y-3">
            {plan.avoid.map((a) => (
              <li key={a.title} className="flex gap-2.5">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-red/12 text-red">
                  <X className="h-3 w-3" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] leading-snug font-semibold text-text">{a.title}</p>
                  <p className="mt-0.5 text-[12.5px] leading-snug text-text-muted">{a.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </aside>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-canvas/50 px-5 py-4 sm:px-6">
        <p className="min-w-0 text-[13px] leading-snug text-text-muted">
          These are the top steps from your latest run. The full list adds your site scan results and every proven practice for ranking in AI answers.
        </p>
        <Link
          href={`${base}/improvements`}
          className="group inline-flex h-10 shrink-0 items-center gap-2 rounded-xl bg-text px-4 text-sm font-medium text-paper shadow-[0_8px_20px_-10px_rgba(23,26,31,0.6)] transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-text/30 focus-visible:outline-none"
        >
          <ListChecks className="h-4 w-4" aria-hidden />
          See all required improvements
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </Link>
      </div>
    </section>
  );
}

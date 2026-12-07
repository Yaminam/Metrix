import { Check, ChevronDown } from "lucide-react";
import { Container, Section } from "./landing-ui";
import { Reveal } from "./motion-primitives";
import { PAPER_GRAIN } from "./paper";
import { PricingPlans, type PlanRow } from "./pricing-plans";
import { ADDONS, ANSWER_MEANING, PLAN_DEFS, RUNS_PER_MONTH, TRIAL_DEF, estimateRunCredits, formatUsd, roundedEstimate } from "@/lib/commercials";

export type { PlanRow };

const INCLUDED = [
  "All 5 AI engines, web search and sources",
  "Runs only when you click Run",
  "Mentions, sentiment and position",
  "Share of voice and citations",
  "Opportunities and recommendations",
  "Full run history",
  "Reports, exports and share links",
  "16 markets on every plan",
];

/** What a month of Starter credits buys, drawn as a fuel gauge. */
function CreditGauge() {
  const total = PLAN_DEFS.starter.credits;
  const full = roundedEstimate(estimateRunCredits("full", PLAN_DEFS.starter));
  const standard = roundedEstimate(estimateRunCredits("standard", PLAN_DEFS.starter));
  const left = Math.max(0, total - full - standard);
  const pct = (n: number) => `${(n / total) * 100}%`;

  return (
    <div>
      <div className="flex h-10 overflow-hidden rounded-xl border border-line text-[12px] font-semibold">
        <span className="flex items-center justify-center bg-text px-2 text-paper" style={{ width: pct(full) }}>
          Full run · ~{full}
        </span>
        <span className="flex items-center justify-center border-l border-paper bg-[color-mix(in_srgb,var(--color-text)_55%,transparent)] px-2 text-paper" style={{ width: pct(standard) }}>
          Standard · ~{standard}
        </span>
        {left > 0 && (
          <span className="flex items-center justify-center bg-signal px-1 text-ink" style={{ width: pct(left) }}>
            <span className="truncate">spare</span>
          </span>
        )}
      </div>
      <p className="mt-2 flex justify-between text-[11.5px] text-text-faint tabular-nums">
        <span>0</span>
        <span>
          {total} credits a month on {PLAN_DEFS.starter.name}
        </span>
      </p>
    </div>
  );
}

export function Pricing({
  plans,
  heading = "Start free. Upgrade when the data pays for itself.",
  headingAs = "h2",
}: {
  plans: PlanRow[];
  heading?: string;
  headingAs?: "h1" | "h2";
}) {
  const Heading = headingAs;

  return (
    <Section id="pricing" tone="paper">
      <Container>
        <div className="mx-auto max-w-5xl text-center">
          <p className="text-[11px] font-semibold tracking-[0.16em] text-text-faint uppercase">Pricing</p>
          <Heading className="mt-3 text-[30px] leading-[1.08] font-medium tracking-[-0.025em] text-balance text-text sm:text-[40px] lg:text-[46px] short:lg:text-[36px] short:sm:text-[34px] tiny:text-[25px]">
            {heading}
          </Heading>
          <p className="mx-auto mt-4 max-w-md text-[15px] text-text-muted max-sm:hidden short:hidden">
            Try it free for {TRIAL_DEF.days} days: {TRIAL_DEF.brands} brand, {TRIAL_DEF.prompts} prompts on {TRIAL_DEF.engineName}, no card.
          </p>
        </div>

        <PricingPlans plans={plans} />

        {/* Included everywhere (folded into the panel below on phones) */}
        <Reveal className="mt-8 hidden lg:block short:hidden">
          <ul className="mx-auto flex max-w-4xl flex-wrap justify-center gap-2">
            <li className="inline-flex items-center px-1 text-[12.5px] font-semibold text-text">Every paid plan includes</li>
            {INCLUDED.map((f) => (
              <li key={f} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-3 py-1.5 text-[12.5px] text-text">
                <Check className="h-3.5 w-3.5 text-chart-positive" strokeWidth={3} />
                {f}
              </li>
            ))}
          </ul>
        </Reveal>

        {/* Credits and add-ons: one tidy panel, closed until asked for */}
        <details className="group mx-auto mt-5 max-w-4xl rounded-[20px] border border-line bg-paper open:p-6 sm:mt-6" style={{ backgroundImage: PAPER_GRAIN }}>
          <summary className="flex cursor-pointer list-none items-center justify-center gap-2 px-5 py-3.5 text-[13.5px] font-semibold text-text group-open:mb-5 group-open:p-0 [&::-webkit-details-marker]:hidden">
            <span className="lg:hidden short:inline">What&apos;s included, credits and add-ons</span>
            <span className="hidden lg:inline short:hidden">How credits work, and add-ons</span>
            <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
          </summary>
          <ul className="mb-6 flex flex-wrap gap-2 lg:hidden short:flex">
            {INCLUDED.map((f) => (
              <li key={f} className="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-[12px] text-text">
                <Check className="h-3 w-3 text-chart-positive" strokeWidth={3} />
                {f}
              </li>
            ))}
          </ul>
          <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-10">
            <div>
              <p className="text-[13.5px] leading-relaxed text-text-muted">
                Credits pay for the AI answers. 1 credit is about $0.01. Nothing is spent until you click Run, failed answers are free, and credits
                reset each month. Pro and Advanced run stronger models, so each answer uses more credits.
              </p>
              <p className="mt-3 text-[13px] text-text">{RUNS_PER_MONTH.starter} a month on Starter, {RUNS_PER_MONTH.pro.replace("About ", "")} on Pro and {RUNS_PER_MONTH.advanced.replace("About ", "")} on Advanced. {ANSWER_MEANING}</p>
            </div>
            <CreditGauge />
          </div>
          <p className="mt-5 border-t border-line pt-4 text-[12.5px] text-text-muted">
            Add-ons on paid plans:{" "}
            {ADDONS.map((a, i) => (
              <span key={a.id}>
                {i > 0 && " · "}
                {a.label} <span className="font-semibold text-text">{formatUsd(a.usd)}</span>
              </span>
            ))}
          </p>
        </details>
      </Container>
    </Section>
  );
}

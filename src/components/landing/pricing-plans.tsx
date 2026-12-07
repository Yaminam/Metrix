"use client";

import { useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { Reveal } from "./motion-primitives";
import { TrackedLink } from "./tracked-link";
import { PAPER_GRAIN, PAPER_SHADOW, PAPER_SHADOW_LIFTED } from "./paper";
import { ENGINE_META, MARKETED_ENGINES } from "@/lib/engines";
import { displayModelName, type ModelTier } from "@/lib/engines/model-tiers";
import {
  AGENCY_DEF,
  ANSWER_MEANING,
  PAID_PLAN_ORDER,
  PLAN_DEFS,
  RUNS_PER_MONTH,
  TRIAL_DEF,
  annualSavingUsd,
  formatCredits,
  formatSeats,
  formatUsd,
  type PaidPlanId,
} from "@/lib/commercials";

export type PlanRow = {
  plan: string;
  max_projects: number;
  max_prompts: number;
  max_engines_per_project: number;
  monthly_price_usd: number;
  credits_per_month?: number | null;
  priority_prompts?: number | null;
  /** Workspaces per account (null = unlimited). Competitor Strength is this minus the personal one. */
  max_orgs?: number | null;
  /** Seats per workspace (null = unlimited). */
  max_members?: number | null;
};

type Cycle = "monthly" | "annual";

const TIER_NAME: Record<ModelTier, string> = { cheap: "Fast", upgraded: "Better", latest: "Latest" };

/** The five engines with the model a tier runs, e.g. "GPT-4o mini, Gemini Flash-Lite, ...". */
function modelList(tier: ModelTier): string {
  return MARKETED_ENGINES.map((e) => displayModelName(e, tier)).join(", ");
}

export function PricingPlans({ plans }: { plans: PlanRow[] }) {
  const [cycle, setCycle] = useState<Cycle>("monthly");
  // Below desktop one plan shows at a time, picked from a switcher; Pro first, it is the one most teams choose.
  const [pick, setPick] = useState<PaidPlanId>("pro");
  const annual = cycle === "annual";
  const byPlan = new Map(plans.map((p) => [p.plan, p]));

  return (
    <>
      <div className="mt-6 flex justify-center short:mt-5">
        <div role="group" aria-label="Billing period" className="inline-flex items-center rounded-full border border-line bg-paper p-1 text-[13px] font-semibold">
          {(["monthly", "annual"] as const).map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={cycle === c}
              onClick={() => setCycle(c)}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 transition-colors ${cycle === c ? "bg-text text-paper" : "text-text-muted hover:text-text"}`}
            >
              {c === "monthly" ? "Monthly" : "Annual"}
              {c === "annual" && <span className="rounded-full bg-signal px-1.5 py-px text-[10px] font-bold text-ink">2 months free</span>}
            </button>
          ))}
        </div>
      </div>

      {/* Free trial: one line, not a plan card */}
      <Strip
        className="mt-6"
        label="Free trial"
        text={`${TRIAL_DEF.days} days · ${TRIAL_DEF.brands} brand · ${TRIAL_DEF.prompts} prompts · ChatGPT · ${TRIAL_DEF.credits} credits · no card`}
        cta={{ href: "/signup", label: "Start free", plan: "trial" }}
      />

      <div role="tablist" aria-label="Plan" className="mx-auto mt-5 grid max-w-sm grid-cols-3 gap-1 rounded-2xl border border-line bg-paper p-1 lg:hidden">
        {PAID_PLAN_ORDER.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={pick === id}
            onClick={() => setPick(id)}
            className={`rounded-xl py-2 text-[13.5px] font-semibold transition-colors ${pick === id ? "bg-text text-paper" : "text-text-muted hover:text-text"}`}
          >
            {PLAN_DEFS[id].name}
          </button>
        ))}
      </div>

      <div className="mx-auto mt-5 grid max-w-sm items-stretch gap-5 pt-3 lg:max-w-4xl lg:grid-cols-3">
        {PAID_PLAN_ORDER.map((id, i) => {
          const def = PLAN_DEFS[id];
          const row = byPlan.get(id);
          const prompts = row?.max_prompts ?? def.prompts;
          const credits = row?.credits_per_month ?? def.credits;
          const priority = row?.priority_prompts ?? def.priorityPrompts;
          const strength = row?.max_orgs != null ? row.max_orgs - 1 : def.competitorStrength;
          const seats = row && row.max_members !== undefined ? row.max_members : def.seats;
          const usd = annual ? def.usdAnnual : (row?.monthly_price_usd ?? def.usdMonthly);
          const featured = id === "pro";
          const features: { main: string; sub?: string }[] = [
            { main: `${def.brands} brand` },
            { main: `Competitor Strength ${strength}`, sub: "Extra workspaces for competitors or clients" },
            { main: `${prompts} prompts, ${priority} priority` },
            { main: `${formatCredits(credits)} credits a month`, sub: RUNS_PER_MONTH[id] },
            { main: `5 AI engines: ${MARKETED_ENGINES.map((e) => ENGINE_META[e].label).join(", ")}`, sub: `${TIER_NAME[def.tier]} models` },
            { main: `${formatSeats(seats)} team seat${seats === 1 ? "" : "s"}` },
            { main: def.support },
          ];

          return (
            <Reveal key={id} delay={i * 0.07} className={`h-full ${pick === id ? "max-lg:animate-in max-lg:fade-in max-lg:slide-in-from-bottom-2 max-lg:duration-300" : "max-lg:hidden"}`}>
              <div
                className={`relative flex h-full flex-col rounded-[24px] border bg-paper p-6 transition-transform duration-300 hover:-translate-y-1 short:p-5 ${
                  featured ? `border-text ${PAPER_SHADOW_LIFTED}` : `border-line ${PAPER_SHADOW}`
                }`}
                style={{ backgroundImage: PAPER_GRAIN }}
              >
                {featured && (
                  <span className="absolute -top-3 left-6 rounded-full bg-signal px-3 py-1 text-[11px] font-bold tracking-[0.06em] text-ink uppercase shadow-[0_4px_10px_-4px_rgba(0,0,0,0.3)]">
                    Most popular
                  </span>
                )}

                <p className="text-[17px] font-semibold text-text">{def.name}</p>
                <p className="mt-1 text-[13.5px] text-text-muted short:hidden">{def.blurb}</p>

                <p className="mt-5 flex items-baseline gap-1.5 short:mt-3">
                  <span className="text-[42px] leading-none font-semibold tracking-[-0.04em] text-text tabular-nums short:text-[34px]">{formatUsd(usd)}</span>
                  <span className="text-[13px] text-text-muted">{annual ? "/year" : "/month"}</span>
                </p>
                <p className={`mt-1.5 text-[12.5px] tabular-nums ${annual ? "font-semibold text-chart-positive" : "text-text-faint"}`}>
                  {annual ? `Save ${formatUsd(annualSavingUsd(def))} a year` : `or ${formatUsd(def.usdAnnual)} a year`}
                </p>

                <ul className="mt-6 space-y-3 border-t border-line pt-5 short:mt-4 short:space-y-2 short:pt-4">
                  {features.map((f) => (
                    <li key={f.main} className="flex items-start gap-2.5 text-[13.5px] leading-snug text-text">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-chart-positive" strokeWidth={2.75} />
                      <span>
                        {f.main}
                        {f.sub && <span className="block text-[12px] text-text-faint">{f.sub}</span>}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="mt-auto pt-6 short:pt-4">
                  <TrackedLink
                    href="/signup"
                    eventName="cta_click"
                    eventParams={{ label: "pricing_start_free", plan: id }}
                    className={`group/btn inline-flex h-11 w-full items-center justify-center gap-2 rounded-[14px] text-[14px] font-semibold transition-[transform,box-shadow] duration-100 active:translate-y-[3px] ${
                      featured
                        ? "bg-text text-paper shadow-[0_3px_0_0_#000] active:shadow-none"
                        : "border border-line bg-paper text-text shadow-[0_3px_0_0_var(--color-line)] active:shadow-none"
                    }`}
                  >
                    Start free
                    <ArrowRight className="h-4 w-4 transition-transform group-hover/btn:translate-x-0.5" />
                  </TrackedLink>
                </div>
              </div>
            </Reveal>
          );
        })}
      </div>

      {/* Agency: priced per deal */}
      <Strip
        className="mt-5"
        label={AGENCY_DEF.name}
        text={`Up to ${AGENCY_DEF.brands} brands · unlimited Competitor Strength, prompts and seats · latest models · custom credits`}
        cta={{ href: AGENCY_DEF.contactHref, label: "Talk to us", plan: "agency" }}
      />

      {/* The exact models behind Fast / Better / Latest */}
      <Reveal className="mx-auto mt-5 max-w-4xl">
        <dl className="grid gap-3 text-[12.5px] leading-snug sm:grid-cols-3">
          {([
            ["cheap", "Trial & Starter"],
            ["upgraded", "Pro"],
            ["latest", "Advanced & Agency"],
          ] as const).map(([tier, who]) => (
            <div key={tier} className="rounded-2xl border border-line bg-paper/70 px-4 py-3">
              <dt className="font-semibold text-text">
                {TIER_NAME[tier]} models <span className="font-normal text-text-faint">· {who}</span>
              </dt>
              <dd className="mt-1 text-text-muted">{tier === "cheap" ? `${modelList(tier)} (Trial: ChatGPT only)` : modelList(tier)}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-center text-[11.5px] text-text-faint">{ANSWER_MEANING}</p>
      </Reveal>
    </>
  );
}

function Strip({ label, text, cta, className = "" }: { label: string; text: string; cta: { href: string; label: string; plan: string }; className?: string }) {
  return (
    <Reveal className={`mx-auto max-w-4xl ${className}`}>
      <div className="flex flex-col gap-3 rounded-2xl border border-line bg-paper px-5 py-4 sm:flex-row sm:items-center sm:justify-between" style={{ backgroundImage: PAPER_GRAIN }}>
        <p className="text-[13.5px] leading-snug text-text-muted">
          <span className="mr-2 font-semibold text-text">{label}</span>
          {text}
        </p>
        <TrackedLink
          href={cta.href}
          eventName="cta_click"
          eventParams={{ label: cta.plan === "agency" ? "pricing_talk_to_us" : "pricing_start_free", plan: cta.plan }}
          className="group/btn inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full border border-line bg-paper px-4 text-[13px] font-semibold text-text transition-colors hover:bg-canvas"
        >
          {cta.label}
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover/btn:translate-x-0.5" />
        </TrackedLink>
      </div>
    </Reveal>
  );
}

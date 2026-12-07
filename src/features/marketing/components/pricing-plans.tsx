"use client";

import { useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { Reveal } from "./motion-primitives";
import { TrackedLink } from "./tracked-link";
import { PAPER_GRAIN } from "./paper";
import { ENGINE_META, MARKETED_ENGINES } from "@/config/engines";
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
} from "@/lib/billing/commercials";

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
        <div role="group" aria-label="Billing period" className="mx-hairline inline-flex items-center rounded-full border bg-paper p-1 text-[13px] font-semibold shadow-[0_1px_2px_rgba(23,26,31,0.05)]">
          {(["monthly", "annual"] as const).map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={cycle === c}
              onClick={() => setCycle(c)}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 transition-colors ${cycle === c ? "bg-[#171A1F] text-white dark:bg-white dark:text-[#171A1F]" : "text-text-muted hover:text-text"}`}
            >
              {c === "monthly" ? "Monthly" : "Annual"}
              {c === "annual" && <span className="rounded-full bg-signal px-1.5 py-px text-[10px] font-bold text-white">2 months free</span>}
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

      <div role="tablist" aria-label="Plan" className="mx-hairline mx-auto mt-5 grid max-w-sm grid-cols-3 gap-1 rounded-2xl border bg-paper p-1 lg:hidden">
        {PAID_PLAN_ORDER.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={pick === id}
            onClick={() => setPick(id)}
            className={`rounded-xl py-2 text-[13.5px] font-semibold transition-colors ${pick === id ? "bg-[#171A1F] text-white dark:bg-white dark:text-[#171A1F]" : "text-text-muted hover:text-text"}`}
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
                className={`relative flex h-full flex-col rounded-[24px] p-6 transition-transform duration-300 hover:-translate-y-1 short:p-5 ${
                  featured ? "mx-ink shadow-[0_40px_80px_-40px_rgba(23,26,31,0.8)] ring-1 ring-white/5" : "mx-card"
                }`}
                style={featured ? undefined : { backgroundImage: PAPER_GRAIN }}
              >
                {featured && (
                  <span className="absolute -top-3 left-6 rounded-full bg-[#F05A36] px-3 py-1 text-[11px] font-bold tracking-[0.08em] text-white uppercase shadow-[0_6px_16px_-6px_rgba(240,90,54,0.9)]">
                    Most popular
                  </span>
                )}

                <p className={`font-display text-[19px] font-extrabold tracking-[-0.02em] ${featured ? "text-white" : "text-text"}`}>{def.name}</p>
                <p className={`mt-1 text-[13.5px] short:hidden ${featured ? "text-white/60" : "text-text-muted"}`}>{def.blurb}</p>

                <p className="mt-5 flex items-baseline gap-1.5 short:mt-3">
                  <span className={`mx-display text-[48px] tabular-nums short:text-[38px] ${featured ? "text-white" : "text-text"}`}>{formatUsd(usd)}</span>
                  <span className={`text-[13px] ${featured ? "text-white/60" : "text-text-muted"}`}>{annual ? "/year" : "/month"}</span>
                </p>
                <p
                  className={`mt-1.5 text-[12.5px] tabular-nums ${
                    annual ? `font-semibold ${featured ? "text-[#FF8A6B]" : "text-signal-strong"}` : featured ? "text-white/45" : "text-text-faint"
                  }`}
                >
                  {annual ? `Save ${formatUsd(annualSavingUsd(def))} a year` : `or ${formatUsd(def.usdAnnual)} a year`}
                </p>

                <ul className={`mt-6 space-y-3 border-t pt-5 short:mt-4 short:space-y-2 short:pt-4 ${featured ? "border-white/10" : "mx-hairline"}`}>
                  {features.map((f) => (
                    <li key={f.main} className={`flex items-start gap-2.5 text-[13.5px] leading-snug ${featured ? "text-white" : "text-text"}`}>
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#F05A36]" strokeWidth={2.75} />
                      <span>
                        {f.main}
                        {f.sub && <span className={`block text-[12px] ${featured ? "text-white/45" : "text-text-faint"}`}>{f.sub}</span>}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="mt-auto pt-6 short:pt-4">
                  <TrackedLink
                    href="/signup"
                    eventName="cta_click"
                    eventParams={{ label: "pricing_start_free", plan: id }}
                    className={`group/btn inline-flex h-11 w-full items-center justify-center gap-2 rounded-full text-[14px] font-semibold transition-[transform,box-shadow,background-color] duration-150 active:scale-[0.98] ${
                      featured
                        ? "bg-[#F05A36] text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.3),0_14px_30px_-14px_rgba(240,90,54,0.9)] hover:bg-[#E14E2B]"
                        : "mx-hairline border bg-paper text-text hover:border-text/30"
                    }`}
                  >
                    Start free
                    <ArrowRight className={`h-4 w-4 transition-transform group-hover/btn:translate-x-0.5 ${featured ? "" : "text-signal"}`} />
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
            <div key={tier} className="mx-hairline rounded-2xl border bg-paper/70 px-4 py-3">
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
      <div className="mx-card flex flex-col gap-3 !rounded-2xl px-5 py-4 sm:flex-row sm:items-center sm:justify-between" style={{ backgroundImage: PAPER_GRAIN }}>
        <p className="text-[13.5px] leading-snug text-text-muted">
          <span className="mr-2 inline-flex items-center gap-2 font-bold text-text">
            <span aria-hidden className="h-2 w-2 rounded-[2px] bg-signal" />
            {label}
          </span>
          {text}
        </p>
        <TrackedLink
          href={cta.href}
          eventName="cta_click"
          eventParams={{ label: cta.plan === "agency" ? "pricing_talk_to_us" : "pricing_start_free", plan: cta.plan }}
          className="group/btn inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#171A1F] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#2b3038] dark:bg-white dark:text-[#171A1F]"
        >
          {cta.label}
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover/btn:translate-x-0.5" />
        </TrackedLink>
      </div>
    </Reveal>
  );
}

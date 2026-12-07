"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, CalendarClock, Check, RefreshCw, ShieldCheck, X } from "lucide-react";
import { ChangePlanButton, SubscribeButton } from "./dodo-pay";
import { UpgradeRequestButton } from "./upgrade-request-button";
import { EngineLogo } from "@/components/brand/engine-logo";
import { ENGINE_META, MARKETED_ENGINES, visibleEngineLimit } from "@/config/engines";
import { AGENCY_DEF, ANSWER_MEANING, PLAN_DEFS, RUNS_PER_MONTH, TRIAL_DEF, formatCredits, formatSeats, type PaidPlanId } from "@/lib/billing/commercials";
import { displayModelName, tierForPlan, type ModelTier } from "@/lib/engines/model-tiers";
import type { PlanAction } from "@/server/billing/dodo/rules";

type BillingCycle = "monthly" | "annual";

export type BillingPlan = {
  plan: string;
  max_projects: number;
  max_prompts: number;
  max_engines_per_project: number;
  monthly_price_usd: number;
  credits_per_month: number | null;
  priority_prompts: number | null;
  /** Workspaces per account (null = unlimited); Competitor Strength is this minus the personal one. */
  max_orgs?: number | null;
  /** Seats per workspace (null = unlimited). */
  max_members?: number | null;
  /** What this card offers, per billing period (subscribe, upgrade, downgrade, ...). */
  actions: Record<BillingCycle, PlanAction>;
  /** The running subscription's billing period: plan changes keep it. */
  lockedCycle: BillingCycle | null;
};

const PLANS_HASH = "#plans";

// The plan picker opens on #plans, so any "Explore plans" link (here, on the dashboard, in emails) opens it.
function subscribeHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}
const plansHashOpen = () => window.location.hash === PLANS_HASH;

function openPlans() {
  window.location.hash = PLANS_HASH;
}
function closePlans() {
  // Drop the hash without adding a history entry or jumping the page.
  window.history.replaceState(null, "", window.location.pathname + window.location.search);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

function money(n: number) {
  return `$${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}

export function BillingPlans({ accountId, currentPlan, plans, initialCycle = "monthly" }: {
  accountId: string;
  currentPlan: string;
  plans: BillingPlan[];
  initialCycle?: BillingCycle;
}) {
  const open = useSyncExternalStore(subscribeHash, plansHashOpen, () => false);

  return (
    <>
      <PlansTeaser currentPlan={currentPlan} plans={plans} />
      {open && <PlansDialog accountId={accountId} currentPlan={currentPlan} plans={plans} initialCycle={initialCycle} />}
    </>
  );
}

/** A compact strip on the billing page; the full comparison lives in the dialog. */
function PlansTeaser({ currentPlan, plans }: { currentPlan: string; plans: BillingPlan[] }) {
  if (plans.length === 0) return null;
  return (
    <section aria-labelledby="plans-teaser-heading" className={`rounded-[24px] border border-line bg-paper p-6 sm:p-7 ${PAPER_SHADOW}`}>
      <div className="flex flex-wrap items-center justify-between gap-5">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-[0.16em] text-text-faint uppercase">Plans</p>
          <h2 id="plans-teaser-heading" className="mt-2 text-[22px] font-semibold tracking-[-0.025em] text-text">Room to grow, whenever you need it.</h2>
          <p className="mt-1 text-[13px] text-text-muted">All five AI engines on every plan. Annual billing gets two months free.</p>
        </div>
        <button type="button" onClick={openPlans} className="group inline-flex h-11 shrink-0 items-center gap-2 rounded-[14px] bg-text px-5 text-[14px] font-semibold text-paper shadow-[0_3px_0_0_#000] transition-[transform,box-shadow] duration-100 active:translate-y-[3px] active:shadow-none">
          Compare plans<ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </button>
      </div>
      <ul className="mt-6 grid gap-2 sm:grid-cols-3">
        {plans.map((plan) => {
          const current = plan.plan === currentPlan;
          const def = PLAN_DEFS[plan.plan as PaidPlanId];
          return (
            <li key={plan.plan}>
              <button type="button" onClick={openPlans} className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-colors hover:border-text-faint ${current ? "border-chart-positive/35 bg-chart-positive/5" : "border-line bg-canvas/40"}`}>
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-semibold text-text">{def?.name ?? plan.plan}</span>
                  <span className="mt-0.5 block text-[11.5px] text-text-muted">Competitor Strength {competitorStrength(plan)} · {plan.max_prompts} prompts</span>
                </span>
                {current ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-paper px-2 py-0.5 text-[10.5px] font-semibold text-chart-positive ring-1 ring-chart-positive/25"><Check className="h-3 w-3" />Current</span>
                ) : (
                  <span className="shrink-0 text-[14px] font-semibold text-text tabular-nums">{money(Number(plan.monthly_price_usd))}<span className="text-[11px] font-normal text-text-muted">/mo</span></span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function PlansDialog({ accountId, currentPlan, plans, initialCycle }: {
  accountId: string;
  currentPlan: string;
  plans: BillingPlan[];
  initialCycle: BillingCycle;
}) {
  const [cycle, setCycle] = useState<BillingCycle>(initialCycle);
  // Picking a plan swaps the grid for its checkout, so the cards stay short and even.
  const [selected, setSelected] = useState<string | null>(null);
  const chosen = plans.find((p) => p.plan === selected) ?? null;
  // Online checkout is on when any card offers a real purchase; otherwise every card is "Talk to us".
  const online = plans.some((p) => Object.values(p.actions).some((a) => a.kind === "subscribe" || a.kind === "upgrade" || a.kind === "downgrade"));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closePlans();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="plans-heading">
      <div aria-hidden onClick={closePlans} className="modal-signal-overlay plans-overlay fixed inset-0 backdrop-blur-[8px]" />

      <section id="plans" className="plans-sheet relative flex max-h-[calc(100dvh-1rem)] w-full max-w-[1120px] flex-col overflow-hidden rounded-[24px] border border-white/10 bg-paper text-text shadow-[0_50px_140px_-30px_rgba(8,9,13,0.75)] sm:max-h-[calc(100dvh-2rem)] sm:rounded-[30px]">
        <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-72 max-w-3xl rounded-full bg-[radial-gradient(closest-side,rgba(240,90,54,0.22),transparent)] blur-2xl" />

        <button type="button" onClick={closePlans} aria-label="Close plans" className="absolute top-4 right-4 z-10 grid h-9 w-9 place-items-center rounded-full border border-line bg-paper/80 text-text-muted backdrop-blur transition-colors hover:text-text">
          <X className="h-4 w-4" />
        </button>

        {chosen ? (
          <Checkout plan={chosen} accountId={accountId} cycle={cycle} onBack={() => setSelected(null)} />
        ) : (
          <>
            <header className="relative flex shrink-0 flex-col items-center px-6 pt-8 text-center sm:pt-10 [@media(max-height:760px)]:pt-6">
              <p className="text-[11px] font-semibold tracking-[0.18em] text-text-faint uppercase">Plans & pricing</p>
              <h2 id="plans-heading" className="font-display mt-3 text-[26px] leading-[1.08] font-semibold tracking-[-0.045em] text-balance sm:text-[34px]">
                Find the right fit for your team.
              </h2>
              <p className="mt-2 flex flex-wrap items-center justify-center gap-2 text-[13.5px] text-text-muted [@media(max-height:760px)]:hidden">
                <span className="flex -space-x-1.5">
                  {MARKETED_ENGINES.map((id) => (
                    <span key={id} className="grid h-5 w-5 place-items-center rounded-full border border-line bg-paper"><EngineLogo id={id} variant="brand" className="h-2.5 w-2.5" /></span>
                  ))}
                </span>
                All five AI engines on every plan. Free trial: {TRIAL_DEF.days} days, {TRIAL_DEF.prompts} prompts on {TRIAL_DEF.engineName}.
              </p>
              <CycleToggle cycle={cycle} onChange={setCycle} />
            </header>

            <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pt-7 pb-5 sm:px-6 [@media(max-height:760px)]:pt-5">
              <div className="mx-auto grid max-w-[980px] items-stretch gap-4 lg:grid-cols-3">
                {plans.map((plan) => (
                  <PlanCard key={plan.plan} accountId={accountId} plan={plan} currentPlan={currentPlan} cycle={cycle} onSelect={() => setSelected(plan.plan)} />
                ))}
                {plans.length === 0 && <div className="rounded-2xl border border-line p-6 text-sm text-text-muted lg:col-span-3">Plans are temporarily unavailable. <Link href="/contact" className="font-medium text-text underline">Contact us</Link> for plan options.</div>}
              </div>

              <div className="mx-auto mt-4 flex max-w-[980px] flex-col gap-3 rounded-2xl border border-line bg-paper px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-[13px] leading-snug text-text-muted">
                  <span className="mr-2 font-semibold text-text">{AGENCY_DEF.name}</span>
                  Up to {AGENCY_DEF.brands} brands · unlimited Competitor Strength, prompts and seats · latest models · custom credits
                </p>
                <UpgradeRequestButton accountId={accountId} plan="agency" cycle={cycle} className="shrink-0 sm:w-40" />
              </div>

              <dl className="mx-auto mt-4 grid max-w-[980px] gap-3 text-[12px] leading-snug sm:grid-cols-3">
                {([
                  ["cheap", "Trial & Starter"],
                  ["upgraded", "Pro"],
                  ["latest", "Advanced & Agency"],
                ] as const).map(([tier, who]) => (
                  <div key={tier} className="rounded-2xl border border-line bg-canvas/40 px-4 py-3">
                    <dt className="font-semibold text-text">{TIER_NAME[tier]} models <span className="font-normal text-text-faint">· {who}</span></dt>
                    <dd className="mt-1 text-text-muted">{MARKETED_ENGINES.map((e) => displayModelName(e, tier)).join(", ")}</dd>
                  </div>
                ))}
              </dl>
              <p className="mx-auto mt-3 max-w-[980px] text-center text-[11.5px] text-text-faint">{ANSWER_MEANING}</p>
            </div>
          </>
        )}

        <footer className="relative flex shrink-0 flex-wrap items-center justify-center gap-x-6 gap-y-1 border-t border-line bg-canvas/40 px-6 py-3 text-[12px] text-text-muted">
          {online ? (
            <>
              <span className="flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5" />Secure checkout by Dodo Payments</span>
              <span>Prices in USD · tax added at checkout</span>
            </>
          ) : (
            <span>Prices in USD. Press Talk to us on a plan and our team will contact you to set it up.</span>
          )}
          <Link href="/contact" className="font-medium text-text underline-offset-4 hover:underline">Need an invoice or a custom plan?</Link>
        </footer>
      </section>
    </div>
  );
}

function CycleToggle({ cycle, onChange }: { cycle: BillingCycle; onChange: (c: BillingCycle) => void }) {
  return (
    <div role="group" aria-label="Plan billing period" className="mt-5 inline-flex gap-1 rounded-full border border-line bg-canvas/80 p-1 [@media(max-height:760px)]:mt-4">
      {(["monthly", "annual"] as const).map((period) => (
        <button key={period} type="button" aria-pressed={cycle === period} onClick={() => onChange(period)}
          className={`inline-flex h-9 items-center gap-2 rounded-full px-5 text-[13px] font-medium transition-all ${cycle === period ? "bg-text text-paper shadow-[0_6px_16px_-6px_rgba(0,0,0,0.5)]" : "text-text-muted hover:text-text"}`}>
          {period === "monthly" ? "Monthly" : "Annual"}
          {period === "annual" && <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${cycle === "annual" ? "bg-paper/15 text-paper" : "bg-chart-positive/12 text-chart-positive"}`}>2 months free</span>}
        </button>
      ))}
    </div>
  );
}

/** Extra workspaces on top of the personal one. */
function competitorStrength(plan: BillingPlan): number {
  const def = PLAN_DEFS[plan.plan as PaidPlanId];
  return plan.max_orgs != null ? plan.max_orgs - 1 : (def?.competitorStrength ?? 0);
}

const TIER_NAME: Record<ModelTier, string> = { cheap: "Fast", upgraded: "Better", latest: "Latest" };
const PAPER_SHADOW = "shadow-[0_20px_40px_-32px_rgba(0,0,0,0.35)]";
const PAPER_SHADOW_LIFTED = "shadow-[0_34px_70px_-36px_rgba(0,0,0,0.5)]";

function planFacts(plan: BillingPlan) {
  const def = PLAN_DEFS[plan.plan as PaidPlanId];
  const monthly = Number(plan.monthly_price_usd);
  const annual = def?.usdAnnual ?? monthly * 12;
  const seats = plan.max_members !== undefined ? plan.max_members : (def?.seats ?? null);
  const tier = tierForPlan(plan.plan);
  const features: { main: string; sub?: string }[] = [
    { main: "1 brand" },
    { main: `Competitor Strength ${competitorStrength(plan)}`, sub: "Extra workspaces for competitors or clients" },
    { main: `${plan.max_prompts} prompts, ${plan.priority_prompts ?? def?.priorityPrompts ?? 0} priority` },
    { main: `${formatCredits(Number(plan.credits_per_month ?? def?.credits ?? 0))} credits a month`, sub: def ? RUNS_PER_MONTH[plan.plan as PaidPlanId] : undefined },
    { main: `${visibleEngineLimit(plan.max_engines_per_project)} AI engines: ${MARKETED_ENGINES.map((e) => ENGINE_META[e].label).join(", ")}`, sub: `${TIER_NAME[tier]} models` },
    { main: `${formatSeats(seats)} team seat${seats === 1 ? "" : "s"}` },
    { main: def?.support ?? "Email support" },
  ];
  return { def, monthly, annual, features };
}

function PlanCard({ accountId, plan, currentPlan, cycle, onSelect }: {
  accountId: string;
  plan: BillingPlan;
  currentPlan: string;
  cycle: BillingCycle;
  onSelect: () => void;
}) {
  const { def, monthly, annual, features } = planFacts(plan);
  const current = currentPlan === plan.plan;
  // One card is highlighted: the customer's own plan when they pay, Pro on the free trial.
  const featured = currentPlan !== "trial" ? current : plan.plan === "pro";
  const paymentCycle = plan.lockedCycle ?? cycle;
  const action = plan.actions[paymentCycle];
  const name = def?.name ?? plan.plan;
  const button = "group/btn inline-flex h-11 w-full items-center justify-center gap-2 rounded-[14px] text-[14px] font-semibold transition-[transform,box-shadow] duration-100 active:translate-y-[3px] active:shadow-none";
  const solid = `${button} bg-text text-paper shadow-[0_3px_0_0_#000]`;
  const outline = `${button} border border-line bg-paper text-text shadow-[0_3px_0_0_var(--color-line)]`;

  // A subscription to start ("subscribe") reads as upgrade / downgrade / auto-renew depending on the plan running now.
  const intent = action.kind === "subscribe" ? action.intent : action.kind;
  const box = "flex h-11 items-center justify-center gap-2 rounded-[14px] border border-line bg-canvas text-[13px] font-medium text-text";
  const currentBox = <div className={box}><Check className="h-4 w-4 text-chart-positive" />Your current plan</div>;

  const cta =
    intent === "renew" ? (
      <div>
        {currentBox}
        <button type="button" onClick={onSelect} className="mt-2 flex w-full items-center justify-center gap-1.5 text-[12.5px] font-medium text-text-muted underline-offset-4 hover:text-text hover:underline">
          <RefreshCw className="h-3.5 w-3.5" />Turn on auto-renew
        </button>
      </div>
    ) : intent === "new" || intent === "upgrade" || intent === "downgrade" ? (
      <button type="button" onClick={onSelect} className={intent === "downgrade" ? outline : solid}>
        {intent === "new" ? `Choose ${name}` : intent === "upgrade" ? `Upgrade to ${name}` : `Downgrade to ${name}`}
        {intent === "upgrade" ? <ArrowUpRight className="h-4 w-4" /> : intent === "downgrade" ? <ArrowDownRight className="h-4 w-4" /> : <ArrowRight className="h-4 w-4 transition-transform group-hover/btn:translate-x-0.5" />}
      </button>
    ) : action.kind === "current" || (current && action.kind === "contact") ? (
      currentBox
    ) : action.kind === "scheduled" ? (
      <div className={box}><CalendarClock className="h-4 w-4" />Starts next billing date</div>
    ) : (
      <UpgradeRequestButton accountId={accountId} plan={plan.plan} cycle={paymentCycle} />
    );

  return (
    <article className={`relative flex min-w-0 flex-col rounded-[24px] border bg-paper p-6 transition-transform duration-300 hover:-translate-y-0.5 [@media(max-height:760px)]:p-5 ${featured ? `border-text ${PAPER_SHADOW_LIFTED}` : `border-line ${PAPER_SHADOW}`}`}>
      {current ? (
        <span className="absolute -top-3 left-6 inline-flex items-center gap-1 rounded-full bg-chart-positive px-3 py-1 text-[11px] font-bold tracking-[0.06em] text-white uppercase"><Check className="h-3 w-3" strokeWidth={3} />Your plan</span>
      ) : featured ? (
        <span className="absolute -top-3 left-6 rounded-full bg-signal px-3 py-1 text-[11px] font-bold tracking-[0.06em] text-ink uppercase shadow-[0_4px_10px_-4px_rgba(0,0,0,0.3)]">Most popular</span>
      ) : null}

      <h3 className="text-[17px] font-semibold text-text">{name}</h3>
      <p className="mt-1 text-[13px] text-text-muted [@media(max-height:700px)]:hidden">{def?.blurb}</p>

      <p className="mt-5 flex items-baseline gap-1.5 [@media(max-height:760px)]:mt-3">
        <span className="font-display text-[42px] leading-none font-semibold tracking-[-0.04em] text-text tabular-nums [@media(max-height:760px)]:text-[36px]">{money(paymentCycle === "annual" ? annual : monthly)}</span>
        <span className="text-[13px] text-text-muted">{paymentCycle === "annual" ? "/year" : "/month"}</span>
      </p>
      <p className={`mt-1.5 text-[12.5px] tabular-nums ${paymentCycle === "annual" ? "font-semibold text-chart-positive" : "text-text-faint"}`}>
        {paymentCycle === "annual" ? `Save ${money(Math.round(monthly * 12 - annual))} a year` : `or ${money(annual)} a year`}
      </p>
      {plan.lockedCycle && cycle !== plan.lockedCycle && <p className="mt-1.5 text-[11px] text-amber">Shown {plan.lockedCycle}: plan changes keep your billing period.</p>}

      <ul className="mt-5 space-y-3 border-t border-line pt-5 [@media(max-height:760px)]:mt-4 [@media(max-height:760px)]:space-y-2 [@media(max-height:760px)]:pt-4">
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

      <div className="mt-auto pt-6 [@media(max-height:760px)]:pt-4">{cta}</div>
    </article>
  );
}

/** Second step: the chosen plan on the left, what happens and the button on the right. */
function Checkout({ plan, accountId, cycle, onBack }: {
  plan: BillingPlan;
  accountId: string;
  cycle: BillingCycle;
  onBack: () => void;
}) {
  const { def, monthly, annual, features } = planFacts(plan);
  const paymentCycle = plan.lockedCycle ?? cycle;
  const action = plan.actions[paymentCycle];
  const name = def?.name ?? plan.plan;
  const price = `$${(paymentCycle === "annual" ? annual : monthly).toLocaleString("en-US")} / ${paymentCycle === "annual" ? "year" : "month"}`;
  const deferredUntil =
    action.kind === "subscribe" && action.startsOn
      ? new Date(`${action.startsOn}T00:00:00Z`).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
      : null;

  const intent = action.kind === "subscribe" ? action.intent : action.kind;
  const every = paymentCycle === "annual" ? "year" : "month";
  const limits = `${name} includes ${plan.max_orgs ?? plan.max_projects} workspace${(plan.max_orgs ?? plan.max_projects) === 1 ? "" : "s"} (1 brand each) and ${plan.max_prompts} prompts. If you track more, remove some before the switch.`;
  const title =
    intent === "upgrade" ? `Upgrade to ${name}` : intent === "downgrade" ? `Switch to ${name}` : intent === "renew" ? "Turn on auto-renew" : `Start your ${name} plan`;
  const steps: string[] =
    action.kind === "upgrade"
      ? [
          "You move to the new plan right away, with its full credit allowance for this billing period.",
          "You're charged only the prorated difference for the rest of this period, plus any tax.",
          `Your renewal date stays the same. After that you pay ${price}.`,
        ]
      : action.kind === "downgrade"
        ? ["Nothing is charged now. You keep your current plan until your next billing date.", `From then on you pay ${price}.`, limits]
        : intent === "upgrade"
          ? [
              `You pay ${price} now on Dodo Payments' secure checkout, plus any tax for where you are.`,
              `${name} starts today with its full credit allowance. Your current plan ends today.`,
              `It renews every ${every} from today. Turn auto-renew off any time from Billing.`,
            ]
          : intent === "downgrade"
            ? [
                deferredUntil ? `Nothing is charged now. You keep your current plan until ${deferredUntil}.` : "You finish on Dodo Payments' secure checkout.",
                `${deferredUntil ? `From ${deferredUntil}` : "From then on"} you're on ${name} at ${price}, renewing automatically.`,
                limits,
              ]
            : intent === "renew"
              ? [
                  deferredUntil ? `Nothing is charged now. Your current term runs until ${deferredUntil}.` : "You finish on Dodo Payments' secure checkout.",
                  `${deferredUntil ? `On ${deferredUntil}` : "From then on"} you're charged ${price}, then every ${every}, so your plan never lapses.`,
                  "Turn auto-renew off any time from Billing.",
                ]
              : [
                  "You'll finish on Dodo Payments' secure checkout. Tax is added based on where you are.",
                  `Renews automatically every ${every}. Turn auto-renew off any time from Billing.`,
                  "Your plan and credits are active as soon as the payment goes through.",
                ];
  const subscribeLabel = intent === "upgrade" ? "Upgrade and pay" : deferredUntil ? (intent === "renew" ? "Set up auto-renew" : "Schedule the switch") : "Continue to payment";

  return (
    <div className="plans-step relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-6 pb-6 sm:px-8 sm:pt-8">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-text-muted transition-colors hover:text-text">
        <ArrowLeft className="h-4 w-4" />All plans
      </button>
      <h2 id="plans-heading" className="font-display mt-3 text-[26px] font-semibold tracking-[-0.04em] sm:text-[30px]">{title}</h2>

      <div className="mt-6 grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="relative overflow-hidden rounded-[22px] bg-[#171A1F] p-6 text-white ring-1 ring-white/10 sm:p-7">
          <div aria-hidden className="pointer-events-none absolute -top-24 -right-20 h-64 w-64 rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--color-engine-gemini)_45%,transparent),transparent_65%)] opacity-60 blur-2xl" />
          <p className="relative text-[11px] font-semibold tracking-[0.16em] text-white/50 uppercase">{paymentCycle === "annual" ? "Annual plan" : "Monthly plan"}</p>
          <p className="font-display relative mt-2 text-[28px] font-semibold tracking-tight capitalize">{plan.plan}</p>
          <div className="relative mt-4">
            <p className="flex items-baseline gap-1.5"><span className="font-display text-[42px] leading-none font-semibold tracking-[-0.04em] tabular-nums">{money(paymentCycle === "annual" ? annual : monthly)}</span><span className="text-[13px] text-white/55">{paymentCycle === "annual" ? "/year" : "/month"}</span></p>
            <p className="mt-2 text-[12px] text-white/55">Plus tax where it applies</p>
          </div>
          <ul className="relative mt-6 grid gap-2.5 border-t border-white/10 pt-5 text-[13px] text-white/90 sm:grid-cols-2">
            {features.map((f) => (
              <li key={f.main} className="flex items-start gap-2.5"><Check className="mt-0.5 h-4 w-4 shrink-0 text-[#FF9A7E]" strokeWidth={2.5} /><span>{f.main}{f.sub && <span className="block text-[12px] text-white/45">{f.sub}</span>}</span></li>
            ))}
          </ul>
        </div>

        <div className="flex flex-col rounded-[22px] border border-line bg-paper p-6 sm:p-7">
          <p className="text-[14px] font-semibold">What happens next</p>
          <ol className="mt-4 space-y-3 text-[13px] leading-5 text-text-muted">
            {steps.map((step, i) => (
              <li key={step} className="flex gap-3">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-canvas text-[11px] font-semibold text-text ring-1 ring-line">{i + 1}</span>
                {step}
              </li>
            ))}
          </ol>
          <div className="mt-auto pt-6">
            {action.kind === "subscribe" ? (
              <SubscribeButton accountId={accountId} plan={plan.plan} cycle={paymentCycle} label={subscribeLabel} deferredUntil={deferredUntil} />
            ) : action.kind === "upgrade" || action.kind === "downgrade" ? (
              <ChangePlanButton accountId={accountId} plan={plan.plan} kind={action.kind} label={action.kind === "upgrade" ? `Upgrade and pay the difference` : `Schedule the switch`} />
            ) : (
              <Link href="/contact" className="flex h-11 items-center justify-center gap-2 rounded-xl bg-text text-[13px] font-semibold text-paper">Talk to us<ArrowRight className="h-4 w-4" /></Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

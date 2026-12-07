import Link from "next/link";
import { ArrowDownRight, ArrowRight, ArrowUpRight, CalendarDays, Check, ChevronDown, Coins, CreditCard, FileText, Gauge, Layers, LifeBuoy, MessageSquare, ShieldCheck, Sparkles, Users, Zap } from "lucide-react";
import { BillingPlans, type BillingPlan } from "./billing-plans";
import { AddonPay, CheckoutReturn, SubscriptionStatus, type CheckoutReturnParams, type LiveSubscription } from "./dodo-pay";
import { EngineLogo } from "@/components/brand/engine-logo";
import { MARKETED_ENGINES } from "@/config/engines";
import { ADDONS, PLAN_DEFS, RUN_TYPE_COPY, TRIAL_DEF, estimateRunCredits, formatCredits, roundedEstimate, type PaidPlanId } from "@/lib/billing/commercials";
import { ENGINE_CREDITS_PER_ANSWER } from "@/lib/billing/credits";
import { RUN_KINDS } from "@/lib/runs/plan";
import type { SubscriptionState } from "@/server/billing/subscription";
import type { CreditsSummary } from "@/server/runs/progress";

type Payment = { id: string; months_covered: number; amount_usd: number | null; amount_inr_paise: number | null; method: string; period_from: string; period_to: string; created_at: string };
type HistoryRow = { id: string; description: string; date: string; status: string; amount: string };

export type BillingViewProps = {
  accountId: string;
  /** Under the plan name, e.g. "Shared by your 3 workspaces". */
  scopeLabel: string;
  /** Set when the viewer is not the person who pays: their email, or null if unknown. */
  billedTo?: { email: string | null } | null;
  currentPlan: string;
  trialDaysLeft: number | null;
  subscription: SubscriptionState | null;
  cycle: CreditsSummary | null;
  credits: { allowance: number; used: number; held: number; remaining: number };
  usage: { brands: number; brandLimit: number | null; prompts: number; promptLimit: number | null; checks: number; checksDelta: number | null; spend: number; spendDelta: number | null };
  plans: BillingPlan[];
  canPay: boolean;
  payments: Payment[];
  /** Online payments, newest first (Dodo, plus any earlier Razorpay ones). */
  history: HistoryRow[];
  /** Credit top-ups that can be bought online. */
  addons: { id: string; label: string; price: string }[];
  subscriptionLive: LiveSubscription | null;
  /** Set when Dodo has just sent the customer back from checkout. */
  checkoutReturn?: CheckoutReturnParams | null;
};

const panel = "surface-panel";
const button = "inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-line bg-paper px-4 text-[13px] font-medium text-text transition-colors hover:bg-canvas";

function dateLabel(value: string | null | undefined) {
  if (!value) return "—";
  return new Date(`${value.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

function Meter({ value, limit, label }: { value: number; limit: number | null; label: string }) {
  if (!limit || limit < 0) return null;
  const percent = Math.min(100, Math.max(0, Math.round(value / limit * 100)));
  return <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="mt-4 h-1.5 overflow-hidden rounded-full bg-canvas"><div className={`h-full rounded-full ${percent >= 90 ? "bg-amber" : "bg-text/75"}`} style={{ width: `${percent}%` }} /></div>;
}

function Trend({ value, lowerIsBetter = false }: { value: number | null; lowerIsBetter?: boolean }) {
  if (value === null) return null;
  const positive = lowerIsBetter ? value <= 0 : value >= 0;
  const Icon = value >= 0 ? ArrowUpRight : ArrowDownRight;
  return <span className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-medium tabular-nums ${positive ? "bg-signal-wash text-signal-strong" : "bg-amber-wash text-amber"}`}><Icon className="h-3 w-3" />{Math.abs(value)}%</span>;
}

export function BillingView({ accountId, scopeLabel, billedTo, currentPlan, trialDaysLeft, subscription: sub, cycle, credits, usage, plans, canPay, payments, history, addons, subscriptionLive, checkoutReturn }: BillingViewProps) {
  const isTrial = currentPlan === "trial";
  const activeSubscription = sub && sub.status !== "none" ? sub : null;
  // Agency runs the same models as Advanced, so its run estimates use Advanced.
  const def = PLAN_DEFS[(currentPlan in PLAN_DEFS ? currentPlan : currentPlan === "agency" ? "advanced" : "starter") as PaidPlanId];
  const usedPercent = credits.allowance > 0 ? Math.min(100, Math.max(0, (credits.allowance - credits.remaining) / credits.allowance * 100)) : 0;
  const remainingPercent = Math.round(100 - usedPercent);
  const lowCredits = credits.allowance > 0 && usedPercent >= 90;
  const statusLabel = activeSubscription
    ? { active: "Active", due_soon: "Renewal due soon", grace: "Payment overdue", expired: "Subscription lapsed", none: "" }[activeSubscription.status]
    : isTrial ? (trialDaysLeft === 0 ? "Trial ended" : "Free trial") : "Current plan";
  const needsAttention = activeSubscription && activeSubscription.status !== "active";
  // Online orders and subscription records describe the same payment after confirmation.
  // Keep them in separate views so the same charge never appears twice in one list.
  const historyCount = history.length + payments.length;
  return (
    <div className="mx-auto max-w-[1320px] space-y-9 pb-6 sm:space-y-11">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-text-muted"><CreditCard className="h-3.5 w-3.5" />Account billing</p>
          <h1 className="font-display mt-2 text-[32px] font-semibold leading-tight tracking-[-0.045em] text-text sm:text-[38px]">Plans & billing</h1>
          <p className="mt-2 text-[14px] text-text-muted">One plan and one credit balance for all your workspaces.</p>
        </div>
        <div className="flex gap-2">
          <Link href="/contact" className={button}><LifeBuoy className="h-4 w-4" />Get help</Link>
          <a href="#plans" className="inline-flex h-10 items-center gap-2 rounded-xl bg-text px-4 text-[13px] font-medium text-paper transition-opacity hover:opacity-90">Explore plans<ArrowRight className="h-4 w-4" /></a>
        </div>
      </header>

      {checkoutReturn && <CheckoutReturn accountId={accountId} params={checkoutReturn} />}

      {billedTo && (
        <p className="rounded-2xl border border-line bg-canvas/60 px-5 py-4 text-[13px] leading-6 text-text-muted">
          This workspace is billed to <span className="font-medium text-text">{billedTo.email ?? "its owner"}</span>. They manage the plan and payments; the plan and credits below are shared across their workspaces.
        </p>
      )}

      <section aria-label="Current plan and credit balance" className="grid gap-4 lg:grid-cols-[1fr_1.15fr]">
        <div className="relative flex min-w-0 flex-col overflow-hidden rounded-[24px] border border-line bg-paper/80 p-6 text-text shadow-[0_12px_36px_-24px_rgba(0,0,0,0.45)] sm:p-7">
          <div aria-hidden="true" className="pointer-events-none absolute -top-32 -right-28 h-96 w-96 rounded-full border border-brand/10 bg-[radial-gradient(ellipse_at_center,rgba(240,90,54,0.12),transparent_68%)]" />
          <div aria-hidden="true" className="pointer-events-none absolute -top-20 -right-16 h-72 w-72 rounded-full border border-brand/10" />
          <div className="relative flex items-center justify-between gap-3">
            <span className="text-[11px] font-medium uppercase tracking-[0.16em] text-text-muted">Your current plan</span>
            <span className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${needsAttention || trialDaysLeft === 0 ? "border-amber-300/20 bg-amber-300/10 text-amber" : "border-chart-positive/15 bg-chart-positive/10 text-chart-positive"}`}><span className="h-1.5 w-1.5 rounded-full bg-current" />{statusLabel}</span>
          </div>
          <div className="relative mt-6 flex items-center gap-3.5">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-line bg-brand-wash"><Sparkles className="h-5 w-5 text-chart-positive" /></span>
            <div className="min-w-0"><h2 className="font-display text-[29px] font-semibold tracking-tight capitalize">{isTrial ? "Free trial" : currentPlan}</h2><p className="mt-0.5 truncate text-[12px] text-text-muted">{scopeLabel}</p></div>
          </div>
          <p className="relative mt-4 max-w-sm text-[13px] leading-6 text-text-muted">{isTrial ? "Get a feel for where your brand stands. When you’re ready, expand your coverage." : "A clearer view of your brand, across the AI answers that matter."}</p>
          <div className="relative mt-6 flex items-center gap-2">
            {(isTrial ? MARKETED_ENGINES.slice(0, 1) : MARKETED_ENGINES).map((engine) => <span key={engine} className="grid h-8 w-8 place-items-center rounded-lg border border-line bg-canvas"><EngineLogo id={engine} className="h-4 w-4" /></span>)}
            <span className="ml-1 text-[11px] text-text-muted">{isTrial ? "ChatGPT included" : "All 5 AI engines"}</span>
          </div>
          <div className="relative mt-auto pt-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <span className="flex items-center gap-2 text-[12px] text-text-muted"><CalendarDays className="h-3.5 w-3.5" />{isTrial && trialDaysLeft !== null ? `${trialDaysLeft} day${trialDaysLeft === 1 ? "" : "s"} left in trial` : activeSubscription?.paidThrough ? `Covered through ${dateLabel(activeSubscription.paidThrough)}` : "Manage your plan below"}</span>
              <a href="#plans" className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-text hover:text-chart-positive">{isTrial ? "Find your plan" : "Manage plan"}<ArrowRight className="h-3.5 w-3.5" /></a>
            </div>
            {activeSubscription && <p className="mt-2 text-[11px] text-text-muted">{activeSubscription.cycle === "annual" ? `Annual term · ${activeSubscription.fullyPaid ? "Paid in full" : `${activeSubscription.monthsPaid ?? 0} of 12 months paid`}` : "Monthly billing"}{activeSubscription.status === "grace" ? ` · Grace period ends ${dateLabel(activeSubscription.graceEndsOn)}` : activeSubscription.status === "expired" ? " · Renew to restore your paid plan" : ""}</p>}
          </div>
        </div>

        <div className={`${panel} flex min-w-0 flex-col p-6 sm:p-7`}>
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="flex items-center gap-2 text-[14px] font-semibold text-text"><Coins className="h-4 w-4 text-text-muted" />Credit balance</h2><span className="rounded-full bg-canvas px-2.5 py-1 text-[11px] text-text-muted">{isTrial ? "Trial allowance" : "This billing month"} · shared</span></div>
          <div className="mt-5 flex items-center justify-between gap-3">
            <div><p className="font-display text-[46px] font-semibold leading-none tracking-[-0.055em] text-text tabular-nums sm:text-[54px]">{Math.floor(Math.max(0, credits.remaining)).toLocaleString("en-US")}</p><p className="mt-2 text-[12px] text-text-muted">of {formatCredits(credits.allowance)} credits remaining</p></div>
            <div className="relative h-[100px] w-[100px] shrink-0 sm:h-[116px] sm:w-[116px]" role="img" aria-label={`${remainingPercent}% of credits remaining`}>
              <svg aria-hidden="true" viewBox="0 0 120 120" className="h-full w-full -rotate-90"><circle cx="60" cy="60" r="51" fill="none" stroke="var(--color-line)" strokeWidth="7" /><circle cx="60" cy="60" r="51" fill="none" stroke={lowCredits ? "var(--color-amber)" : "var(--color-chart-positive)"} strokeWidth="7" strokeLinecap="round" strokeDasharray="320.44" strokeDashoffset={320.44 * usedPercent / 100} /></svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center"><span className="text-[23px] font-semibold tracking-tight text-text tabular-nums">{remainingPercent}%</span><span className="text-[10px] text-text-muted">remaining</span></div>
            </div>
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4">
            <div><dt className="text-[11px] text-text-muted">Credits used</dt><dd className="mt-1 text-[15px] font-semibold text-text tabular-nums">{formatCredits(Math.max(0, credits.used))}</dd></div>
            <div><dt className="text-[11px] text-text-muted">{isTrial ? "Trial duration" : cycle?.termActive === false ? "Next allowance" : "Next credit reset"}</dt><dd className="mt-1 text-[13px] font-medium text-text">{isTrial ? `${TRIAL_DEF.days} days` : cycle?.termActive === false ? "Renew your plan" : cycle?.nextReset ? dateLabel(cycle.nextReset) : "With your next payment"}</dd></div>
            {credits.held > 0 && <div><dt className="text-[11px] text-text-muted">Reserved for active runs</dt><dd className="mt-1 text-[13px] font-medium text-text">{formatCredits(credits.held)}</dd></div>}
            {(cycle?.addonRemaining ?? 0) > 0 && <div><dt className="text-[11px] text-text-muted">Add-on balance</dt><dd className="mt-1 text-[13px] font-medium text-text">{formatCredits(cycle!.addonRemaining)} credits</dd>{cycle?.nextAddonExpiry && <p className="mt-1 text-[11px] text-text-muted">Next expiry {dateLabel(cycle.nextAddonExpiry)}</p>}</div>}
          </dl>
          {lowCredits && <p className="mt-3 rounded-lg bg-amber-wash px-3 py-2 text-[12px] text-amber">Your credits are running low. Add credits or explore a bigger plan.</p>}
          <p className="mt-auto pt-4 text-[11px] leading-5 text-text-muted">{isTrial ? `${TRIAL_DEF.credits} credits to explore AI visibility over ${TRIAL_DEF.days} days.` : "Monthly credits reset with your billing cycle. Add-on credits last 12 months and are used afterwards."}</p>
        </div>
      </section>

      <section aria-labelledby="usage-heading">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 id="usage-heading" className="text-[16px] font-semibold text-text">Across your workspaces</h2><span className="text-[11px] text-text-muted">Usage · this calendar month</span></div>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { label: "Tracked brands", icon: Layers, value: usage.brands, limit: usage.brandLimit, caption: "1 brand per workspace" },
            { label: "Active prompts", icon: MessageSquare, value: usage.prompts, limit: usage.promptLimit, caption: "Questions you’re tracking" },
            { label: "AI checks run", icon: Zap, value: usage.checks, limit: null, caption: "Answers checked this month", delta: usage.checksDelta },
          ].map((item) => <div key={item.label} className={`${panel} p-5`}><div className="flex items-center justify-between gap-2"><span className="flex items-center gap-2 text-[12px] text-text-muted"><item.icon className="h-3.5 w-3.5" />{item.label}</span><Trend value={item.delta ?? null} /></div><p className="font-display mt-4 text-[29px] font-semibold leading-none tracking-tight text-text tabular-nums">{typeof item.value === "number" ? item.value.toLocaleString("en-US") : item.value}{item.limit !== null && <span className="ml-1 text-[14px] font-normal text-text-muted">/ {item.limit}</span>}</p><Meter value={Number(item.value)} limit={item.limit} label={`${item.label} usage`} /><p className="mt-3 text-[11px] text-text-muted">{item.caption}</p></div>)}
        </div>
        {usage.checksDelta !== null && <p className="mt-2 text-right text-[10px] text-text-muted">Trends compare the same point last month.</p>}
      </section>

      {subscriptionLive && <SubscriptionStatus accountId={accountId} sub={subscriptionLive} canManage={canPay} />}

      <BillingPlans accountId={accountId} currentPlan={currentPlan} plans={plans} initialCycle={(subscriptionLive?.cycle as "monthly" | "annual" | null) ?? activeSubscription?.cycle ?? "monthly"} />

      <section className={`${panel} overflow-hidden`} aria-labelledby="included-heading">
        <div className="grid lg:grid-cols-[0.8fr_1.2fr]">
          <div className="border-b border-line bg-canvas/40 p-6 sm:p-7 lg:border-r lg:border-b-0"><span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-paper text-text"><ShieldCheck className="h-5 w-5" /></span><h2 id="included-heading" className="mt-4 text-[20px] font-semibold tracking-tight text-text">The essentials. Always included.</h2><p className="mt-2 text-[13px] leading-6 text-text-muted">Every paid plan gives your team the tools to understand, share, and act on your AI visibility.</p><div className="mt-5 flex gap-2">{MARKETED_ENGINES.map((engine) => <span key={engine} className="grid h-8 w-8 place-items-center rounded-lg border border-line bg-paper text-text"><EngineLogo id={engine} className="h-4 w-4" variant="brand" /></span>)}</div></div>
          <ul className="grid content-center gap-x-6 gap-y-5 p-6 sm:grid-cols-2 sm:p-7">{[
            { icon: Sparkles, title: "Answers with evidence", detail: "Direct engine APIs, web search, and sources." },
            { icon: Users, title: "Your whole team", detail: "1 seat on Starter, 3 on Pro, 5 on Advanced, unlimited on Agency." },
            { icon: FileText, title: "Reports worth sharing", detail: "Exports, reports, and share links." },
            { icon: Gauge, title: "The complete picture", detail: "Mentions, sentiment, position, and share of voice." },
            { icon: Layers, title: "Sources & opportunities", detail: "Citations, competitor gaps, and query fan-out." },
            { icon: Check, title: "Every answer on record", detail: "Full run history with exact prompts and responses." },
          ].map((item) => <li key={item.title} className="flex items-start gap-3"><item.icon className="mt-0.5 h-4 w-4 shrink-0 text-text-muted" /><div><p className="text-[13px] font-medium text-text">{item.title}</p><p className="mt-1 text-[11px] leading-5 text-text-muted">{item.detail}</p></div></li>)}</ul>
        </div>
      </section>

      <section id="credit-addons" aria-labelledby="addons-heading" className="scroll-mt-24">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3"><div><h2 id="addons-heading" className="text-[22px] font-semibold tracking-tight text-text">A little extra when you need it.</h2><p className="mt-1.5 text-[13px] text-text-muted">Keep your plan. Top up your credits for a busy month.</p></div><span className="flex items-center gap-1.5 text-[11px] text-text-muted"><CalendarDays className="h-3.5 w-3.5" />Valid for 12 months</span></div>
        <div className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
          <div className={`${panel} p-5 sm:p-6`}>
            {isTrial ? <div className="flex flex-col items-start gap-4 rounded-2xl bg-canvas p-5"><Coins className="h-6 w-6 text-text-muted" /><div><p className="text-[14px] font-medium text-text">More credits come with your next chapter.</p><p className="mt-1 text-[12px] leading-5 text-text-muted">Credit add-ons are available on paid plans. Choose your plan to unlock top-ups.</p></div><a href="#plans" className="flex items-center gap-2 text-[12px] font-semibold text-text">Explore paid plans<ArrowRight className="h-3.5 w-3.5" /></a></div> : <div className="grid gap-3 sm:grid-cols-2">{addons.length > 0 ? addons.map((addon) => <AddonPay key={addon.id} accountId={accountId} addonId={addon.id} label={addon.label} price={addon.price} />) : ADDONS.filter((addon) => addon.credits).map((addon) => <div key={addon.id} className="rounded-2xl border border-line p-4"><p className="text-[19px] font-semibold text-text">{addon.label}</p><p className="mt-2 text-[12px] text-text-muted">${addon.usd} · tax added at checkout</p><Link href="/contact" className={`${button} mt-4 w-full`}>Contact us to add<ArrowRight className="h-3.5 w-3.5" /></Link></div>)}</div>}
            <p className="mt-4 text-[11px] leading-5 text-text-muted">Add-on credits are used after your monthly allowance. For +10 priority prompts or +25 prompts ($12 each), <Link href="/contact" className="font-medium text-text underline underline-offset-2">contact us</Link>.</p>
          </div>
          <div className={`${panel} p-5 sm:p-6`}><p className="flex items-center gap-2 text-[14px] font-semibold text-text"><LifeBuoy className="h-4 w-4 text-text-muted" />Billing that works for your team</p><p className="mt-3 text-[13px] leading-6 text-text-muted">Need an invoice, a plan change during your term, or help choosing your coverage? We’ll help you work it out.</p><Link href="/contact" className={`${button} mt-5`}>Talk to us<ArrowRight className="h-3.5 w-3.5" /></Link><p className="mt-4 text-[11px] leading-5 text-text-muted">{canPay ? "Pay online by card and other local methods. Payments are processed by Dodo Payments, who handle tax and invoices." : billedTo ? "Only the person this plan is billed to can pay or change it." : "For renewals and plan changes, contact us. Our team records your payment."}</p></div>
        </div>
      </section>

      <section aria-labelledby="history-heading" className={`${panel} overflow-hidden`}>
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-5 sm:px-6"><div><h2 id="history-heading" className="text-[17px] font-semibold text-text">Payment history</h2><p className="mt-1 text-[12px] text-text-muted">Your recent payments and subscription coverage.</p></div><FileText className="h-5 w-5 text-text-muted" /></div>
        {historyCount === 0 ? <div className="flex flex-col items-center px-5 py-10 text-center"><span className="grid h-12 w-12 place-items-center rounded-2xl border border-line bg-canvas"><CreditCard className="h-5 w-5 text-text-muted" /></span><p className="mt-4 text-[14px] font-medium text-text">A fresh start.</p><p className="mt-1 max-w-xs text-[12px] leading-5 text-text-muted">Your payment history will appear here after your first payment.</p></div> : <div>
          {history.length > 0 && <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-[12px]"><caption className="sr-only">Recent online payments</caption><thead className="border-b border-line bg-canvas/40 text-[10px] uppercase tracking-wider text-text-muted"><tr><th className="px-6 py-3 font-medium">Payment</th><th className="px-4 py-3 font-medium">Date</th><th className="px-4 py-3 font-medium">Status</th><th className="px-6 py-3 text-right font-medium">Amount</th></tr></thead><tbody className="divide-y divide-line">{history.map((row) => <tr key={row.id} className="transition-colors hover:bg-canvas/40"><td className="px-6 py-4"><p className="font-medium text-text">{row.description}</p></td><td className="px-4 py-4 text-text-muted">{dateLabel(row.date)}</td><td className="px-4 py-4"><span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-medium capitalize ${row.status === "paid" ? "bg-chart-positive/10 text-chart-positive" : row.status === "needs_review" || row.status === "disputed" ? "bg-amber-wash text-amber" : "bg-canvas text-text-muted"}`}>{row.status.replaceAll("_", " ")}</span></td><td className="px-6 py-4 text-right text-text tabular-nums">{row.amount}</td></tr>)}</tbody></table>{canPay && <p className="border-t border-line px-6 py-3 text-[11px] text-text-muted">Invoices are emailed by Dodo Payments and available under &ldquo;Payment method &amp; invoices&rdquo;.</p>}</div>}
          {payments.length > 0 && <details className="group border-t border-line"><summary className="flex list-none items-center justify-between px-6 py-4 text-[12px] font-medium text-text">Recorded subscription payments ({payments.length})<ChevronDown className="h-4 w-4 text-text-muted transition-transform group-open:rotate-180" /></summary><ul className="divide-y divide-line border-t border-line px-6">{payments.map((payment) => <li key={payment.id} className="flex flex-wrap items-center justify-between gap-2 py-4 text-[12px]"><span><span className="block font-medium text-text">{payment.months_covered} month{payment.months_covered === 1 ? "" : "s"} coverage</span><span className="mt-1 block text-[11px] text-text-muted">{dateLabel(payment.period_from)} → {dateLabel(payment.period_to)}</span></span><span className="font-medium text-text tabular-nums">{payment.amount_usd !== null ? `$${Number(payment.amount_usd).toFixed(2)}` : payment.amount_inr_paise !== null ? `INR ${(Number(payment.amount_inr_paise) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}` : "Amount not recorded"}</span></li>)}</ul></details>}
        </div>}
      </section>

      <details className={`${panel} group`}><summary className="flex list-none flex-wrap items-center justify-between gap-3 p-5 sm:px-6"><div><span className="text-[14px] font-semibold text-text">How your credits work</span><p className="mt-1 text-[12px] text-text-muted">Understand run estimates and when your allowance resets.</p></div><ChevronDown className="h-4 w-4 text-text-muted transition-transform group-open:rotate-180" /></summary><div className="grid gap-6 border-t border-line p-5 sm:p-6 lg:grid-cols-2"><div><p className="text-[13px] font-medium text-text">What each run costs</p><ul className="mt-3 divide-y divide-line">{RUN_KINDS.map((kind) => <li key={kind} className="flex items-start justify-between gap-4 py-3"><span><span className="text-[12px] font-medium text-text">{RUN_TYPE_COPY[kind].label}</span><span className="mt-1 block text-[11px] leading-5 text-text-muted">{RUN_TYPE_COPY[kind].plain}</span></span><span className="shrink-0 rounded-lg bg-canvas px-2 py-1 text-[11px] font-medium text-text tabular-nums">~{roundedEstimate(estimateRunCredits(kind, def))} credits</span></li>)}</ul><p className="mt-2 text-[11px] leading-5 text-text-muted">Estimates for a fully used {def.name} plan. Each answer costs about {ENGINE_CREDITS_PER_ANSWER.perplexity}–{ENGINE_CREDITS_PER_ANSWER.grok} credits, depending on the engine. You see a preview before starting and pay the measured cost.</p></div><div className="space-y-5"><div><p className="text-[13px] font-medium text-text">Your allowance</p><p className="mt-2 text-[12px] leading-6 text-text-muted">{isTrial ? `Your trial includes ${TRIAL_DEF.credits} credits across ${TRIAL_DEF.days} days.` : "Monthly credits renew with each billing month, starting from the day you pay. Unused monthly credits don’t roll over. Add-on credits last 12 months."}</p>{!isTrial && cycle?.cycleStart && <p className="mt-2 text-[11px] text-text-muted">Current cycle started {dateLabel(cycle.cycleStart)}.</p>}</div><div><p className="text-[13px] font-medium text-text">You stay in control</p><p className="mt-2 text-[12px] leading-6 text-text-muted">Each run shows a cost preview before you start. Your plan sets the allowance, and credits are charged for the answers your team runs.</p></div></div></div></details>

      <footer className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-text-muted"><span className="flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5" />Secure payments. Clear pricing. One plan for all your workspaces.</span><div className="flex gap-4"><Link href="/refunds" className="hover:text-text">Refund policy</Link><Link href="/contact" className="hover:text-text">Billing support</Link></div></footer>
    </div>
  );
}

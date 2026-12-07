"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDownRight, ArrowRight, ArrowUpRight, CalendarClock, Check, CreditCard, LoaderCircle, Plus, RefreshCw } from "lucide-react";
import { trackEvent } from "@/lib/analytics";
import { ADDONS, PLAN_DEFS } from "@/lib/billing/commercials";
import { changePlan, confirmCheckoutReturn, openBillingPortal, setAutoRenew, startAddonCheckout, startPlanCheckout, type Done, type Redirect } from "@/app/(workspace)/billing/dodo-actions";

type Status = { tone: "ok" | "error" | "info"; text: string } | null;

function StatusLine({ status, className = "" }: { status: Status; className?: string }) {
  if (!status) return null;
  const color = status.tone === "ok" ? "text-chart-positive" : status.tone === "error" ? "text-red" : "text-text-muted";
  return (
    <p role="status" className={`mt-2 text-[12.5px] leading-snug ${color} ${className}`}>
      {status.text}
    </p>
  );
}

/** GA4 `begin_checkout`: the click that opens Dodo's hosted checkout. The purchase itself is reported server-side from the webhook. */
function trackBeginCheckout(item: { id: string; name: string; value: number }, extra: Record<string, string> = {}) {
  trackEvent("begin_checkout", { currency: "USD", value: item.value, ...extra, items: [{ item_id: item.id, item_name: item.name, price: item.value, quantity: 1 }] });
}

/** Runs a server action that returns a URL, then sends the browser there (Dodo's hosted pages). */
function useRedirect() {
  const [busy, start] = useTransition();
  const [status, setStatus] = useState<Status>(null);
  const go = (action: () => Promise<Redirect>) =>
    start(async () => {
      setStatus(null);
      const res = await action();
      if (res.ok) window.location.assign(res.url);
      else setStatus({ tone: "error", text: res.error });
    });
  return { busy, status, go };
}

function useDone() {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [status, setStatus] = useState<Status>(null);
  const run = (action: () => Promise<Done>) =>
    start(async () => {
      setStatus(null);
      const res = await action();
      setStatus(res.ok ? { tone: "ok", text: res.message } : { tone: "error", text: res.error });
      router.refresh();
    });
  return { busy, status, run };
}

const btn = "inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl text-[13px] font-semibold transition-all active:scale-[0.99] disabled:opacity-60";

/** Subscribe in Dodo's hosted checkout. */
export function SubscribeButton({ accountId, plan, cycle, label, inverted = false, deferredUntil }: { accountId: string; plan: string; cycle: "monthly" | "annual"; label: string; inverted?: boolean; deferredUntil?: string | null }) {
  const { busy, status, go } = useRedirect();
  return (
    <div>
      <button type="button" disabled={busy} onClick={() => {
        const def = (PLAN_DEFS as Record<string, { usdMonthly: number; usdAnnual: number }>)[plan];
        trackBeginCheckout({ id: plan, name: `${plan} (${cycle})`, value: def ? (cycle === "annual" ? def.usdAnnual : def.usdMonthly) : 0 }, { plan, billing_cycle: cycle });
        go(() => startPlanCheckout(accountId, plan, cycle));
      }} className={`${btn} ${inverted ? "bg-white text-[#171A1F] hover:bg-white/90" : "bg-text text-paper hover:opacity-90"}`}>
        {busy ? <><LoaderCircle className="h-4 w-4 motion-safe:animate-spin" />Opening checkout…</> : <>{label}<ArrowRight className="h-4 w-4" /></>}
      </button>
      {deferredUntil && <p className={`mt-2 text-center text-[11px] ${inverted ? "text-white/55" : "text-text-muted"}`}>First charge on {deferredUntil}, when your current term ends.</p>}
      <StatusLine status={status} className="text-center" />
    </div>
  );
}

/** Upgrade (charged the prorated difference now) or downgrade (from the next billing date). */
export function ChangePlanButton({ accountId, plan, kind, label, inverted = false }: { accountId: string; plan: string; kind: "upgrade" | "downgrade"; label: string; inverted?: boolean }) {
  const { busy, status, run } = useDone();
  const Icon = kind === "upgrade" ? ArrowUpRight : ArrowDownRight;
  return (
    <div>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          trackEvent("plan_change_click", { plan, change: kind });
          run(() => changePlan(accountId, plan));
        }}
        className={`${btn} ${kind === "upgrade" ? (inverted ? "bg-white text-[#171A1F] hover:bg-white/90" : "bg-text text-paper hover:opacity-90") : inverted ? "border border-white/20 text-white hover:bg-white/10" : "border border-line bg-paper text-text hover:bg-canvas"}`}
      >
        {busy ? <><LoaderCircle className="h-4 w-4 motion-safe:animate-spin" />{kind === "upgrade" ? "Upgrading…" : "Scheduling…"}</> : <>{label}<Icon className="h-4 w-4" /></>}
      </button>
      <StatusLine status={status} className="text-center" />
    </div>
  );
}

export function AddonPay({ accountId, addonId, label, price }: { accountId: string; addonId: string; label: string; price: string }) {
  const { busy, status, go } = useRedirect();
  return (
    <div className="surface-panel p-4 transition-colors hover:border-text-faint/50">
      <p className="flex items-center gap-2 text-[15px] font-semibold text-text"><Plus className="h-4 w-4 text-text-muted" />{label}</p>
      <p className="mt-1.5 text-[12px] text-text-muted">{price} · tax added at checkout</p>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          trackBeginCheckout({ id: addonId, name: label, value: ADDONS.find((a) => a.id === addonId)?.usd ?? 0 }, { payment_type: "addon" });
          go(() => startAddonCheckout(accountId, addonId));
        }}
        className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-text text-[13px] font-medium text-paper transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {busy ? <><LoaderCircle className="h-3.5 w-3.5 motion-safe:animate-spin" />Opening checkout…</> : <>Add credits<ArrowRight className="h-3.5 w-3.5" /></>}
      </button>
      <StatusLine status={status} />
    </div>
  );
}

export type LiveSubscription = {
  status: string;
  plan: string | null;
  cycle: string | null;
  nextBillingDate: string | null;
  cancelAtPeriodEnd: boolean;
  scheduledPlan: string | null;
};

const cap = (s: string | null) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "");
const shortDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : null;

/** The Dodo subscription under "Your current plan": renewal, scheduled change, auto-renew and payment method. */
export function SubscriptionStatus({ accountId, sub, canManage }: { accountId: string; sub: LiveSubscription; canManage: boolean }) {
  const toggle = useDone();
  const portal = useRedirect();
  const next = shortDate(sub.nextBillingDate);
  const failing = sub.status === "on_hold" || sub.status === "past_due";
  return (
    <div className="surface-panel space-y-3 p-5 text-[13px] sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 font-medium text-text">
          <RefreshCw className="h-4 w-4 text-text-muted" />
          {sub.cancelAtPeriodEnd ? `Auto-renew is off · plan ends ${next ?? "at the end of this period"}` : `Renews automatically${next ? ` on ${next}` : ""}`}
        </p>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={portal.busy} onClick={() => portal.go(() => openBillingPortal(accountId))} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-paper px-3 text-[12.5px] font-medium text-text hover:bg-canvas disabled:opacity-60">
              <CreditCard className="h-3.5 w-3.5" />Payment method & invoices
            </button>
            <button type="button" disabled={toggle.busy} onClick={() => {
              // Turning auto-renew off is the clearest sign someone is about to churn.
              trackEvent(sub.cancelAtPeriodEnd ? "auto_renew_on" : "cancel_intent", { plan: sub.plan ?? "", billing_cycle: sub.cycle ?? "" });
              toggle.run(() => setAutoRenew(accountId, sub.cancelAtPeriodEnd));
            }} className="inline-flex h-9 items-center rounded-lg px-3 text-[12.5px] font-medium text-text-muted underline-offset-4 hover:text-text hover:underline disabled:opacity-60">
              {toggle.busy ? "Saving…" : sub.cancelAtPeriodEnd ? "Turn auto-renew on" : "Turn auto-renew off"}
            </button>
          </div>
        )}
      </div>
      {sub.scheduledPlan && (
        <p className="flex items-center gap-2 rounded-xl bg-canvas/70 px-3 py-2.5 text-text-muted">
          <CalendarClock className="h-4 w-4 shrink-0" />
          Moving to <span className="font-medium text-text">{cap(sub.scheduledPlan)}</span> on {next ?? "your next billing date"}. You keep {cap(sub.plan)} until then.
        </p>
      )}
      {failing && <p className="text-[12.5px] text-red">Your last payment didn&apos;t go through. Update your payment method to keep your plan.</p>}
      <StatusLine status={toggle.status ?? portal.status} />
    </div>
  );
}

export type CheckoutReturnParams = { paymentId: string | null; subscriptionId: string | null; status: string | null };

/**
 * Dodo sends the customer back to /billing?checkout=done&payment_id=…&subscription_id=…&status=….
 * The page passes those in; confirm once (the webhook does the same, idempotently) and tidy the URL.
 */
export function CheckoutReturn({ accountId, params }: { accountId: string; params: CheckoutReturnParams }) {
  const router = useRouter();
  const failed = Boolean(params.status && params.status !== "succeeded" && params.status !== "active");
  const [status, setStatus] = useState<Status>(
    failed ? { tone: "error", text: "The payment didn't go through. You weren't charged; you can try again." } : { tone: "info", text: "Confirming your payment…" },
  );
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    window.history.replaceState(null, "", window.location.pathname);
    trackEvent("checkout_return", { status: params.status ?? "unknown", failed });
    if (failed) return;
    void confirmCheckoutReturn(accountId, { paymentId: params.paymentId, subscriptionId: params.subscriptionId }).then((res) => {
      setStatus(res.ok ? { tone: "ok", text: res.message } : { tone: "error", text: res.error });
      router.refresh();
    });
  }, [accountId, router, failed, params.paymentId, params.subscriptionId, params.status]);
  if (!status) return null;
  return (
    <p role="status" className={`flex items-center gap-2 rounded-2xl border px-5 py-4 text-[13px] ${status.tone === "ok" ? "border-chart-positive/25 bg-signal-wash text-chart-positive" : status.tone === "error" ? "border-red/25 bg-red-wash text-red" : "border-line bg-canvas text-text-muted"}`}>
      {status.tone === "ok" ? <Check className="h-4 w-4" /> : status.tone === "info" ? <LoaderCircle className="h-4 w-4 motion-safe:animate-spin" /> : null}
      {status.text}
    </p>
  );
}

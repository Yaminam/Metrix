"use client";

import { useState, useTransition } from "react";
import { reconcileDodoPayment, resyncDodoSubscription } from "@/app/(staff)/staff/organizations/dodo-actions";
import { Panel, StatusPill, TableWrap, thClass, tableClass, tbodyClass, tdClass, tdMutedClass, theadClass, trClass } from "@/features/staff/components/ui";

export type DodoPaymentRow = {
  id: string;
  dodo_payment_id: string;
  kind: string;
  plan: string | null;
  cycle: string | null;
  addon_key: string | null;
  total_amount: number;
  tax: number | null;
  currency: string;
  status: string;
  created_at: string;
};
export type DodoSubscriptionRow = {
  dodo_subscription_id: string;
  plan: string | null;
  cycle: string | null;
  status: string;
  next_billing_date: string | null;
  cancel_at_next_billing_date: boolean;
  scheduled_plan: string | null;
};
export type LegacyOrderRow = { id: string; razorpay_order_id: string; kind: string; plan: string | null; cycle: string | null; addon_key: string | null; amount_paise: number; status: string; created_at: string };

const TONE = { paid: "green", needs_review: "amber", refunded: "amber", partially_refunded: "amber", disputed: "red", active: "green", on_hold: "red", past_due: "amber", cancelled: "gray", expired: "gray" } as const;
const money = (minor: number, currency: string) => new Intl.NumberFormat("en-US", { style: "currency", currency: currency || "USD" }).format(minor / 100);

export function DodoPanel({ orgId, payments, subscriptions, legacy }: { orgId: string; payments: DodoPaymentRow[]; subscriptions: DodoSubscriptionRow[]; legacy: LegacyOrderRow[] }) {
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [paymentId, setPaymentId] = useState("");

  const run = (fn: () => Promise<{ ok: true; message: string } | { ok: false; error: string }>) => {
    setMsg(null);
    startTransition(async () => {
      const res = await fn();
      setMsg(res.ok ? { ok: true, text: res.message } : { ok: false, text: res.error });
    });
  };

  return (
    <Panel title="Dodo Payments">
      {subscriptions.length > 0 && (
        <ul className="mb-4 space-y-2">
          {subscriptions.map((s) => (
            <li key={s.dodo_subscription_id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3 py-2 text-[13px]">
              <span>
                <StatusPill tone={TONE[s.status as keyof typeof TONE] ?? "gray"}>{s.status}</StatusPill>{" "}
                <span className="capitalize">{s.plan ?? "?"} {s.cycle ?? ""}</span>
                {s.next_billing_date && <span className="text-text-muted"> · next bill {new Date(s.next_billing_date).toLocaleDateString()}</span>}
                {s.cancel_at_next_billing_date && <span className="text-amber"> · auto-renew off</span>}
                {s.scheduled_plan && <span className="text-text-muted"> · moving to {s.scheduled_plan}</span>}
                <span className="block font-mono text-[11px] text-text-faint">{s.dodo_subscription_id}</span>
              </span>
              <button type="button" disabled={pending} onClick={() => run(() => resyncDodoSubscription(orgId, s.dodo_subscription_id))} className="h-8 rounded-lg border border-line bg-paper px-2.5 text-[12px] font-medium text-text hover:bg-canvas disabled:opacity-60">
                Re-sync
              </button>
            </li>
          ))}
        </ul>
      )}

      {payments.length === 0 ? (
        <p className="text-[13px] text-text-muted">No Dodo payments for this account.</p>
      ) : (
        <TableWrap>
          <table className={tableClass}>
            <thead className={theadClass}>
              <tr>
                <th className={thClass}>When</th>
                <th className={thClass}>For</th>
                <th className={thClass}>Amount</th>
                <th className={thClass}>Tax</th>
                <th className={thClass}>Status</th>
                <th className={thClass}>Dodo id</th>
              </tr>
            </thead>
            <tbody className={tbodyClass}>
              {payments.map((p) => (
                <tr key={p.id} className={trClass}>
                  <td className={tdMutedClass}>{new Date(p.created_at).toLocaleString()}</td>
                  <td className={tdClass}>{p.kind === "addon" ? `add-on ${p.addon_key}` : `${p.plan} ${p.cycle}${p.kind === "plan_change" ? " (upgrade difference)" : ""}`}</td>
                  <td className={tdClass}>{money(Number(p.total_amount), p.currency)}</td>
                  <td className={tdMutedClass}>{p.tax != null ? money(Number(p.tax), p.currency) : "—"}</td>
                  <td className={tdClass}>
                    <StatusPill tone={TONE[p.status as keyof typeof TONE] ?? "gray"}>{p.status.replaceAll("_", " ")}</StatusPill>
                  </td>
                  <td className={`${tdMutedClass} font-mono text-[11px]`}>{p.dodo_payment_id}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}

      <form
        className="mt-4 flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (paymentId.trim()) run(() => reconcileDodoPayment(orgId, paymentId));
        }}
      >
        <input value={paymentId} onChange={(e) => setPaymentId(e.target.value)} placeholder="Dodo payment id (pay_…)" className="h-8 min-w-56 flex-1 rounded-lg border border-line bg-paper px-2.5 font-mono text-[12px] text-text" />
        <button type="submit" disabled={pending || !paymentId.trim()} className="h-8 rounded-lg border border-line bg-paper px-2.5 text-[12px] font-medium text-text hover:bg-canvas disabled:opacity-60">
          Reconcile payment
        </button>
      </form>
      {msg && <p className={`mt-3 text-[12.5px] ${msg.ok ? "text-chart-positive" : "text-red-600"}`}>{msg.text}</p>}
      <p className="mt-3 rounded-lg bg-canvas px-3 py-2 text-[12px] text-text-muted">
        Reconcile re-fetches a payment from Dodo and applies it once if it succeeded. It is safe to press twice. Refunds and disputes are never clawed back automatically; they flag the account for review.
      </p>

      {legacy.length > 0 && (
        <details className="mt-4">
          <summary className="cursor-pointer text-[12.5px] font-medium text-text-muted">Earlier Razorpay orders ({legacy.length}, read-only)</summary>
          <ul className="mt-2 space-y-1 text-[12px] text-text-muted">
            {legacy.map((o) => (
              <li key={o.id} className="font-mono">
                {new Date(o.created_at).toLocaleDateString()} · {o.kind === "plan" ? `${o.plan} ${o.cycle}` : o.addon_key} · INR {(Number(o.amount_paise) / 100).toFixed(2)} · {o.status} · {o.razorpay_order_id}
              </li>
            ))}
          </ul>
        </details>
      )}
    </Panel>
  );
}

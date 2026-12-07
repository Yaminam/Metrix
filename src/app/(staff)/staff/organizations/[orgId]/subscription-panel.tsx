"use client";

import { useState, useTransition } from "react";
import { saveSubscription, recordSubscriptionPayment, cancelSubscription } from "@/app/(staff)/staff/billing/actions";
import { Panel } from "@/features/staff/components/ui";

type Props = {
  orgId: string;
  initial: {
    paidPlan: string | null;
    cycle: string | null;
    startedOn: string | null;
    monthsPaid: number | null;
    paymentRemindersFrom: string | null;
    graceDays: number;
    notes: string | null;
  };
  hasSubscription: boolean;
};

const input = "h-9 w-full rounded-lg border border-line bg-paper px-2.5 text-[13px] text-text";
const label = "text-[11.5px] font-semibold tracking-[0.06em] text-text-faint uppercase";

export function SubscriptionPanel({ orgId, initial, hasSubscription }: Props) {
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [paidPlan, setPaidPlan] = useState(initial.paidPlan ?? "starter");
  const [cycle, setCycle] = useState(initial.cycle ?? "monthly");
  const [startedOn, setStartedOn] = useState(initial.startedOn ?? new Date().toISOString().slice(0, 10));
  const [monthsPaid, setMonthsPaid] = useState(String(initial.monthsPaid ?? 1));
  const [remindersFrom, setRemindersFrom] = useState(initial.paymentRemindersFrom ?? "");
  const [graceDays, setGraceDays] = useState(String(initial.graceDays));
  const [notes, setNotes] = useState(initial.notes ?? "");

  const [payMonths, setPayMonths] = useState("1");
  const [payAmount, setPayAmount] = useState("");
  const [payNote, setPayNote] = useState("");

  const [cancelReason, setCancelReason] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);

  function run(fn: () => Promise<{ ok: true; message?: string } | { ok: false; error: string }>) {
    setMsg(null);
    startTransition(async () => {
      const res = await fn();
      setMsg(res.ok ? { ok: true, text: res.message ?? "Saved." } : { ok: false, text: res.error });
    });
  }

  return (
    <div className="space-y-5">
      <Panel title={hasSubscription ? "Edit subscription" : "Set up a manual subscription"}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <p className={label}>Plan</p>
            <select value={paidPlan} onChange={(e) => setPaidPlan(e.target.value)} className={`${input} mt-1 capitalize`}>
              {["starter", "pro", "advanced"].map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <div>
            <p className={label}>Billing</p>
            <select value={cycle} onChange={(e) => setCycle(e.target.value)} className={`${input} mt-1`}>
              <option value="monthly">Monthly</option>
              <option value="annual">Annual (12-month term)</option>
            </select>
          </div>
          <div>
            <p className={label}>Subscription start</p>
            <input type="date" value={startedOn} onChange={(e) => setStartedOn(e.target.value)} className={`${input} mt-1`} />
          </div>
          <div>
            <p className={label}>Months paid so far</p>
            <input type="number" min={1} max={cycle === "annual" ? 12 : 24} value={monthsPaid} onChange={(e) => setMonthsPaid(e.target.value)} className={`${input} mt-1`} />
            <p className="mt-1 text-[11px] text-text-faint">{cycle === "annual" ? "12 = paid in full; fewer = partly paid." : "Coverage = start + months."}</p>
          </div>
          <div>
            <p className={label}>Payment reminders start (optional)</p>
            <input type="date" value={remindersFrom} onChange={(e) => setRemindersFrom(e.target.value)} className={`${input} mt-1`} />
            <p className="mt-1 text-[11px] text-text-faint">Monthly nudges for an unpaid remainder begin on this date.</p>
          </div>
          <div>
            <p className={label}>Grace period (days)</p>
            <input type="number" min={0} max={60} value={graceDays} onChange={(e) => setGraceDays(e.target.value)} className={`${input} mt-1`} />
            <p className="mt-1 text-[11px] text-text-faint">After coverage ends, then back to the free plan.</p>
          </div>
        </div>
        <div className="mt-3">
          <p className={label}>Internal notes</p>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} className={`${input} mt-1`} placeholder="Invoice #, PO, agreed terms…" />
        </div>
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            run(() =>
              saveSubscription(orgId, {
                paidPlan: paidPlan as "starter" | "pro" | "advanced",
                cycle: cycle as "monthly" | "annual",
                startedOn,
                monthsPaid: Number(monthsPaid),
                paymentRemindersFrom: remindersFrom || null,
                graceDays: Number(graceDays),
                notes: notes.trim() || null,
              }),
            )
          }
          className="mt-4 h-9 rounded-lg bg-text px-4 text-[13px] font-medium text-paper hover:opacity-90 disabled:opacity-50"
        >
          {pending ? "Saving…" : hasSubscription ? "Save subscription" : "Activate subscription"}
        </button>
        <p className="mt-2 text-[11.5px] text-text-faint">Saving recalculates coverage from the start date and applies the plan&apos;s limits immediately. It is audit-logged.</p>
      </Panel>

      {hasSubscription && (
        <Panel title="Record a payment">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <p className={label}>Months covered</p>
              <input type="number" min={1} max={24} value={payMonths} onChange={(e) => setPayMonths(e.target.value)} className={`${input} mt-1`} />
            </div>
            <div>
              <p className={label}>Amount USD (optional)</p>
              <input type="number" min={0} step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className={`${input} mt-1`} />
            </div>
            <div>
              <p className={label}>Note</p>
              <input value={payNote} onChange={(e) => setPayNote(e.target.value)} className={`${input} mt-1`} placeholder="Bank ref…" />
            </div>
          </div>
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => recordSubscriptionPayment(orgId, Number(payMonths), payAmount ? Number(payAmount) : null, payNote))}
            className="mt-4 h-9 rounded-lg border border-line bg-paper px-4 text-[13px] font-medium text-text hover:bg-canvas disabled:opacity-50"
          >
            Record payment &amp; extend coverage
          </button>
        </Panel>
      )}

      {hasSubscription && (
        <Panel title="End subscription now" subtitle="Ends coverage immediately and returns the org to the free plan.">
          {!confirmCancel ? (
            <button type="button" onClick={() => setConfirmCancel(true)} className="h-9 rounded-lg border border-line px-4 text-[13px] font-medium text-red hover:border-red hover:bg-red-wash">
              Cancel &amp; return to free plan…
            </button>
          ) : (
            <div className="space-y-2.5">
              <p className="text-[12.5px] text-text-muted">Skips the grace period: the org drops to the free plan right away.</p>
              <input value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} className={input} placeholder="Reason (required)" />
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={pending || !cancelReason.trim()}
                  onClick={() => run(() => cancelSubscription(orgId, cancelReason))}
                  className="h-9 rounded-lg bg-red px-4 text-[13px] font-medium text-white disabled:opacity-50"
                >
                  Confirm cancellation
                </button>
                <button type="button" onClick={() => setConfirmCancel(false)} className="h-9 rounded-lg border border-line px-4 text-[13px] text-text">
                  Keep
                </button>
              </div>
            </div>
          )}
        </Panel>
      )}

      {msg && <p role="status" className={`rounded-lg px-3 py-2 text-[13px] ${msg.ok ? "bg-chart-positive/10 text-chart-positive" : "bg-red-wash text-red"}`}>{msg.text}</p>}
    </div>
  );
}

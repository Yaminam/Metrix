"use client";


import { useState, useTransition } from "react";
import Link from "next/link";
import { createCustomer } from "@/app/(staff)/staff/billing/actions";
import { Panel } from "@/features/staff/components/ui";

const input = "h-10 w-full rounded-lg border border-line bg-paper px-3 text-[13.5px] text-text placeholder:text-text-faint focus:border-text focus:outline-none";
const label = "text-[11.5px] font-semibold tracking-[0.06em] text-text-muted uppercase";

export function CustomerForm({ adminBase }: { adminBase: string }) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; text: string; orgId?: string } | null>(null);
  const [email, setEmail] = useState("");
  const [orgName, setOrgName] = useState("");
  const [plan, setPlan] = useState("trial");
  const [cycle, setCycle] = useState("monthly");
  const [startedOn, setStartedOn] = useState(new Date().toISOString().slice(0, 10));
  const [monthsPaid, setMonthsPaid] = useState("1");
  const [remindersFrom, setRemindersFrom] = useState("");
  const [graceDays, setGraceDays] = useState("7");
  const [notes, setNotes] = useState("");
  const paid = plan !== "trial";

  function submit() {
    setResult(null);
    startTransition(async () => {
      const res = await createCustomer({
        email,
        orgName,
        plan: plan as "trial" | "starter" | "pro" | "advanced",
        cycle: cycle as "monthly" | "annual",
        startedOn,
        monthsPaid: Number(monthsPaid),
        paymentRemindersFrom: remindersFrom || null,
        graceDays: Number(graceDays),
        notes: notes.trim() || null,
      });
      setResult(res.ok ? { ok: true, text: res.message ?? "Created.", orgId: res.orgId } : { ok: false, text: res.error });
    });
  }

  return (
    <Panel className="max-w-3xl" title="Customer details" subtitle="Owner, workspace and plan.">
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <p className={label}>Owner email</p>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={`${input} mt-1.5`} placeholder="owner@company.com" />
        </div>
        <div>
          <p className={label}>Workspace name</p>
          <input value={orgName} onChange={(e) => setOrgName(e.target.value)} className={`${input} mt-1.5`} placeholder="Acme Inc" />
        </div>
        <div>
          <p className={label}>Plan</p>
          <select value={plan} onChange={(e) => setPlan(e.target.value)} className={`${input} mt-1.5 capitalize`}>
            <option value="trial">Free (trial limits)</option>
            <option value="starter">Starter</option>
            <option value="pro">Pro</option>
            <option value="advanced">Advanced</option>
          </select>
        </div>
        {paid && (
          <div>
            <p className={label}>Billing</p>
            <select value={cycle} onChange={(e) => setCycle(e.target.value)} className={`${input} mt-1.5`}>
              <option value="monthly">Monthly</option>
              <option value="annual">Annual (12-month term)</option>
            </select>
          </div>
        )}
      </div>

      {paid && (
        <div className="grid gap-4 rounded-xl border border-line bg-canvas/50 p-4 sm:grid-cols-2">
          <div>
            <p className={label}>Subscription start</p>
            <input type="date" value={startedOn} onChange={(e) => setStartedOn(e.target.value)} className={`${input} mt-1.5`} />
          </div>
          <div>
            <p className={label}>Months paid</p>
            <input type="number" min={1} max={cycle === "annual" ? 12 : 24} value={monthsPaid} onChange={(e) => setMonthsPaid(e.target.value)} className={`${input} mt-1.5`} />
            <p className="mt-1 text-[11px] text-text-faint">{cycle === "annual" ? "12 = paid in full; fewer = partly paid." : "Coverage = start + months."}</p>
          </div>
          <div>
            <p className={label}>Payment reminders start (optional)</p>
            <input type="date" value={remindersFrom} onChange={(e) => setRemindersFrom(e.target.value)} className={`${input} mt-1.5`} />
          </div>
          <div>
            <p className={label}>Grace period (days)</p>
            <input type="number" min={0} max={60} value={graceDays} onChange={(e) => setGraceDays(e.target.value)} className={`${input} mt-1.5`} />
          </div>
          <div className="sm:col-span-2">
            <p className={label}>Internal notes</p>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} className={`${input} mt-1.5`} placeholder="Invoice #, agreed terms…" />
          </div>
        </div>
      )}

      <p className="text-[12px] leading-relaxed text-text-faint">
        The owner gets an email invitation and sets their own password - no password is created or shown here. If the email already has an account, the
        workspace is added to it instead.
      </p>

      <button
        type="button"
        disabled={pending || !email.trim() || !orgName.trim()}
        onClick={submit}
        className="h-10 rounded-lg bg-text px-5 text-[13.5px] font-medium text-paper hover:opacity-90 disabled:opacity-50"
      >
        {pending ? "Creating…" : "Create customer"}
      </button>

      {result && (
        <p className={`text-[13px] ${result.ok ? "text-chart-positive" : "text-red"}`}>
          {result.text}{" "}
          {result.orgId && (
            <Link href={`${adminBase}/organizations/${result.orgId}`} className="underline underline-offset-4">
              Open workspace
            </Link>
          )}
        </p>
      )}
    </div>
    </Panel>
  );
}

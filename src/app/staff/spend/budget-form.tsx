"use client";

import { useState, useTransition } from "react";
import { saveProviderBudget } from "./actions";

const input = "h-9 w-full rounded-lg border border-line bg-paper px-2.5 text-[13px] text-text";
const label = "text-[11.5px] font-semibold tracking-[0.06em] text-text-faint uppercase";

export function BudgetForm({ provider, prepaidUsd, lowAlertPct, hardStop }: { provider: string; prepaidUsd: number | null; lowAlertPct: number; hardStop: boolean }) {
  const [pending, startTransition] = useTransition();
  const [amount, setAmount] = useState(prepaidUsd ? String(prepaidUsd) : "");
  const [low, setLow] = useState(String(lowAlertPct));
  const [stop, setStop] = useState(hardStop);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function run(fn: () => ReturnType<typeof saveProviderBudget>) {
    setMsg(null);
    startTransition(async () => {
      const res = await fn();
      setMsg(res.ok ? { ok: true, text: res.message } : { ok: false, text: res.error });
    });
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <p className={label}>Prepaid now (USD)</p>
          <input type="number" min={1} step={1} value={amount} onChange={(e) => setAmount(e.target.value)} className={`${input} mt-1`} placeholder="e.g. 100" aria-label={`Prepaid amount for ${provider}`} />
        </div>
        <div>
          <p className={label}>Warn at % left</p>
          <input type="number" min={0} max={100} step={1} value={low} onChange={(e) => setLow(e.target.value)} className={`${input} mt-1`} aria-label={`Low balance warning for ${provider}`} />
        </div>
        <label className="flex items-end gap-2 pb-2 text-[12.5px] text-text-muted">
          <input type="checkbox" checked={stop} onChange={(e) => setStop(e.target.checked)} />
          Stop calls when used up
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={pending} onClick={() => run(() => saveProviderBudget({ provider, prepaidUsd: Number(amount), lowAlertPct: Number(low), hardStop: stop }))} className="h-10 rounded-lg sm:h-9 bg-text px-4 text-[13px] font-medium text-paper hover:opacity-90 disabled:opacity-50">
          {pending ? "Saving..." : "Record top-up"}
        </button>
        <button type="button" disabled={pending || !prepaidUsd} onClick={() => run(() => saveProviderBudget({ provider, prepaidUsd: Number(amount), lowAlertPct: Number(low), hardStop: stop, restartCount: false }))} className="h-10 rounded-lg sm:h-9 border border-line bg-paper px-4 text-[13px] font-medium text-text hover:bg-canvas disabled:opacity-50">
          Save thresholds only
        </button>
        <button type="button" disabled={pending || !prepaidUsd} onClick={() => run(() => saveProviderBudget({ provider, prepaidUsd: 0, hardStop: false, clear: true }))} className="h-10 rounded-lg sm:h-9 border border-red/40 px-4 text-[13px] font-medium text-red hover:bg-red-wash disabled:opacity-50">
          Remove cap
        </button>
      </div>
      <p className="text-[11.5px] text-text-faint">Recording a top-up starts a new count: spend is measured from this moment against the amount you enter.</p>
      {msg && <p className={`text-[12.5px] ${msg.ok ? "text-chart-positive" : "text-red"}`}>{msg.text}</p>}
    </div>
  );
}

"use client";

import { useState, useTransition } from "react";
import { saveSpendSettings } from "./actions";

const input = "h-9 w-full rounded-lg border border-line bg-paper px-2.5 text-[13px] text-text";
const label = "text-[11.5px] font-semibold tracking-[0.06em] text-text-faint uppercase";

export function SpendForm({ capUsd, paused }: { capUsd: number; paused: boolean }) {
  const [pending, startTransition] = useTransition();
  const [cap, setCap] = useState(String(capUsd));
  const [isPaused, setIsPaused] = useState(paused);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function save(nextPaused: boolean) {
    setMsg(null);
    startTransition(async () => {
      const res = await saveSpendSettings({ capUsd: Number(cap), paused: nextPaused });
      if (res.ok) setIsPaused(nextPaused);
      setMsg(res.ok ? { ok: true, text: res.message } : { ok: false, text: res.error });
    });
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[200px_auto] sm:items-end">
        <div>
          <p className={label}>Monthly cap (USD)</p>
          <input type="number" min={1} step={1} value={cap} onChange={(e) => setCap(e.target.value)} className={`${input} mt-1`} />
        </div>
        <div>
          <button
            type="button"
            disabled={pending}
            onClick={() => save(isPaused)}
            className="h-9 rounded-lg bg-text px-4 text-[13px] font-medium text-paper hover:opacity-90 disabled:opacity-50"
          >
            {pending ? "Saving..." : "Save cap"}
          </button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
        <p className="min-w-0 flex-1 text-[12.5px] text-text-muted">
          {isPaused
            ? "Runs are paused. Customers cannot start a new run until you resume."
            : "Pausing stops every customer from starting a new run. Runs already in progress finish."}
        </p>
        <button
          type="button"
          disabled={pending}
          onClick={() => save(!isPaused)}
          className={`h-9 rounded-lg border px-4 text-[13px] font-medium disabled:opacity-50 ${isPaused ? "border-line bg-paper text-text hover:bg-canvas" : "border-red/40 text-red hover:bg-red-wash"}`}
        >
          {isPaused ? "Resume runs" : "Pause all runs"}
        </button>
      </div>
      {msg && <p className={`text-[12.5px] ${msg.ok ? "text-chart-positive" : "text-red"}`}>{msg.text}</p>}
    </div>
  );
}

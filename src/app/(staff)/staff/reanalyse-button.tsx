"use client";

import { useState, useTransition } from "react";
import { reanalyseChecks } from "@/app/(staff)/staff/actions";

export function ReanalyseButton() {
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={busy}
        onClick={() =>
          start(async () => {
            const r = await reanalyseChecks();
            setMsg(r.ok ? { ok: true, text: r.message ?? "Done." } : { ok: false, text: r.error });
          })
        }
        className="h-7 rounded-md border border-line bg-paper px-2.5 text-[12px] font-medium text-text hover:bg-canvas disabled:opacity-50"
      >
        {busy ? "Re-analysing…" : "Re-analyse now"}
      </button>
      {msg && <span className={`text-[12px] ${msg.ok ? "text-chart-positive" : "text-red"}`}>{msg.text}</span>}
    </span>
  );
}

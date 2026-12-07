"use client";

import { useState, useTransition } from "react";
import { sendSentryTest } from "./actions";

export function SentryTestButton() {
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={busy}
        onClick={() => start(async () => { const r = await sendSentryTest(); setMsg({ ok: r.ok, text: r.message }); })}
        className="h-8 rounded-lg border border-line bg-paper px-3 text-[12.5px] font-medium text-text hover:bg-canvas disabled:opacity-50"
      >
        {busy ? "Sending…" : "Send test event"}
      </button>
      {msg && <span className={`text-[12px] ${msg.ok ? "text-chart-positive" : "text-red"}`}>{msg.text}</span>}
    </span>
  );
}

"use client";

import { useState, useTransition } from "react";
import { sendQueuedReminders, sendTestEmail } from "./actions";

export function QueueButtons({ pending, emailReady }: { pending: number; emailReady: boolean }) {
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const run = (fn: () => Promise<{ ok: true; message?: string } | { ok: false; error: string }>) => {
    setMsg(null);
    start(async () => {
      const r = await fn();
      setMsg(r.ok ? { ok: true, text: r.message ?? "Done." } : { ok: false, text: r.error });
    });
  };
  const btn = "inline-flex h-9 items-center rounded-lg border border-line bg-paper px-3.5 text-[12.5px] font-medium text-text shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-50";
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={btn} disabled={busy || !emailReady || pending === 0} onClick={() => run(sendQueuedReminders)}>
        Send {pending} queued reminder{pending === 1 ? "" : "s"} now
      </button>
      <button type="button" className={btn} disabled={busy || !emailReady} onClick={() => run(sendTestEmail)}>
        Send test email to me
      </button>
      </div>
      {!emailReady && <p className="text-[12px] text-amber">Email isn&apos;t configured, so sending is disabled.</p>}
      {msg && <p role="status" className={`text-[12.5px] ${msg.ok ? "text-chart-positive" : "text-red"}`}>{msg.text}</p>}
    </div>
  );
}

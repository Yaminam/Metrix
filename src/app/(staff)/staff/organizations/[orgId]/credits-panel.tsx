"use client";

import { useState, useTransition } from "react";
import { grantCredits } from "@/app/(staff)/staff/organizations/credit-actions";
import { Panel } from "@/features/staff/components/ui";

const input = "h-9 w-full rounded-lg border border-line bg-paper px-2.5 text-[13px] text-text";
const label = "text-[11.5px] font-semibold tracking-[0.06em] text-text-faint uppercase";

export function CreditsPanel({ orgId }: { orgId: string }) {
  const [pending, startTransition] = useTransition();
  const [credits, setCredits] = useState("500");
  const [note, setNote] = useState("");
  const [days, setDays] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function submit() {
    setMsg(null);
    startTransition(async () => {
      const res = await grantCredits(orgId, Number(credits), note, days.trim() === "" ? undefined : Number(days));
      setMsg(res.ok ? { ok: true, text: res.message } : { ok: false, text: res.error });
      if (res.ok) setNote("");
    });
  }

  return (
    <Panel title="Grant or top up credits" subtitle="With no expiry this is a top-up for the current cycle. With an expiry it is an add-on: spent after the monthly allowance, and it lapses on that day.">
      <div className="grid gap-3 sm:grid-cols-[140px_140px_1fr_auto] sm:items-end">
        <div>
          <p className={label}>Credits</p>
          <input type="number" min={1} step={1} value={credits} onChange={(e) => setCredits(e.target.value)} className={`${input} mt-1`} />
        </div>
        <div>
          <p className={label}>Expires in (days)</p>
          <input type="number" min={1} max={730} step={1} value={days} onChange={(e) => setDays(e.target.value)} placeholder="none" className={`${input} mt-1`} />
        </div>
        <div>
          <p className={label}>Note (required)</p>
          <input type="text" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. +500 add-on paid, invoice 1042" className={`${input} mt-1`} />
        </div>
        <button
          type="button"
          disabled={pending}
          onClick={submit}
          className="h-9 rounded-lg bg-text px-4 text-[13px] font-medium text-paper hover:opacity-90 disabled:opacity-50"
        >
          {pending ? "Adding..." : "Add credits"}
        </button>
      </div>
      {msg && <p className={`mt-3 text-[12.5px] ${msg.ok ? "text-chart-positive" : "text-red"}`}>{msg.text}</p>}
    </Panel>
  );
}

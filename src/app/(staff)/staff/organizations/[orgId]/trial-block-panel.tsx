"use client";

import { useState, useTransition } from "react";
import { restoreTrialCredits } from "@/app/(staff)/staff/organizations/credit-actions";
import { Panel } from "@/features/staff/components/ui";

const REASON_TEXT: Record<string, string> = {
  duplicate_identity: "The same person (normalised email) already had free trial credits.",
  ip_limit: "Too many free trials were started from the same network in 24 hours.",
  disposable: "The email address is from a disposable mailbox provider.",
  unverifiable: "No usable email address was available.",
};

export function TrialBlockPanel({ orgId, reason }: { orgId: string; reason: string | null }) {
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function restore() {
    setMsg(null);
    startTransition(async () => {
      const res = await restoreTrialCredits(orgId);
      setMsg(res.ok ? { ok: true, text: res.message } : { ok: false, text: res.error });
    });
  }

  return (
    <Panel title="Free trial credits blocked" subtitle="Abuse guard: this workspace was created without free credits. The customer sees a neutral message and can still upgrade.">
      <p className="text-[13px] text-text-muted">{(reason && REASON_TEXT[reason]) || "Flagged by the trial abuse guard."}</p>
      <button type="button" disabled={pending} onClick={restore} className="mt-3 h-9 rounded-lg bg-text px-4 text-[13px] font-medium text-paper hover:opacity-90 disabled:opacity-50">
        {pending ? "Restoring..." : "Restore trial credits"}
      </button>
      {msg && <p className={`mt-3 text-[12.5px] ${msg.ok ? "text-chart-positive" : "text-red"}`}>{msg.text}</p>}
    </Panel>
  );
}

"use client";

import { useState, useTransition } from "react";
import { clearBillingReview } from "@/app/(staff)/staff/organizations/credit-actions";
import { Panel } from "@/features/staff/components/ui";

export function BillingReviewPanel({ orgId, reason, onHold = false }: { orgId: string; reason: string | null; onHold?: boolean }) {
  const [pending, startTransition] = useTransition();
  const [decision, setDecision] = useState("");
  const [releaseHold, setReleaseHold] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function clear() {
    setMsg(null);
    startTransition(async () => {
      const res = await clearBillingReview(orgId, decision, onHold && releaseHold);
      setMsg(res.ok ? { ok: true, text: res.message ?? "Cleared." } : { ok: false, text: res.error });
      if (res.ok) setDecision("");
    });
  }

  return (
    <Panel title="Needs billing review" subtitle="A refund or dispute touched this workspace. Credits that were still unused were reversed and further monthly credits stopped. The plan itself is left for you to decide.">
      <p className="text-[13px] text-text-muted">{reason ?? "Flagged for review."}</p>
      {onHold && (
        <>
          <p className="mt-2 text-[13px] font-medium text-red">Billing hold is on: this account cannot spend credits until it is lifted.</p>
          <label className="mt-2 flex items-center gap-2 text-[13px] text-text">
            <input type="checkbox" checked={releaseHold} onChange={(e) => setReleaseHold(e.target.checked)} />
            Also lift the billing hold
          </label>
        </>
      )}
      <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <input
          type="text"
          maxLength={300}
          value={decision}
          onChange={(e) => setDecision(e.target.value)}
          placeholder="What you decided (kept on the audit log)"
          className="h-9 w-full rounded-lg border border-line bg-paper px-2.5 text-[13px] text-text"
        />
        <button type="button" disabled={pending} onClick={clear} className="h-9 rounded-lg bg-text px-4 text-[13px] font-medium text-paper hover:opacity-90 disabled:opacity-50">
          {pending ? "Saving..." : "Mark reviewed"}
        </button>
      </div>
      {msg && <p className={`mt-3 text-[12.5px] ${msg.ok ? "text-chart-positive" : "text-red"}`}>{msg.text}</p>}
    </Panel>
  );
}

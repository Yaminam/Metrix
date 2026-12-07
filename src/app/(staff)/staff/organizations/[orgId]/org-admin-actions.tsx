"use client";

import { useState, useTransition } from "react";
import { suspendOrg, unsuspendOrg, overridePlan } from "../../actions";
import { Modal, ModalTitle, ModalDescription } from "@/components/ui/modal";

const PLANS = ["trial", "starter", "pro", "advanced", "agency"];

const buttonClass =
  "inline-flex h-9 items-center justify-center rounded-lg px-3.5 text-[13px] font-medium transition-colors disabled:opacity-50";

export function OrgAdminActions({
  orgId,
  orgName,
  plan,
  suspended,
}: {
  orgId: string;
  orgName: string;
  plan: string;
  suspended: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [nextPlan, setNextPlan] = useState(plan);
  const [confirmingPlan, setConfirmingPlan] = useState(false);

  function handleSuspend() {
    setError(null);
    startTransition(async () => {
      const res = await suspendOrg(orgId, reason);
      if (!res.ok) setError(res.error);
    });
  }

  function handleUnsuspend() {
    setError(null);
    startTransition(async () => {
      const res = await unsuspendOrg(orgId);
      if (!res.ok) setError(res.error);
    });
  }

  function confirmPlanChange() {
    setError(null);
    startTransition(async () => {
      const res = await overridePlan(orgId, nextPlan);
      if (!res.ok) setError(res.error);
      setConfirmingPlan(false);
    });
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[11.5px] font-semibold tracking-[0.08em] text-text-muted uppercase">Override plan</p>
        <div className="mt-2 flex items-center gap-2">
          <select
            value={nextPlan}
            onChange={(e) => setNextPlan(e.target.value)}
            className="h-9 rounded-lg border border-line bg-paper px-2.5 text-[13px] text-text capitalize"
          >
            {PLANS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setConfirmingPlan(true)}
            disabled={pending || nextPlan === plan}
            className={`${buttonClass} border border-line bg-paper text-text hover:bg-canvas`}
          >
            Apply
          </button>
        </div>
        <p className="mt-1.5 text-[11.5px] text-text-faint">Bypasses billing entirely - for support/manual overrides only.</p>
      </div>

      <div className="border-t border-line pt-4">
        <p className="text-[11.5px] font-semibold tracking-[0.08em] text-text-muted uppercase">Suspension</p>
        {suspended ? (
          <button type="button" onClick={handleUnsuspend} disabled={pending} className={`${buttonClass} mt-2 bg-text text-paper hover:opacity-90`}>
            {pending ? "Working…" : "Unsuspend org"}
          </button>
        ) : (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason (required, shown in audit log)"
              className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-paper px-2.5 text-[13px] text-text placeholder:text-text-faint"
            />
            <button
              type="button"
              onClick={handleSuspend}
              disabled={pending || !reason.trim()}
              className={`${buttonClass} border border-line text-red enabled:hover:border-red enabled:hover:bg-red-wash`}
            >
              {pending ? "Working…" : "Suspend org"}
            </button>
          </div>
        )}
        <p className="mt-1.5 text-[11.5px] text-text-faint">Suspended orgs can sign in but can&apos;t run checks - engine calls are blocked server-side.</p>
      </div>

      {error && <p role="alert" className="rounded-lg bg-red-wash px-3 py-2 text-[13px] text-red">{error}</p>}

      <Modal open={confirmingPlan} onClose={() => setConfirmingPlan(false)} maxWidth="max-w-md">
        <div className="border-b border-line px-6 py-5">
          <ModalTitle>
            <h2 className="text-lg font-semibold text-text">Override plan for &quot;{orgName}&quot;</h2>
          </ModalTitle>
          <ModalDescription>
            <p className="mt-1.5 text-sm leading-relaxed text-text-muted">
              This changes the plan limits applied to this organisation immediately, bypassing billing. It is audit-logged.
            </p>
          </ModalDescription>
        </div>
        <div className="flex items-center gap-3 px-6 py-5 text-sm">
          <span className="rounded-full border border-line bg-canvas px-3 py-1 capitalize text-text-muted">{plan}</span>
          <span className="text-text-faint">→</span>
          <span className="rounded-full border border-line bg-text px-3 py-1 capitalize text-paper">{nextPlan}</span>
        </div>
        <div className="flex items-center justify-end gap-2.5 border-t border-line px-6 py-4">
          <button
            type="button"
            onClick={() => setConfirmingPlan(false)}
            className="inline-flex h-9 items-center rounded-lg border border-line px-3.5 text-[13px] font-medium text-text hover:bg-canvas"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={confirmPlanChange}
            disabled={pending}
            className="inline-flex h-9 items-center rounded-lg bg-text px-3.5 text-[13px] font-medium text-paper hover:opacity-90 disabled:opacity-50"
          >
            {pending ? "Applying…" : "Confirm plan change"}
          </button>
        </div>
      </Modal>
    </div>
  );
}

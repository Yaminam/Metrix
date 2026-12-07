"use client";

import { useState, useTransition } from "react";
import { ArrowRight, Check, Loader2 } from "lucide-react";
import { requestUpgrade } from "@/app/(workspace)/billing/upgrade-request-actions";

/** "Talk to us" on a plan: emails our team the account and the plan asked for, then confirms in place. */
export function UpgradeRequestButton({
  accountId,
  plan,
  cycle,
  label = "Talk to us",
  className = "",
}: {
  accountId: string;
  plan: string;
  cycle: "monthly" | "annual";
  label?: string;
  className?: string;
}) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<{ ok: boolean; text: string } | null>(null);

  if (state?.ok) {
    return (
      <div className={`flex min-h-11 items-center justify-center gap-2 rounded-[14px] bg-chart-positive/10 px-3 py-2 text-center text-[12.5px] font-medium text-chart-positive ${className}`} role="status">
        <Check className="h-4 w-4 shrink-0" strokeWidth={2.75} />
        {state.text}
      </div>
    );
  }

  return (
    <div className={className}>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await requestUpgrade(accountId, plan, cycle);
            setState(res.ok ? { ok: true, text: res.message } : { ok: false, text: res.error });
          })
        }
        className="group/btn inline-flex h-11 w-full items-center justify-center gap-2 rounded-[14px] border border-line bg-paper text-[14px] font-semibold text-text shadow-[0_3px_0_0_var(--color-line)] transition-[transform,box-shadow] duration-100 active:translate-y-[3px] active:shadow-none disabled:opacity-70"
      >
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        {pending ? "Sending…" : label}
        {!pending && <ArrowRight className="h-4 w-4 transition-transform group-hover/btn:translate-x-0.5" />}
      </button>
      {state && !state.ok && <p className="mt-2 text-center text-[12px] text-red">{state.text}</p>}
    </div>
  );
}

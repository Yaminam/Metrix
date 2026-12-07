"use client";

import { useState, useTransition } from "react";
import { revokeReportShare } from "@/app/(staff)/staff/actions";

export function RevokeShareButton({ shareId, projectId }: { shareId: string; projectId: string }) {
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!confirming) {
    return (
      <button type="button" onClick={() => setConfirming(true)} className="rounded-md border border-line px-2.5 py-1 text-[12.5px] font-medium text-red hover:bg-red-wash">
        Revoke
      </button>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-[12.5px]">
      <span className="text-text-muted">Anyone with the link loses access.</span>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const res = await revokeReportShare(shareId, projectId);
            if (!res.ok) setError(res.error);
          })
        }
        className="rounded-md bg-red px-2.5 py-1 font-medium text-white hover:opacity-90 disabled:opacity-50"
      >
        {pending ? "Revoking…" : "Confirm"}
      </button>
      <button type="button" onClick={() => setConfirming(false)} className="text-text-muted hover:text-text">
        Cancel
      </button>
      {error && <span className="text-red">{error}</span>}
    </span>
  );
}

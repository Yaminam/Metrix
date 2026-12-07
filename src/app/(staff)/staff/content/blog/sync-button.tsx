"use client";

import { useState, useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { syncBlogPostsFromSource } from "./actions";

export function SyncButton() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setError(null);
            const res = await syncBlogPostsFromSource();
            if (!res.ok) setError(res.error);
          })
        }
        className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-line bg-paper px-3.5 text-[13px] font-medium text-text hover:bg-canvas disabled:opacity-50"
      >
        <RefreshCw className={`h-3.5 w-3.5 ${pending ? "animate-spin" : ""}`} />
        {pending ? "Syncing…" : "Sync from source"}
      </button>
      {error && <span className="text-[12.5px] text-red">{error}</span>}
    </div>
  );
}

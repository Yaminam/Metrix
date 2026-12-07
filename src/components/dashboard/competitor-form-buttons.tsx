"use client";

import { useFormStatus } from "react-dom";
import { Loader2, Plus, Trash2 } from "lucide-react";

export function AddCompetitorButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-text px-5 text-sm font-medium whitespace-nowrap text-paper shadow-[0_8px_20px_-10px_rgba(29,29,31,0.6)] transition-opacity hover:opacity-90 disabled:cursor-wait disabled:opacity-60"
    >
      {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
      {pending ? "Adding…" : "Add competitor"}
    </button>
  );
}

export function RemoveCompetitorButton({ name }: { name: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-label={`Remove ${name}`}
      className="inline-flex h-9 items-center gap-2 rounded-xl border border-line bg-paper px-3.5 text-[13px] font-medium whitespace-nowrap text-text-muted transition-colors hover:border-red/30 hover:bg-red-wash hover:text-red disabled:cursor-wait disabled:opacity-60"
    >
      {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
      <span className="hidden sm:inline">{pending ? "Removing…" : "Remove"}</span>
    </button>
  );
}

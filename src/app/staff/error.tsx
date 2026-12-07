"use client";

export default function StaffError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="rounded-2xl border border-red/30 bg-red-wash p-6">
      <h2 className="text-[16px] font-semibold text-red">This page failed to load</h2>
      <p className="mt-1.5 text-[13.5px] text-text-muted">
        Nothing was changed. {error.digest ? `Reference: ${error.digest}` : "Try again, or check the dev server log."}
      </p>
      <button type="button" onClick={reset} className="mt-4 h-9 rounded-lg bg-text px-3.5 text-[13px] font-medium text-paper hover:opacity-90">
        Try again
      </button>
    </div>
  );
}

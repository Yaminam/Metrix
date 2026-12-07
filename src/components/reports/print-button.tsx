"use client";

import { Download } from "lucide-react";

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex h-10 items-center gap-2 rounded-xl bg-signal px-4 text-sm font-semibold text-white shadow-[0_6px_16px_-10px_rgba(240,90,54,0.9)] transition-colors hover:bg-signal-strong"
    >
      <Download className="h-4 w-4" />
      Download PDF
    </button>
  );
}

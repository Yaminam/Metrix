"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { testIntegration, type TestResult } from "./actions";

export function TestButton({ id, disabled }: { id: string; disabled?: boolean }) {
  const [busy, start] = useTransition();
  const [result, setResult] = useState<TestResult | null>(null);
  return (
    <div className="flex flex-col items-end gap-1.5 text-right">
      <button
        type="button"
        disabled={busy || disabled}
        onClick={() => {
          setResult(null);
          start(async () => setResult(await testIntegration(id)));
        }}
        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-paper px-3 text-[12.5px] font-medium text-text transition-colors hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-50"
      >
        {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
        {busy ? "Testing…" : result ? "Test again" : "Test"}
      </button>
      {result && (
        <p role="status" className={`flex max-w-[280px] items-start gap-1.5 text-left text-[12px] leading-snug ${result.ok ? "text-chart-positive" : "text-red"}`}>
          {result.ok ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
          <span>
            {result.message}
            {result.ms !== undefined && <span className="text-text-faint"> ({result.ms} ms)</span>}
          </span>
        </p>
      )}
    </div>
  );
}

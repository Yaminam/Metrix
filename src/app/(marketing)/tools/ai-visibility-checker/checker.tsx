"use client";

import Link from "next/link";
import { useActionState } from "react";
import { ArrowRight, Loader2 } from "lucide-react";
import { checkReadiness, type CheckerState } from "./actions";
import type { ReadinessReport } from "@/server/readiness/check";
import { ReportBody } from "@/features/readiness/components/report-view";

function Report({ report }: { report: ReadinessReport }) {
  return (
    <ReportBody report={report}>
      <div className="rounded-2xl border border-line bg-text p-6 text-paper">
        <p className="text-[18px] font-semibold tracking-tight">Being readable is step one. Are you actually named?</p>
        <p className="mt-1.5 max-w-xl text-[13.5px] opacity-80">
          This check covers the technical side. Metrix measures whether ChatGPT, Gemini, Claude, Perplexity and Grok actually name your brand when buyers ask, and where you rank against competitors.
        </p>
        <Link href="/signup" className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-paper px-4 text-[13.5px] font-medium text-text transition-opacity hover:opacity-90">
          Measure whether AI names you <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </ReportBody>
  );
}

export function Checker() {
  const [state, action, pending] = useActionState<CheckerState, FormData>(checkReadiness, {});
  return (
    <div>
      <form action={action} className="mt-6 flex flex-col gap-3 sm:flex-row">
        <div className="absolute -left-[9999px]" aria-hidden="true">
          <label>
            Website
            <input type="text" name="website" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
        <label className="sr-only" htmlFor="domain">Website domain</label>
        <input
          id="domain"
          name="domain"
          type="text"
          inputMode="url"
          required
          maxLength={300}
          defaultValue={state.input}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="yourbrand.com"
          className="h-12 min-w-0 flex-1 rounded-xl border border-line bg-paper px-4 text-[15px] text-text outline-none focus:border-text-faint"
        />
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-text px-6 text-[14px] font-medium text-paper transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {pending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Checking
            </>
          ) : (
            "Check my site"
          )}
        </button>
      </form>
      {state.error && (
        <p role="alert" className="mt-3 rounded-lg border border-line bg-paper px-3.5 py-2.5 text-[13px] text-text-muted">
          {state.error}
        </p>
      )}
      {state.report && !pending && <Report report={state.report} />}
    </div>
  );
}

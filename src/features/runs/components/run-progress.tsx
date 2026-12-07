"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, TriangleAlert, X } from "lucide-react";
import { panelClass } from "@/features/dashboard/components/metric-bits";
import { RunAnimation } from "@/features/runs/components/run-animation";
import { EngineLogo } from "@/components/brand/engine-logo";
import { ENGINE_META, sortByEngineOrder, type EngineId } from "@/config/engines";
import { fetchProgress, stopRun } from "@/features/runs/components/run-api";
import { RUN_EVENT_FINISHED, formatCredits, isFinishedStatus, type RunProgressView } from "@/features/runs/components/run-types";

const POLL_MS = 3000;

/**
 * Live progress for one run. Polls every 3 seconds while the run is active,
 * so a page refresh simply mounts this again with the same run id.
 * Mount it with key={runId} so a new run starts from a clean state.
 */
export function RunProgress({
  orgId,
  projectId,
  runId,
  onDismiss,
  onFinished,
}: {
  orgId: string;
  projectId: string;
  runId: string;
  onDismiss: () => void;
  onFinished?: (view: RunProgressView) => void;
}) {
  const router = useRouter();
  const [view, setView] = useState<RunProgressView | null>(null);
  const [trouble, setTrouble] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const finishedRef = useRef(false);
  const failuresRef = useRef(0);
  const pollRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const poll = async () => {
      const next = await fetchProgress(orgId, projectId, runId);
      if (stopped) return;
      if (next) {
        failuresRef.current = 0;
        setTrouble(false);
        setView(next);
        if (isFinishedStatus(next.status)) {
          if (!finishedRef.current) {
            finishedRef.current = true;
            window.dispatchEvent(new CustomEvent(RUN_EVENT_FINISHED, { detail: { runId } }));
            onFinished?.(next);
            router.refresh();
          }
          return;
        }
      } else if (++failuresRef.current >= 3) {
        setTrouble(true);
      }
      timer = setTimeout(poll, POLL_MS);
    };
    pollRef.current = async () => {
      if (timer) clearTimeout(timer);
      await poll();
    };

    void poll();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
    // onFinished is intentionally not a dependency: polling must not restart when a parent re-renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId, projectId, runId, router]);

  async function cancel() {
    setCancelError(null);
    setCancelling(true);
    const res = await stopRun(orgId, projectId, runId);
    if (!res.ok) {
      setCancelError(res.error ?? "We couldn't stop this run. Please try again.");
      setCancelling(false);
      return;
    }
    await pollRef.current();
    setCancelling(false);
  }

  const finished = view ? isFinishedStatus(view.status) : false;
  const total = view?.total ?? 0;
  const handled = (view?.done ?? 0) + (view?.failed ?? 0);
  const pct = finished && view?.status === "done" ? 100 : total > 0 ? Math.min(100, Math.round((handled / total) * 100)) : 0;
  const good = view?.status === "done" && (view.failed === 0 || view.done > 0);

  let heading = "Starting your run";
  let detail = "Getting things ready. This usually takes a few seconds.";
  if (view?.status === "running") {
    heading = "Run in progress";
    detail = "You can leave this page. The run keeps going and your results will be here when you come back.";
  } else if (view?.status === "done") {
    heading = good ? "Run finished" : "Run finished with problems";
    detail = good
      ? "Your dashboard has been updated with the new answers."
      : "We couldn't collect any answers this time, so nothing was charged. Please try again in a few minutes.";
  } else if (view?.status === "cancelled") {
    heading = "Run stopped";
    detail = "Answers collected before you stopped it were kept. You are only charged for those.";
  } else if (view?.status === "failed") {
    heading = "Run couldn't finish";
    detail = "That's a problem on our side. Answers collected so far were kept and unused credits are returned. Please try again in a few minutes.";
  }

  return (
    <section className={`${panelClass} p-4 sm:p-5`} aria-labelledby={`run-progress-${runId}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 shrink-0">
            {!finished ? (
              <Loader2 className="h-5 w-5 animate-spin text-text" aria-hidden />
            ) : good || view?.status === "cancelled" ? (
              <CheckCircle2 className="h-5 w-5 text-chart-positive" aria-hidden />
            ) : (
              <TriangleAlert className="h-5 w-5 text-amber" aria-hidden />
            )}
          </span>
          <div className="min-w-0">
            <h2 id={`run-progress-${runId}`} className="text-sm font-semibold text-text" role="status" aria-live="polite">
              {heading}
            </h2>
            <p className="mt-0.5 text-[13px] leading-snug text-text-muted">{detail}</p>
            {good && view?.status === "done" && (
              <Link href={`/orgs/${orgId}/projects/${projectId}#improve`} className="mt-1.5 inline-block text-[13px] font-medium text-text underline underline-offset-4">
                See how to improve
              </Link>
            )}
          </div>
        </div>
        {finished ? (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-text-muted hover:bg-canvas hover:text-text focus-visible:ring-2 focus-visible:ring-text/30 focus-visible:outline-none"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        ) : (
          <button
            type="button"
            onClick={cancel}
            disabled={cancelling}
            className="h-9 shrink-0 rounded-xl border border-line bg-paper px-3.5 text-[13px] font-medium text-text hover:bg-canvas focus-visible:ring-2 focus-visible:ring-text/30 focus-visible:outline-none disabled:opacity-60"
          >
            {cancelling ? "Stopping..." : "Cancel run"}
          </button>
        )}
      </div>

      {!finished && (
        <div className="mt-4 flex items-center gap-5 rounded-xl border border-line bg-canvas/40 p-3 sm:px-5">
          <RunAnimation engines={(view?.engines ?? []).map((e) => e.engineId)} />
          <p className="text-[13px] leading-snug text-text-muted">
            Asking {view && view.engines.length > 0 ? (view.engines.length === 1 ? "the assistant" : "the assistants") : "the assistants"} your questions and reading each answer for{" "}
            <span className="font-medium text-text">who gets named</span>, where, and which sources they cite.
          </p>
        </div>
      )}

      <div
        role="progressbar"
        aria-label="Run progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className="mt-4 h-2 overflow-hidden rounded-full bg-canvas"
      >
        <div className="h-full rounded-full bg-signal transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-[13px] sm:grid-cols-4">
        <div>
          <dt className="text-text-muted">Answers collected</dt>
          <dd className="font-semibold text-text tabular-nums">
            {view?.done ?? 0}
            {total > 0 && <span className="font-normal text-text-faint"> of {total}</span>}
          </dd>
        </div>
        <div>
          <dt className="text-text-muted">Couldn&apos;t collect</dt>
          <dd className={`font-semibold tabular-nums ${(view?.failed ?? 0) > 0 ? "text-amber" : "text-text"}`}>{view?.failed ?? 0}</dd>
        </div>
        <div>
          <dt className="text-text-muted">Credits used so far</dt>
          <dd className="font-semibold text-text tabular-nums">{formatCredits(view?.creditsUsed ?? 0)}</dd>
        </div>
        <div>
          <dt className="text-text-muted">Progress</dt>
          <dd className="font-semibold text-text tabular-nums">{pct}%</dd>
        </div>
      </dl>

      {view && view.engines.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-2" aria-label="Assistants in this run">
          {sortByEngineOrder(view.engines.map((e) => ({ ...e, id: e.engineId }))).map((e) => {
            const handled = e.done + e.failed;
            const complete = handled >= e.total;
            return (
              <li key={e.engineId} className="inline-flex items-center gap-2 rounded-full border border-line bg-canvas/50 py-1 pr-3 pl-1 text-[12.5px] text-text">
                <span className="grid h-5 w-5 place-items-center rounded-full border border-line bg-paper">
                  <EngineLogo id={e.engineId as EngineId} variant="brand" className="h-3 w-3 text-text" />
                </span>
                <span className="font-medium">{ENGINE_META[e.engineId as EngineId]?.label ?? e.engineId}</span>
                <span className="text-text-muted tabular-nums">
                  {complete ? (e.failed > 0 ? `${e.done} of ${e.total} answered` : "done") : `${handled} of ${e.total}`}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {trouble && !finished && (
        <p className="mt-3 text-xs text-text-muted">We&apos;re having trouble reading progress right now. The run is still going and we&apos;ll keep trying.</p>
      )}
      {cancelError && (
        <p role="alert" className="mt-3 text-xs text-red">
          {cancelError}
        </p>
      )}
    </section>
  );
}

"use client";

import { useEffect, useState } from "react";
import { CalendarClock } from "lucide-react";
import { RunButton, RunDialog } from "@/features/runs/components/run-dialog";
import { RunProgress } from "@/features/runs/components/run-progress";
import { getRunPanelState } from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/run-panel-actions";
import { RUN_EVENT_STARTED, isStale, relativeTime, type RunProgressView } from "@/features/runs/components/run-types";

/**
 * Mount once per page. Owns the run dialog, the live progress panel (found
 * again after a refresh) and the "last run" note that nudges a new run when
 * the data is old. Nothing here starts a run by itself.
 */
export function RunHost({ orgId, projectId, showLastRun = true }: { orgId: string; projectId: string; showLastRun?: boolean }) {
  const [runId, setRunId] = useState<string | null>(null);
  const [lastRunAt, setLastRunAt] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    getRunPanelState(orgId, projectId)
      .then((s) => {
        if (!alive) return;
        if (s) {
          setLastRunAt(s.lastRunAt);
          if (s.activeRun) setRunId(s.activeRun.id);
        }
        setLoaded(true);
      })
      .catch(() => alive && setLoaded(true));
    const onStarted = (e: Event) => {
      const id = (e as CustomEvent<{ runId?: string }>).detail?.runId;
      if (id) setRunId(id);
    };
    window.addEventListener(RUN_EVENT_STARTED, onStarted);
    return () => {
      alive = false;
      window.removeEventListener(RUN_EVENT_STARTED, onStarted);
    };
  }, [orgId, projectId]);

  function onFinished(view: RunProgressView) {
    if (view.done > 0) setLastRunAt(new Date().toISOString());
  }

  const stale = isStale(lastRunAt);

  return (
    <>
      <RunDialog orgId={orgId} projectId={projectId} />
      {runId && <RunProgress key={runId} orgId={orgId} projectId={projectId} runId={runId} onDismiss={() => setRunId(null)} onFinished={onFinished} />}
      {!runId && loaded && showLastRun && (
        <div
          className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border px-4 py-2.5 text-sm ${
            stale ? "border-amber/30 bg-amber-wash text-text" : "border-line bg-paper text-text-muted"
          }`}
        >
          <span className="flex items-center gap-2">
            <CalendarClock className={`h-4 w-4 shrink-0 ${stale ? "text-amber" : "text-text-faint"}`} aria-hidden />
            {lastRunAt ? (
              <span>
                Last run: <span className="font-medium text-text">{relativeTime(lastRunAt)}</span>
                {stale && ". Your results may be out of date, so run a new check to refresh them."}
              </span>
            ) : (
              <span>No runs yet. Run a check to see how AI engines talk about your brand.</span>
            )}
          </span>
          {stale && <RunButton variant="link" label="Run a check" />}
        </div>
      )}
    </>
  );
}

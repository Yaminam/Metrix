"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarRange, Loader2, Trash2 } from "lucide-react";
import { createMonthlySnapshot, deleteSnapshot } from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/reports/snapshot-actions";

export type SnapshotListItem = { id: string; periodStart: string; label: string; createdAt: string; visibility: number | null; delta: number | null };

/** The last `n` calendar months as { value: "YYYY-MM", label }, newest first, starting with last month. */
function recentMonths(now: Date, n: number) {
  const out: { value: string; label: string }[] = [];
  for (let i = 1; i <= n; i++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    out.push({
      value: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`,
      label: d.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }),
    });
  }
  // The current month so far, last in the list.
  const c = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  out.push({ value: `${c.getUTCFullYear()}-${String(c.getUTCMonth() + 1).padStart(2, "0")}`, label: `${c.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })} (so far)` });
  return out;
}

export function SnapshotsPanel({ orgId, projectId, snapshots, canDelete, now }: { orgId: string; projectId: string; snapshots: SnapshotListItem[]; canDelete: boolean; now: string }) {
  const router = useRouter();
  const months = recentMonths(new Date(now), 6);
  const [month, setMonth] = useState(months[0].value);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const base = `/orgs/${orgId}/projects/${projectId}/reports/snapshots`;

  function create() {
    setBusy("create");
    setError(null);
    startTransition(async () => {
      const res = await createMonthlySnapshot(orgId, projectId, month);
      if (res.ok) router.push(`${base}/${res.id}`);
      else {
        setError(res.error);
        setBusy(null);
      }
    });
  }

  function remove(id: string) {
    setBusy(id);
    startTransition(async () => {
      const res = await deleteSnapshot(orgId, projectId, id);
      if (!res.ok) setError(res.error);
      setBusy(null);
      router.refresh();
    });
  }

  return (
    <section className="surface-panel p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-signal-wash text-signal-strong">
            <CalendarRange className="h-4 w-4" />
          </span>
          <div>
            <h2 className="font-display text-base font-bold tracking-[-0.01em] text-text">Monthly snapshots</h2>
            <p className="mt-0.5 max-w-xl text-sm text-text-muted">
              A frozen report for one month: visibility and its change from the month before, share of voice, sources gained and lost, and the
              actions you shipped with their measured before/after. The numbers never change, so it is safe to send to a client.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <select value={month} onChange={(e) => setMonth(e.target.value)} className="h-9 rounded-lg border border-line bg-paper px-2 text-sm text-text">
            {months.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
          <button type="button" onClick={create} disabled={busy !== null} className="inline-flex h-9 items-center gap-2 rounded-lg bg-text px-4 text-sm font-medium text-paper disabled:opacity-60">
            {busy === "create" && <Loader2 className="h-4 w-4 animate-spin" />}
            Create snapshot
          </button>
        </div>
      </div>
      {error && <p className="mt-3 text-sm text-red">{error}</p>}
      {snapshots.length > 0 && (
        <ul className="mt-4 divide-y divide-line border-t border-line">
          {snapshots.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
              <Link href={`${base}/${s.id}`} className="font-medium text-text underline-offset-4 hover:underline">
                {s.label}
              </Link>
              <span className="flex items-center gap-4 text-text-muted">
                {s.visibility !== null && (
                  <span>
                    Visibility {s.visibility}%
                    {s.delta !== null && <span className={s.delta >= 0 ? "text-chart-positive" : "text-chart-negative"}> ({s.delta > 0 ? "+" : ""}{s.delta})</span>}
                  </span>
                )}
                <span suppressHydrationWarning>Saved {new Date(s.createdAt).toLocaleDateString()}</span>
                {canDelete && (
                  <button type="button" onClick={() => remove(s.id)} disabled={busy !== null} className="text-text-faint hover:text-red" aria-label="Delete snapshot">
                    {busy === s.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

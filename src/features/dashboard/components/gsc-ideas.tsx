"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addSuggestedPrompts } from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/actions";
import { chooseGscSite, deleteStoredQueries, disconnectGsc, getGscIdeas, syncGscNow, uploadQueriesCsv, type GscIdea } from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/gsc-actions";
import { Card, ErrorBanner } from "@/components/ui/app-kit";

export type GscConnectionView = { email: string | null; siteUrl: string | null; availableSites: string[]; lastSyncedAt: string | null; lastError: string | null };

export type GscState = {
  /** Queries stored for this brand, from a connected account or an uploaded export. */
  queryCount: number;
  /** The server has Google OAuth set up, so "Connect" can be offered. */
  configured?: boolean;
  canManage?: boolean;
  /** Outcome passed back from the connect flow (?gsc=...). */
  status?: string | null;
  connection?: GscConnectionView | null;
};

const STATUS_TEXT: Record<string, { ok: boolean; text: string }> = {
  connected: { ok: true, text: "Search Console is connected and your queries were imported." },
  choose_site: { ok: true, text: "Connected. Choose which Search Console property belongs to this brand." },
  no_sites: { ok: false, text: "That Google account has no verified Search Console properties." },
  sync_failed: { ok: false, text: "Connected, but the first import failed. Try Sync now." },
  denied: { ok: false, text: "Google access was not granted, so nothing was connected." },
  not_admin: { ok: false, text: "Only workspace owners and admins can connect Search Console." },
  unavailable: { ok: false, text: "Connecting Search Console isn't set up on this server yet. Upload an export instead." },
  error: { ok: false, text: "Something went wrong connecting Search Console. Please try again." },
};

function ConnectPanel({ orgId, projectId, state }: { orgId: string; projectId: string; state: GscState }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(state.status ? (STATUS_TEXT[state.status] ?? null) : null);
  const conn = state.connection;
  const run = (fn: () => Promise<{ ok: boolean; error?: string; queries?: number }>, done: string) =>
    startTransition(async () => {
      const res = await fn();
      setMessage(res.ok ? { ok: true, text: res.queries !== undefined ? `${done} ${res.queries} queries imported.` : done } : { ok: false, text: res.error ?? "Something went wrong." });
      router.refresh();
    });

  if (!state.configured && !conn) return null;
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-text">Google Search Console</h3>
          <p className="mt-1 max-w-xl text-[13px] text-text-muted">
            {conn
              ? `Connected${conn.email ? ` as ${conn.email}` : ""}, read-only. Queries refresh every week.`
              : "Connect with your Google account (read-only) to import your top queries and keep them up to date every week."}
          </p>
        </div>
        {!conn && (
          state.canManage ? (
            <a href={`/api/gsc/connect?orgId=${orgId}&projectId=${projectId}`} className="inline-flex h-9 items-center rounded-lg bg-text px-4 text-[13px] font-medium text-paper hover:opacity-90">
              Connect Search Console
            </a>
          ) : (
            <span className="text-[12.5px] text-text-faint">An owner or admin can connect it.</span>
          )
        )}
      </div>
      {conn && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <select
            value={conn.siteUrl ?? ""}
            disabled={pending || !state.canManage}
            onChange={(e) => e.target.value && run(() => chooseGscSite(orgId, projectId, e.target.value), "Property switched.")}
            className="h-9 max-w-full rounded-lg border border-line bg-paper px-2 text-[13px] text-text"
            aria-label="Search Console property"
          >
            {!conn.siteUrl && <option value="">Choose a property…</option>}
            {conn.availableSites.map((s) => (
              <option key={s} value={s}>
                {s.replace(/^sc-domain:/, "Domain: ")}
              </option>
            ))}
          </select>
          <button type="button" disabled={pending || !conn.siteUrl} onClick={() => run(() => syncGscNow(orgId, projectId), "Synced.")} className="inline-flex h-9 items-center rounded-lg border border-line px-3 text-[13px] text-text disabled:opacity-50">
            {pending ? "Working…" : "Sync now"}
          </button>
          {state.canManage && (
            <button type="button" disabled={pending} onClick={() => run(() => disconnectGsc(orgId, projectId), "Disconnected.")} className="inline-flex h-9 items-center rounded-lg px-2 text-[13px] text-text-muted hover:text-text">
              Disconnect
            </button>
          )}
          <span className="text-[12px] text-text-faint" suppressHydrationWarning>
            {conn.lastSyncedAt ? `Last synced ${new Date(conn.lastSyncedAt).toLocaleDateString()}` : "Not synced yet"}
          </span>
        </div>
      )}
      {conn?.lastError && <p className="mt-3 text-[13px] text-red">{conn.lastError}</p>}
      {message && (
        <p role={message.ok ? "status" : "alert"} className={`mt-3 text-[13px] ${message.ok ? "text-signal-strong" : "text-red"}`}>
          {message.text}
        </p>
      )}
    </Card>
  );
}

function CsvUpload({ orgId, projectId }: { orgId: string; projectId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  return (
    <form
      className="mt-4 space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        setMessage(null);
        startTransition(async () => {
          const res = await uploadQueriesCsv(orgId, projectId, data);
          if (!res.ok) return setMessage({ ok: false, text: res.error });
          setMessage({ ok: true, text: `Imported ${res.queries} queries${res.skipped ? ` (${res.skipped} rows skipped)` : ""}.` });
          router.refresh();
        });
      }}
    >
      <p className="text-[13px] text-text-muted">
        In Search Console open Performance, then Export, then Download CSV, and upload the <span className="font-medium text-text">Queries</span> file here. The file is read once and only the queries are kept. No Google account is connected.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <input type="file" name="file" accept=".csv,text/csv" required aria-label="Search Console Queries CSV" className="min-w-0 max-w-full text-[13px] text-text-muted file:mr-3 file:h-9 file:rounded-lg file:border file:border-line file:bg-paper file:px-3 file:text-[13px] file:text-text" />
        <label className="text-[13px] text-text-muted">
          <span className="sr-only">Period covered</span>
          <select name="period" defaultValue="90" className="h-9 rounded-lg border border-line bg-paper px-2 text-[13px] text-text">
            <option value="28">Last 28 days</option>
            <option value="90">Last 3 months</option>
            <option value="180">Last 6 months</option>
            <option value="365">Last 12 months</option>
          </select>
        </label>
        <button type="submit" disabled={pending} className="inline-flex h-9 items-center rounded-lg bg-text px-4 text-[13px] font-medium text-paper transition-opacity hover:opacity-90 disabled:opacity-60">
          {pending ? "Importing..." : "Import CSV"}
        </button>
      </div>
      {message && (
        <p role={message.ok ? "status" : "alert"} className="rounded-lg border border-line bg-paper px-3.5 py-2.5 text-[13px] text-text-muted">
          {message.text}
        </p>
      )}
    </form>
  );
}

export function GscIdeas({
  orgId,
  projectId,
  remaining,
  state,
}: {
  orgId: string;
  projectId: string;
  remaining: number;
  state: GscState;
}) {
  const router = useRouter();
  const [ideas, setIdeas] = useState<GscIdea[] | null>(null);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [adding, startAdding] = useTransition();

  useEffect(() => {
    if (state.queryCount === 0) return;
    let cancelled = false;
    getGscIdeas(orgId, projectId).then((res) => {
      if (cancelled) return;
      if (!res.ok) return setError(res.error);
      setIdeas(res.ideas);
      setTotal(res.total);
    });
    return () => {
      cancelled = true;
    };
  }, [orgId, projectId, state.queryCount]);

  const limit = Number.isFinite(remaining) ? remaining : Infinity;

  function toggle(text: string) {
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(text)) next.delete(text);
      else if (next.size < limit) next.add(text);
      return next;
    });
  }

  function add() {
    if (!ideas) return;
    const chosen = ideas.filter((i) => selected.has(i.text));
    setError(null);
    setNotice(null);
    startAdding(async () => {
      const res = await addSuggestedPrompts(orgId, projectId, chosen.map((c) => ({ text: c.text, category: c.category })));
      if (!res.ok) return setError(res.error);
      setNotice(`Added ${res.count} prompt${res.count === 1 ? "" : "s"}.`);
      setIdeas((cur) => (cur ?? []).filter((i) => !selected.has(i.text)));
      setSelected(new Set());
      router.refresh();
    });
  }

  function remove() {
    setError(null);
    setNotice(null);
    startAdding(async () => {
      const res = await deleteStoredQueries(orgId, projectId);
      if (!res.ok) return setError(res.error);
      setIdeas(null);
      setTotal(0);
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      {error && <ErrorBanner message={error} />}
      {notice && <p role="status" className="rounded-lg bg-signal-wash px-3.5 py-2.5 text-sm text-signal-strong">{notice}</p>}

      <ConnectPanel orgId={orgId} projectId={projectId} state={state} />

      {state.queryCount === 0 && !state.connection && (
        <Card className="p-6">
          <h3 className="text-sm font-semibold text-text">Turn the searches your site already gets into prompts</h3>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-text-muted">
            {state.configured
              ? "Or upload a Search Console export instead of connecting: we list the queries your site already appears for, ready to track as prompts."
              : "Upload your Search Console export and we will list the queries your site already appears for, ready to track as prompts. Nothing is connected to your Google account."}
          </p>
          <CsvUpload orgId={orgId} projectId={projectId} />
        </Card>
      )}

      {state.queryCount > 0 && (
        <Card className="p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-text">Queries from Search Console</h3>
            <p className="text-[12.5px] text-text-faint">{total} stored queries from {state.connection ? "Search Console" : "your upload"}.</p>
          </div>
          {ideas === null && !error && <p className="mt-4 text-sm text-text-muted">Loading ideas...</p>}
          {ideas !== null && ideas.length === 0 && <p className="mt-4 text-sm text-text-muted">No new ideas. Branded queries and prompts you already track are left out.</p>}
          {ideas !== null && ideas.length > 0 && (
            <>
              <ul className="mt-4 divide-y divide-line">
                {ideas.map((i) => (
                  <li key={i.text}>
                    <label className="flex cursor-pointer items-start gap-3 py-3">
                      <input type="checkbox" checked={selected.has(i.text)} onChange={() => toggle(i.text)} disabled={!selected.has(i.text) && selected.size >= limit} className="mt-1 h-4 w-4 shrink-0" />
                      <span className="min-w-0 flex-1 text-[14px] text-text">{i.text}</span>
                      <span className="shrink-0 text-[12px] text-text-faint tabular-nums" title="Impressions in Google Search over the stored period, from your own Search Console data">{i.impressions.toLocaleString("en-IN")} impr.</span>
                    </label>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-[12.5px] text-text-faint">
                  {Number.isFinite(limit) ? `${limit} prompt slot${limit === 1 ? "" : "s"} left on your plan.` : ""}
                </p>
                <button type="button" onClick={add} disabled={adding || selected.size === 0} className="inline-flex h-10 items-center rounded-xl bg-text px-4 text-[13.5px] font-medium text-paper transition-opacity hover:opacity-90 disabled:opacity-50">
                  {adding ? "Adding..." : `Add ${selected.size} prompt${selected.size === 1 ? "" : "s"}`}
                </button>
              </div>
            </>
          )}
          <details className="mt-5 border-t border-line pt-4">
            <summary className="cursor-pointer text-[13px] text-text-muted hover:text-text">Replace or remove the uploaded export</summary>
            <CsvUpload orgId={orgId} projectId={projectId} />
            <button type="button" onClick={remove} disabled={adding} className="mt-3 inline-flex h-9 items-center rounded-lg border border-line px-3 text-[13px] text-text-muted transition-colors hover:text-text disabled:opacity-60">
              Delete uploaded queries
            </button>
          </details>
        </Card>
      )}
    </div>
  );
}

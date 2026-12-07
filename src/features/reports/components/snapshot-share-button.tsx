"use client";

import { useState, useTransition } from "react";
import { Check, Copy, Link2, Loader2 } from "lucide-react";
import { createSnapshotShareLink, revokeSnapshotShare } from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/reports/snapshot-actions";

/** "Share with client": a 90-day no-login link to this frozen snapshot. Shown to owners and admins. */
export function SnapshotShareButton({ orgId, projectId, snapshotId }: { orgId: string; projectId: string; snapshotId: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="no-print mx-auto flex max-w-[900px] flex-wrap items-center gap-2 px-5 pt-5 text-sm print:hidden">
      {url ? (
        <>
          <input readOnly value={url} className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-paper px-2.5 text-xs text-text" onFocus={(e) => e.currentTarget.select()} />
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(url).then(() => setCopied(true));
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-paper px-3 font-medium text-text"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? "Copied" : "Copy"}
          </button>
          <span className="w-full text-xs text-text-muted">Anyone with this link can view this snapshot for 90 days, without logging in.</span>
        </>
      ) : (
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              setError(null);
              const res = await createSnapshotShareLink(orgId, projectId, snapshotId);
              if (res.ok) setUrl(res.url);
              else setError(res.error);
            })
          }
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-signal px-3.5 font-semibold text-white shadow-[0_6px_16px_-10px_rgba(240,90,54,0.9)] transition-colors hover:bg-signal-strong disabled:opacity-60"
        >
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
          Share with client
        </button>
      )}
      <button
        type="button"
        disabled={pending}
        title="Turn off this snapshot's public link"
        onClick={() =>
          startTransition(async () => {
            setError(null);
            setNotice(null);
            const res = await revokeSnapshotShare(orgId, projectId, snapshotId);
            if (res.ok) {
              setUrl(null);
              setCopied(false);
              setNotice("Link revoked. Sharing again creates a new link.");
            } else setError(res.error);
          })
        }
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-paper px-3 font-medium text-text-muted disabled:opacity-60"
      >
        Revoke link
      </button>
      {notice && <span className="text-xs text-text-muted">{notice}</span>}
      {error && <span className="text-xs text-red">{error}</span>}
    </div>
  );
}

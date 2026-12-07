"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, MessageSquare } from "lucide-react";
import { removeSlackDestination, saveSlackDestination, testSlackDestination } from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/slack-actions";
import { panelClass } from "@/features/dashboard/components/metric-bits";

export type SlackView = { label: string | null; sendAlerts: boolean; sendDigest: boolean; lastSentAt: string | null; lastError: string | null } | null;

const field = "h-10 w-full rounded-xl border border-line bg-canvas/60 px-3 text-sm text-text focus:border-text-faint focus:bg-paper focus:outline-none disabled:opacity-60";

/** Slack alerts for a brand, through an Incoming Webhook. The webhook URL is write-only here. */
export function SlackSettings({ orgId, projectId, slack, canManage }: { orgId: string; projectId: string; slack: SlackView; canManage: boolean }) {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [label, setLabel] = useState(slack?.label ?? "");
  const [alerts, setAlerts] = useState(slack?.sendAlerts ?? true);
  const [digest, setDigest] = useState(slack?.sendDigest ?? true);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, done: string) =>
    startTransition(async () => {
      const res = await fn();
      setMsg(res.ok ? { ok: true, text: done } : { ok: false, text: res.error ?? "Something went wrong." });
      if (res.ok) setUrl("");
      router.refresh();
    });

  return (
    <section className={`${panelClass} p-5 sm:p-6`}>
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-canvas text-text-muted ring-1 ring-line">
          <MessageSquare className="h-4 w-4" />
        </span>
        <div>
          <h2 className="text-base font-semibold text-text">Slack alerts</h2>
          <p className="mt-0.5 text-sm text-text-muted">
            Post this brand&apos;s change alerts and weekly summary to a Slack channel. In Slack, add an Incoming Webhook for the channel and paste its URL here.
          </p>
        </div>
      </div>

      {slack && (
        <p className="mt-4 text-sm text-text" suppressHydrationWarning>
          Connected{slack.label ? ` to ${slack.label}` : ""}.{" "}
          <span className="text-text-muted">{slack.lastSentAt ? `Last message ${new Date(slack.lastSentAt).toLocaleDateString()}.` : "Nothing sent yet."}</span>
        </p>
      )}
      {slack?.lastError && <p className="mt-1 text-sm text-red">{slack.lastError}</p>}

      {canManage ? (
        <div className="mt-4 space-y-3">
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder={slack ? "Paste a new webhook URL to replace the current one" : "https://hooks.slack.com/services/..."} className={field} disabled={pending} />
          <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} placeholder="Channel name, e.g. #client-acme (optional)" className={field} disabled={pending} />
          <div className="flex flex-wrap gap-4 text-sm text-text">
            <label className="flex items-center gap-2"><input type="checkbox" checked={alerts} onChange={(e) => setAlerts(e.target.checked)} disabled={pending} />Change alerts</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={digest} onChange={(e) => setDigest(e.target.checked)} disabled={pending} />Weekly summary</label>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={pending || (!slack && !url.trim())}
              onClick={() => run(() => saveSlackDestination(orgId, projectId, { webhookUrl: url, label, sendAlerts: alerts, sendDigest: digest }), url.trim() ? "Connected. A test message was posted." : "Saved.")}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-text px-4 text-sm font-medium text-paper disabled:opacity-50"
            >
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}
              {slack ? "Save" : "Connect Slack"}
            </button>
            {slack && (
              <>
                <button type="button" disabled={pending} onClick={() => run(() => testSlackDestination(orgId, projectId), "Test message posted.")} className="h-9 rounded-lg border border-line px-3 text-sm text-text">
                  Send test
                </button>
                <button type="button" disabled={pending} onClick={() => run(() => removeSlackDestination(orgId, projectId), "Slack disconnected.")} className="h-9 rounded-lg px-2 text-sm text-text-muted hover:text-text">
                  Remove
                </button>
              </>
            )}
          </div>
          <p className="text-xs text-text-muted">Change alerts come from scheduled checks, so turn those on above for alerts to arrive.</p>
        </div>
      ) : (
        <p className="mt-3 text-xs text-text-muted">Only workspace owners and admins can change this.</p>
      )}
      {msg && <p className={`mt-3 text-sm ${msg.ok ? "text-chart-positive" : "text-red"}`}>{msg.text}</p>}
    </section>
  );
}

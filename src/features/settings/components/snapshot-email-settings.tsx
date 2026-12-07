"use client";

import { useFormStatus } from "react-dom";
import Link from "next/link";
import { Loader2, Lock, Mail } from "lucide-react";
import { updateSnapshotEmail } from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/brand-settings-actions";
import { MAX_SNAPSHOT_RECIPIENTS } from "@/lib/reports/recipients";
import { panelClass } from "@/features/dashboard/components/metric-bits";

function Save() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="inline-flex h-10 items-center gap-2 rounded-xl bg-text px-5 text-sm font-medium text-paper disabled:opacity-60">
      {pending && <Loader2 className="h-4 w-4 animate-spin" />}
      {pending ? "Saving…" : "Save report email"}
    </button>
  );
}

/** Monthly snapshot email to the brand's clients. */
export function SnapshotEmailSettings({
  orgId,
  projectId,
  enabled,
  recipients,
  canManage,
  paid,
}: {
  orgId: string;
  projectId: string;
  enabled: boolean;
  recipients: string[];
  canManage: boolean;
  paid: boolean;
}) {
  return (
    <section className={`${panelClass} p-5 sm:p-6`}>
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-canvas text-text-muted ring-1 ring-line">
          <Mail className="h-4 w-4" />
        </span>
        <div>
          <h2 className="text-base font-semibold text-text">Monthly report email</h2>
          <p className="mt-0.5 text-sm text-text-muted">
            On the 1st of each month, last month&apos;s snapshot is saved and a link to it is emailed to the people below. The link opens without a
            login for 90 days, with your workspace&apos;s report branding.
          </p>
        </div>
      </div>
      {!paid ? (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-canvas/60 px-4 py-3 text-sm text-text-muted">
          <span className="flex items-center gap-2">
            <Lock className="h-4 w-4" />
            Report emails are available on paid plans.
          </span>
          <Link href={`/orgs/${orgId}/billing`} className="font-medium text-text underline-offset-4 hover:underline">
            See plans
          </Link>
        </div>
      ) : (
        <form action={updateSnapshotEmail.bind(null, orgId, projectId)} className="mt-5 space-y-4">
          <label className="flex items-center gap-2 text-sm text-text">
            <input type="checkbox" name="snapshot_email_enabled" defaultChecked={enabled} disabled={!canManage} />
            Send the monthly report
          </label>
          <label className="block">
            <span className="text-sm font-medium text-text">Recipients (up to {MAX_SNAPSHOT_RECIPIENTS})</span>
            <textarea
              name="snapshot_recipients"
              defaultValue={recipients.join(", ")}
              rows={2}
              disabled={!canManage}
              placeholder="client@brand.com, marketing@brand.com"
              className="mt-1.5 w-full rounded-xl border border-line bg-canvas/60 px-3.5 py-2.5 text-sm text-text focus:border-text-faint focus:bg-paper focus:outline-none disabled:opacity-60"
            />
          </label>
          {canManage ? (
            <div className="flex justify-end">
              <Save />
            </div>
          ) : (
            <p className="text-xs text-text-muted">Only workspace owners and admins can change this.</p>
          )}
        </form>
      )}
    </section>
  );
}

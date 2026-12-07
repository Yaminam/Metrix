"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Lock, UserRound } from "lucide-react";
import { inviteClient, revokeClient } from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/client-access-actions";
import { panelClass } from "@/features/dashboard/components/metric-bits";
import { SITE_URL } from "@/config/site";

export type ClientAccessRow = { id: string; email: string; lastSeenAt: string | null };

/** Read-only client access to this brand's reports (the client portal at /client). */
export function ClientAccessCard({ orgId, projectId, clients, canManage, paid }: { orgId: string; projectId: string; clients: ClientAccessRow[]; canManage: boolean; paid: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <section className={`${panelClass} p-5 sm:p-6`}>
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-canvas text-text-muted ring-1 ring-line">
          <UserRound className="h-4 w-4" />
        </span>
        <div>
          <h2 className="text-base font-semibold text-text">Client access</h2>
          <p className="mt-0.5 text-sm text-text-muted">
            Let a client sign in and view this brand&apos;s reports, monthly snapshots and shipped work, with your report branding. Clients can only
            look: they can&apos;t change anything, run checks or see other brands.
          </p>
        </div>
      </div>

      {!paid ? (
        <p className="mt-4 flex items-center gap-2 text-sm text-text-muted">
          <Lock className="h-4 w-4" />
          Client access is available on paid plans.
        </p>
      ) : (
        <>
          {canManage && (
            <form
              className="mt-4 flex flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                startTransition(async () => {
                  const res = await inviteClient(orgId, projectId, email);
                  setMsg(res.ok ? { ok: true, text: res.emailed ? "Shared. We emailed them a link." : `Shared. Send them the link: ${SITE_URL}/client` } : { ok: false, text: res.error });
                  if (res.ok) setEmail("");
                  router.refresh();
                });
              }}
            >
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="client@brand.com"
                className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-canvas/60 px-3 text-sm text-text focus:border-text-faint focus:bg-paper focus:outline-none"
              />
              <button type="submit" disabled={pending || !email.trim()} className="inline-flex h-10 items-center gap-2 rounded-xl bg-text px-4 text-sm font-medium text-paper disabled:opacity-50">
                {pending && <Loader2 className="h-4 w-4 animate-spin" />}
                Share with client
              </button>
            </form>
          )}
          {clients.length > 0 && (
            <ul className="mt-4 divide-y divide-line rounded-xl border border-line">
              {clients.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm">
                  <span className="text-text">{c.email}</span>
                  <span className="flex items-center gap-3 text-xs text-text-muted" suppressHydrationWarning>
                    {c.lastSeenAt ? `Last viewed ${new Date(c.lastSeenAt).toLocaleDateString()}` : "Not viewed yet"}
                    {canManage && (
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() =>
                          startTransition(async () => {
                            const res = await revokeClient(orgId, projectId, c.id);
                            setMsg(res.ok ? { ok: true, text: "Access removed." } : { ok: false, text: res.error });
                            router.refresh();
                          })
                        }
                        className="font-medium underline underline-offset-4 hover:text-red"
                      >
                        Remove
                      </button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {!canManage && <p className="mt-3 text-xs text-text-muted">Only workspace owners and admins can change this.</p>}
        </>
      )}
      {msg && <p className={`mt-3 text-sm ${msg.ok ? "text-chart-positive" : "text-red"}`}>{msg.text}</p>}
    </section>
  );
}

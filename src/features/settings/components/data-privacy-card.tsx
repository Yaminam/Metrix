"use client";

import { useState, useTransition } from "react";
import { deleteMyAccount } from "@/app/(workspace)/orgs/[orgId]/settings/account-actions";

export function DataPrivacyCard({ orgId, canExport, email }: { orgId: string; canExport: boolean; email: string }) {
  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm font-medium text-text">Export your data</p>
        <p className="mt-1 text-xs leading-relaxed text-text-muted">
          Download this workspace&apos;s brands, prompts, competitors, every stored answer and its extracted results as a JSON file. Share-link secrets are never included.
        </p>
        {canExport ? (
          <a
            href={`/api/export/${orgId}`}
            className="mt-2.5 inline-flex h-9 items-center rounded-lg border border-line bg-paper px-3.5 text-[13px] font-medium text-text hover:bg-canvas"
          >
            Download export
          </a>
        ) : (
          <p className="mt-2 text-xs text-text-faint">Only an owner or admin can export.</p>
        )}
      </div>

      <div className="border-t border-line pt-4">
        <DeleteAccountSection email={email} />
      </div>
    </div>
  );
}

/** Type-your-email-to-confirm account deletion. Shared by workspace settings and /account. */
export function DeleteAccountSection({ email }: { email: string }) {
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);

  return (
    <div>
      <p className="text-sm font-medium text-text">Delete my account</p>
      <p className="mt-1 text-xs leading-relaxed text-text-muted">
        Permanently deletes your login and every workspace where you&apos;re the only member, with all their data. Workspaces you share with others are kept, and you
        can&apos;t delete while you&apos;re their only owner. Ends your paid plan and turns off auto-renew. This can&apos;t be undone.
      </p>
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="mt-2.5 h-9 rounded-lg border border-line px-3.5 text-[13px] font-medium text-red hover:border-red hover:bg-red-wash">
          Delete my account…
        </button>
      ) : (
        <div className="mt-3 space-y-2.5">
          <p className="text-xs text-text-muted">
            Type <span className="font-medium text-text">{email}</span> to confirm.
          </p>
          <input value={typed} onChange={(e) => setTyped(e.target.value)} className="h-9 w-full rounded-lg border border-line bg-paper px-3 text-[13px] text-text" autoComplete="off" />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={pending || typed.trim().toLowerCase() !== email.toLowerCase()}
              onClick={() =>
                start(async () => {
                  const res = await deleteMyAccount(typed);
                  if (res && !res.ok) setError(res.error);
                })
              }
              className="h-9 rounded-lg bg-red px-4 text-[13px] font-medium text-white disabled:opacity-50"
            >
              {pending ? "Deleting…" : "Permanently delete"}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="h-9 rounded-lg border border-line px-4 text-[13px] text-text">
              Cancel
            </button>
          </div>
          {error && <p className="text-[13px] text-red">{error}</p>}
        </div>
      )}
    </div>
  );
}

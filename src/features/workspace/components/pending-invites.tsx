"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { acceptInviteById } from "@/app/(workspace)/orgs/[orgId]/settings/team-actions";

export type PendingInvite = { id: string; orgName: string; role: string };

/** Invitations sent to the signed-in account's own (confirmed) email address. */
export function PendingInvites({ invites }: { invites: PendingInvite[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  if (invites.length === 0) return null;

  return (
    <div className="mx-auto mb-6 w-full max-w-3xl space-y-2 px-4 sm:px-0" role="region" aria-label="Workspace invitations">
      {invites.map((i) => (
        <div key={i.id} className="flex flex-wrap items-center gap-3 surface-panel p-4">
          <p className="min-w-0 flex-1 basis-56 text-[14px] text-text">
            You&apos;ve been invited to <span className="font-semibold">{i.orgName}</span> as {i.role === "admin" ? "an admin" : "a member"}.
          </p>
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              setError(null);
              start(async () => {
                const res = await acceptInviteById(i.id);
                if (res.ok) router.push(`/orgs/${res.orgId}`);
                else setError(res.error);
              });
            }}
            className="inline-flex h-10 items-center rounded-xl bg-text px-4 text-[13px] font-medium text-paper disabled:opacity-50"
          >
            {pending ? "Joining..." : "Accept"}
          </button>
        </div>
      ))}
      {error && <p className="text-[13px] text-red">{error}</p>}
    </div>
  );
}

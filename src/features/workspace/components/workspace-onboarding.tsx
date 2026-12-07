"use client";

import Link from "next/link";
import { useState } from "react";
import { createOrg } from "@/app/(workspace)/dashboard/actions";
import { Modal } from "@/components/ui/modal";
import { ErrorBanner } from "@/components/ui/app-kit";
import { LightHeader } from "@/features/workspace/components/light-header";
import { StudioEmpty } from "@/features/dashboard/components/studio-empty";
import { CreateWorkspaceDetails } from "@/features/workspace/components/workspace-picker";

/**
 * /dashboard for someone with no workspace yet: the workspace name + plan form opens on arrival,
 * so a new user goes straight to setup and their first check instead of an intro deck. The page
 * behind it stays available once the form is closed. Users who already have a workspace get the
 * regular WorkspacePicker instead.
 */
/** A paid plan with no workspace yet (0076): the plan and credits are already theirs. */
export type ActivePlanNotice = { plan: string; credits: number | null };

export function WorkspaceOnboarding({
  userEmail,
  userName = null,
  error,
  activePlan = null,
}: {
  userEmail: string;
  userName?: string | null;
  error?: string;
  activePlan?: ActivePlanNotice | null;
}) {
  const [creating, setCreating] = useState(!error);
  const [name, setName] = useState("");

  const openCreate = () => setCreating(true);
  const closeCreate = () => {
    setCreating(false);
    setName("");
  };

  return (
    <div className="app-atmosphere workspace-ui relative isolate flex h-dvh flex-col overflow-hidden text-text">
      <LightHeader userEmail={userEmail} maxWidth="max-w-6xl" />

      <main className="relative flex min-h-0 flex-1 flex-col">
        {error && (
          <div className="mx-auto w-full max-w-6xl px-4 pt-4 sm:px-6">
            <ErrorBanner message={error} />
          </div>
        )}
        {activePlan && (
          // Inside the page, under the header, so it never pushes the header down.
          <div className="mx-auto flex w-full max-w-6xl justify-center px-4 pt-4 sm:px-6">
            <p className="inline-flex max-w-full flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-full border border-line bg-paper/80 px-4 py-1.5 text-center text-[12.5px] text-text-muted shadow-[0_1px_2px_rgba(0,0,0,0.04)] backdrop-blur">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-chart-positive" />
                Your <span className="font-medium text-text capitalize">{activePlan.plan}</span> plan is active
                {activePlan.credits != null && <> · {Math.max(0, Math.floor(activePlan.credits)).toLocaleString("en-US")} credits</>}
              </span>
              <span className="hidden sm:inline">· every workspace you create shares it ·</span>
              <Link href="/billing" className="font-medium text-text underline-offset-4 hover:underline">Billing</Link>
            </p>
          </div>
        )}
        <StudioEmpty userEmail={userEmail} userName={userName} onOpenCreate={openCreate} />
      </main>

      <Modal
        open={creating}
        onClose={closeCreate}
        overlayClassName="modal-signal-overlay backdrop-blur-[8px]"
        maxWidth="max-w-lg"
      >
        <CreateWorkspaceDetails action={createOrg} name={name} setName={setName} onClose={closeCreate} />
      </Modal>
    </div>
  );
}

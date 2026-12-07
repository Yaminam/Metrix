"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { deleteProject } from "@/app/(workspace)/orgs/[orgId]/actions";
import { Modal, ModalRow } from "@/components/ui/modal";

type Brand = {
  id: string;
  brand_name: string;
  domain: string | null;
  country: string;
};

export function BrandDangerZone({
  orgId,
  brands,
  canManage,
}: {
  orgId: string;
  brands: Brand[];
  canManage: boolean;
}) {
  const [deleteTarget, setDeleteTarget] = useState<Brand | null>(null);
  const [confirmText, setConfirmText] = useState("");

  function close() {
    setDeleteTarget(null);
    setConfirmText("");
  }

  if (brands.length === 0) return null;

  return (
    <>
      <div className="space-y-2">
        {brands.map((b) => (
          <div
            key={b.id}
            className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-line px-4 py-3"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-text">{b.brand_name}</p>
              <p className="truncate text-xs text-text-muted">
                {b.domain ? `${b.domain} · ` : ""}
                {b.country}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDeleteTarget(b)}
              disabled={!canManage}
              title={canManage ? undefined : "Only an owner or admin can delete a brand"}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-red enabled:hover:border-red enabled:hover:bg-red-wash disabled:cursor-not-allowed disabled:text-text-faint"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          </div>
        ))}
      </div>

      <Modal open={deleteTarget !== null} onClose={close}>
        {deleteTarget && (
          <>
            <div className="border-b border-line px-4 sm:px-6 py-5">
              <h2 className="text-lg font-semibold text-red">Delete &quot;{deleteTarget.brand_name}&quot;?</h2>
              <p className="mt-1 text-sm leading-relaxed text-text-muted">
                This permanently deletes the brand and every competitor, prompt, and check result tracked
                under it. This can&apos;t be undone.
              </p>
            </div>

            <form action={deleteProject.bind(null, orgId, deleteTarget.id)}>
              <ModalRow label="Confirm" helper={`Type "${deleteTarget.brand_name}" to confirm.`}>
                <input
                  type="text"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder={deleteTarget.brand_name}
                  autoFocus
                  className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm text-text placeholder:text-text-faint focus:border-signal focus:outline-none"
                />
              </ModalRow>

              <div className="flex flex-wrap gap-2 items-center justify-between px-4 sm:px-6 py-4">
                <button
                  type="button"
                  onClick={close}
                  className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-text-muted hover:text-text"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={confirmText !== deleteTarget.brand_name}
                  className="rounded-lg bg-red px-5 py-2 text-sm font-medium text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Delete brand
                </button>
              </div>
            </form>
          </>
        )}
      </Modal>
    </>
  );
}

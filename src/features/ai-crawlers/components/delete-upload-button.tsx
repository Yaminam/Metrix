"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteBotLogUpload } from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/ai-crawlers/actions";

export function DeleteUploadButton({ orgId, projectId, uploadId, filename }: { orgId: string; projectId: string; uploadId: string; filename: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={pending}
        aria-label={`Delete upload ${filename}`}
        onClick={() => {
          if (!window.confirm(`Delete this upload and its counts?\n\n${filename}`)) return;
          setError(null);
          start(async () => {
            const res = await deleteBotLogUpload(orgId, projectId, uploadId);
            if (!res.ok) return setError(res.error);
            router.refresh();
          });
        }}
        className="inline-flex h-9 items-center rounded-lg border border-line px-3 text-[12.5px] text-text-muted transition-colors hover:text-text disabled:opacity-60"
      >
        {pending ? "Deleting..." : "Delete"}
      </button>
      {error && <span role="alert" className="text-[12px] text-red">{error}</span>}
    </span>
  );
}

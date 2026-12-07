"use client";

import { useTransition } from "react";
import { Archive, Check, Mail, RotateCcw } from "lucide-react";
import { setSubmissionStatus } from "./actions";
import { Avatar, StatusPill } from "@/features/staff/components/ui";

type Submission = {
  id: string;
  name: string;
  email: string;
  company: string | null;
  message: string;
  status: "new" | "read" | "archived";
  created_at: string;
};

const TONE = { new: "green", read: "gray", archived: "gray" } as const;
const btn = "inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-paper px-3 text-[12.5px] font-medium hover:bg-canvas disabled:opacity-50";

export function SubmissionRow({ submission }: { submission: Submission }) {
  const [pending, startTransition] = useTransition();

  function setStatus(status: "new" | "read" | "archived") {
    startTransition(() => {
      setSubmissionStatus(submission.id, status);
    });
  }

  return (
    <article className={`flex gap-3.5 px-5 py-4 sm:gap-4 ${submission.status === "new" ? "border-l-2 border-l-chart-positive bg-chart-positive/[0.03]" : "border-l-2 border-l-transparent"}`}>
      <Avatar name={submission.name} size={36} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[13.5px] font-semibold text-text">
              {submission.name}
              {submission.company && <span className="ml-2 font-normal text-text-muted">{submission.company}</span>}
            </p>
            <p className="truncate text-[12.5px] text-text-faint">{submission.email}</p>
          </div>
          <div className="flex items-center gap-2">
            <StatusPill tone={TONE[submission.status]}>{submission.status.charAt(0).toUpperCase() + submission.status.slice(1)}</StatusPill>
            <span className="text-[12px] text-text-faint">{new Date(submission.created_at).toLocaleString()}</span>
          </div>
        </div>
        <p className="mt-2.5 text-[13.5px] leading-relaxed whitespace-pre-wrap text-text">{submission.message}</p>
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <a href={`mailto:${submission.email}`} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-text px-3 text-[12.5px] font-medium text-paper hover:opacity-90">
            <Mail className="h-3.5 w-3.5" />
            Reply by email
          </a>
          {submission.status !== "read" && (
            <button type="button" disabled={pending} onClick={() => setStatus("read")} className={`${btn} text-text`}>
              <Check className="h-3.5 w-3.5" />
              Mark read
            </button>
          )}
          {submission.status !== "archived" && (
            <button type="button" disabled={pending} onClick={() => setStatus("archived")} className={`${btn} text-text-muted`}>
              <Archive className="h-3.5 w-3.5" />
              Archive
            </button>
          )}
          {submission.status === "archived" && (
            <button type="button" disabled={pending} onClick={() => setStatus("new")} className={`${btn} text-text-muted`}>
              <RotateCcw className="h-3.5 w-3.5" />
              Restore
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

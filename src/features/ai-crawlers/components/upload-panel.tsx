"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import { Card } from "@/components/ui/app-kit";
import { GREP_TIP } from "@/lib/botlogs/summary";

const MAX_MB = 25;

type Outcome = { ok: boolean; text: string };

export function UploadPanel({ orgId, projectId, hasData }: { orgId: string; projectId: string; hasData: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [dragging, setDragging] = useState(false);
  const [copied, setCopied] = useState(false);
  const busy = progress !== null;

  function upload(file: File) {
    setOutcome(null);
    if (file.size > MAX_MB * 1024 * 1024) {
      setOutcome({ ok: false, text: `That file is over ${MAX_MB} MB. Filter the log to AI crawlers first (see the tip below).` });
      return;
    }
    const url = `/api/bot-logs/upload?orgId=${encodeURIComponent(orgId)}&projectId=${encodeURIComponent(projectId)}&filename=${encodeURIComponent(file.name)}`;
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("content-type", "application/octet-stream");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) setProgress(Math.min(99, Math.round((e.loaded / e.total) * 100)));
    };
    xhr.onerror = () => {
      setProgress(null);
      setOutcome({ ok: false, text: "The upload did not complete. Check your connection and try again." });
    };
    xhr.onload = () => {
      setProgress(null);
      let body: { ok?: boolean; error?: string; code?: string; stored?: boolean; linesMatched?: number; linesTotal?: number; linesSkippedLong?: number; linesOutOfRange?: number; periodFrom?: string; periodTo?: string } = {};
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        /* a proxy error page or an empty body */
      }
      if (xhr.status === 413 && !body.error) {
        setOutcome({ ok: false, text: `That file is too large. Upload ${MAX_MB} MB or less, ideally filtered to AI crawlers.` });
      } else if (!body.ok) {
        setOutcome({ ok: false, text: body.error ?? "We could not read that file." });
      } else {
        // Lines we could not use are worth saying, so a partial read is never mistaken for a full one.
        const notes: string[] = [];
        if (body.linesSkippedLong) notes.push(`${body.linesSkippedLong.toLocaleString("en-IN")} very long lines were skipped`);
        if (body.linesOutOfRange) notes.push(`${body.linesOutOfRange.toLocaleString("en-IN")} lines with dates more than 400 days old or in the future were ignored`);
        const extra = notes.length ? ` Note: ${notes.join("; ")}.` : "";
        if (!body.stored) {
          setOutcome({ ok: true, text: `We read ${body.linesTotal?.toLocaleString("en-IN")} lines and found no AI crawler visits in them.${extra}` });
        } else {
          setOutcome({ ok: true, text: `Added ${body.linesMatched?.toLocaleString("en-IN")} AI crawler visits from ${body.linesTotal?.toLocaleString("en-IN")} lines (${body.periodFrom} to ${body.periodTo}).${extra}` });
          router.refresh();
        }
      }
    };
    setProgress(0);
    xhr.send(file);
  }

  function pick(files: FileList | null) {
    const f = files?.[0];
    if (f && !busy) upload(f);
    if (input.current) input.current.value = "";
  }

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold text-text">{hasData ? "Add another log" : "Upload an access log"}</h2>
        <p className="text-[12.5px] text-text-faint">.log, .txt, .csv, .ndjson or .gz, up to {MAX_MB} MB</p>
      </div>

      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          pick(e.dataTransfer.files);
        }}
        className={`mt-4 flex min-h-[132px] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-6 text-center transition-colors ${
          dragging ? "border-text bg-canvas" : "border-line hover:bg-canvas"
        } ${busy ? "pointer-events-none opacity-70" : ""}`}
      >
        <Upload className="h-5 w-5 text-text-faint" aria-hidden />
        <span className="text-[14px] font-medium text-text">{busy ? `Uploading ${progress}%` : "Drop a log file here, or choose one"}</span>
        <span className="max-w-md text-[12.5px] text-text-muted">
          We read the file once and keep only counts per day, crawler, page and response. No IP addresses, referrers or query strings are stored, and the file itself is not kept.
        </span>
        <input ref={input} type="file" accept=".log,.txt,.csv,.ndjson,.json,.gz" className="sr-only" disabled={busy} onChange={(e) => pick(e.target.files)} aria-label="Access log file" />
      </label>

      {busy && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-canvas" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress ?? 0} aria-label="Upload progress">
          <div className="h-full bg-text transition-[width]" style={{ width: `${progress}%` }} />
        </div>
      )}

      {outcome && (
        <p role={outcome.ok ? "status" : "alert"} className={`mt-3 rounded-lg px-3.5 py-2.5 text-[13px] ${outcome.ok ? "bg-signal-wash text-signal-strong" : "bg-red-wash text-red"}`}>
          {outcome.text}
        </p>
      )}

      <details className="mt-5 border-t border-line pt-4">
        <summary className="cursor-pointer text-[13px] font-medium text-text-muted hover:text-text">How to get a log</summary>
        <div className="mt-3 space-y-3 text-[13px] leading-relaxed text-text-muted">
          <p>
            <span className="font-medium text-text">cPanel:</span> open <span className="font-medium text-text">Metrics, then Raw Access</span> and download your domain&apos;s log (it is a .gz file, upload it as it is).
          </p>
          <p>
            <span className="font-medium text-text">nginx or Apache on your own server:</span> the access log is usually <code className="rounded bg-canvas px-1 py-0.5 text-[12px]">/var/log/nginx/access.log</code> or <code className="rounded bg-canvas px-1 py-0.5 text-[12px]">/var/log/apache2/access.log</code>. Rotated files end in .gz.
          </p>
          <div>
            <p>
              <span className="font-medium text-text">Keep the file small and free of other visitors&apos; data.</span> This command copies only the lines from known AI crawlers:
            </p>
            <div className="mt-2 flex items-start gap-2">
              <code className="min-w-0 flex-1 overflow-x-auto rounded-lg bg-canvas px-3 py-2 text-[12px] whitespace-pre text-text">{GREP_TIP}</code>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(GREP_TIP).then(() => {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  });
                }}
                className="inline-flex h-9 shrink-0 items-center rounded-lg border border-line px-3 text-[12.5px] text-text-muted transition-colors hover:text-text"
              >
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
          </div>
          <p>
            <span className="font-medium text-text">Cloudflare:</span> use Logpush (HTTP requests) with the fields ClientRequestPath, ClientRequestUserAgent, EdgeResponseStatus and EdgeStartTimestamp, and upload the NDJSON or CSV file it writes.
          </p>
          <p>
            <span className="font-medium text-text">Vercel and other hosts:</span> export request logs as JSON lines or CSV with a path, user agent, status code and timestamp for each request.
          </p>
          <p>
            Different files add together, so you can upload several servers or rotated logs. Uploading the exact same file again is refused, so nothing is counted twice. Counts are kept for 90 days, and dates more than 400 days old or in the future are ignored.
          </p>
        </div>
      </details>
    </Card>
  );
}

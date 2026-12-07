import { Check, TriangleAlert, X } from "lucide-react";
import type { CheckResult, ReadinessReport, Status } from "@/server/readiness/check";

const STATUS_STYLE: Record<Status, { color: string; label: string }> = {
  pass: { color: "var(--color-chart-positive)", label: "Pass" },
  warn: { color: "var(--color-amber)", label: "Improve" },
  fail: { color: "var(--color-red)", label: "Fix" },
};

function StatusIcon({ status }: { status: Status }) {
  const Icon = status === "pass" ? Check : status === "warn" ? TriangleAlert : X;
  const { color } = STATUS_STYLE[status];
  return (
    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: `color-mix(in srgb, ${color} 15%, transparent)`, color }}>
      <Icon className="h-3 w-3" strokeWidth={3} />
    </span>
  );
}

function ScoreRing({ score, grade }: { score: number; grade: string }) {
  const color = score >= 85 ? "var(--color-chart-positive)" : score >= 65 ? "var(--color-signal)" : score >= 40 ? "var(--color-amber)" : "var(--color-red)";
  return (
    <div
      role="img"
      aria-label={`Readiness score ${score} out of 100, ${grade}`}
      className="flex h-28 w-28 shrink-0 items-center justify-center rounded-full"
      style={{ background: `conic-gradient(${color} ${score * 3.6}deg, var(--color-line) 0deg)` }}
    >
      <div className="flex h-[92px] w-[92px] flex-col items-center justify-center rounded-full bg-paper">
        <span className="font-display text-[30px] leading-none font-bold tracking-tight text-text">{score}</span>
        <span className="mt-1 text-[11px] text-text-faint">out of 100</span>
      </div>
    </div>
  );
}

function CheckRow({ c }: { c: CheckResult }) {
  return (
    <li className="flex gap-3 py-3.5">
      <StatusIcon status={c.status} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <p className="text-[14px] font-medium text-text">{c.label}</p>
          <p className="text-[11.5px] text-text-faint tabular-nums">
            {STATUS_STYLE[c.status].label} · {c.points}/{c.max}
          </p>
        </div>
        <p className="mt-0.5 text-[13px] break-words text-text-muted">{c.detail}</p>
        {c.fix && <p className="mt-1.5 rounded-lg bg-canvas px-3 py-2 text-[12.5px] text-text-muted"><span className="font-medium text-text">Fix: </span>{c.fix}</p>}
      </div>
    </li>
  );
}

export function ReportBody({ report, children }: { report: ReadinessReport; children?: React.ReactNode }) {
  if (report.unreachable) {
    return (
      <div className="mt-8 surface-panel p-6">
        <p className="text-[15px] font-semibold text-text">We could not check {report.domain}</p>
        <p className="mt-1 text-[13.5px] text-text-muted">{report.unreachable}</p>
      </div>
    );
  }
  if (report.blocked) {
    return (
      <div className="mt-8 surface-panel p-6" role="alert">
        <p className="text-[15px] font-semibold text-text">We could not read {report.domain}</p>
        <p className="mt-1 text-[13.5px] text-text-muted">{report.blocked}</p>
      </div>
    );
  }
  const groups = ["Access", "Discovery", "Page", "Structured data"] as const;
  const failing = report.checks.filter((c) => c.status !== "pass").length;
  return (
    <div className="mt-8 space-y-6" aria-live="polite">
      <div className="flex flex-col gap-5 surface-panel p-6 sm:flex-row sm:items-center">
        <ScoreRing score={report.score} grade={report.grade} />
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-[0.14em] text-text-faint uppercase">{report.domain}</p>
          <p className="mt-1 text-[22px] font-bold tracking-tight text-text">{report.grade} technical readiness</p>
          <p className="mt-1 text-[13.5px] text-text-muted">
            {failing === 0 ? "Every technical check passed." : `${failing} thing${failing === 1 ? "" : "s"} to improve so AI assistants can find, read and quote this site.`}
          </p>
        </div>
      </div>

      {report.truncated && (
        <p className="rounded-xl bg-canvas px-4 py-3 text-[12.5px] text-text-muted">
          This page is very large, so only the first 300 KB was read. Tags placed after that point were not checked.
        </p>
      )}

      <div className="surface-panel p-6">
        <p className="text-[14px] font-semibold text-text">AI crawler access</p>
        <p className="mt-1 text-[12.5px] text-text-muted">Read from robots.txt. Blocked agents cannot fetch the site to answer questions about it.</p>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {report.crawlers.map((c) => (
            <li key={c.agent} className="flex items-center justify-between gap-3 rounded-lg border border-line px-3 py-2 text-[12.5px]">
              <span className="min-w-0 truncate"><span className="font-medium text-text">{c.agent}</span> <span className="text-text-faint">{c.label}</span></span>
              <span
                className="shrink-0 font-medium"
                title={c.blockedPaths?.length ? `Blocked sections: ${c.blockedPaths.join(", ")}` : undefined}
                style={{ color: c.status === "blocked" || c.status === "error" ? "var(--color-red)" : c.status === "partial" ? "var(--color-amber)" : c.status === "allowed" ? "var(--color-chart-positive)" : "var(--color-text-faint)" }}
              >
                {c.status === "unknown" ? "No rules" : c.status === "allowed" ? "Allowed" : c.status === "partial" ? "Partly blocked" : c.status === "error" ? "Server error" : "Blocked"}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {groups.map((g) => {
        const rows = report.checks.filter((c) => c.group === g);
        if (!rows.length) return null;
        return (
          <div key={g} className="surface-panel px-6 py-3">
            <p className="pt-2 text-[11px] font-semibold tracking-[0.14em] text-text-faint uppercase">{g}</p>
            <ul className="divide-y divide-line">
              {rows.map((c) => (
                <CheckRow key={c.id} c={c} />
              ))}
            </ul>
          </div>
        );
      })}

      {children}
    </div>
  );
}


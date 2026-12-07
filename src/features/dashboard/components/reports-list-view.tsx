"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ArrowRight, BarChart3, Check, Download, FileSearch, FileText, Link2, List, Loader2, Search, Share2, TriangleAlert, Users } from "lucide-react";
import { generateCsvReport } from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/reports/csv-actions";
import { createReportShareLink, emailReportShare, revokeReportShare } from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/reports/share-actions";
import { EmptyState } from "@/components/ui/app-kit";
import { LogoMark } from "@/components/brand/logo";
import { hostOf } from "@/lib/host";
import { BrandLogo, Eyebrow, SelectMenu, panelClass } from "@/features/dashboard/components/metric-bits";

const WINDOW_OPTIONS = [7, 30, 90].map((d) => ({ value: String(d), label: `${d} days` }));

type CsvKind = "brand-summary" | "prompt-details" | "citations" | "competitors" | "ranking" | "sources" | "answers";

const CSV_REPORTS: { kind: CsvKind; title: string; description: string; icon: React.ComponentType<{ className?: string }> }[] = [
  {
    kind: "brand-summary",
    title: "Brand Summary",
    description: "Daily visibility score, detection rate, average position, and top-3 rate across all AI platforms.",
    icon: BarChart3,
  },
  {
    kind: "prompt-details",
    title: "Prompt Details",
    description: "Per-prompt metrics: visibility, detection rate, average position, and sentiment, up to 300 prompts.",
    icon: List,
  },
  {
    kind: "citations",
    title: "Citations",
    description: "Top 100 cited domains with citation count and share of total citations.",
    icon: Link2,
  },
  {
    kind: "competitors",
    title: "Competitors",
    description: "Share of voice for your brand vs. tracked competitors, with your own sentiment split.",
    icon: Users,
  },
  {
    kind: "ranking",
    title: "Brand Ranking",
    description: "Every brand named in the answers, including ones the assistants added that you never tracked: visibility, share of voice, position, sentiment.",
    icon: BarChart3,
  },
  {
    kind: "sources",
    title: "Sources",
    description: "The domains the assistants used to answer, with their type and how many answers cited each.",
    icon: Link2,
  },
  {
    kind: "answers",
    title: "Answers",
    description: "One row per answer: date, prompt, engine, model, whether you were mentioned, position, sentiment and number of sources (up to 5,000).",
    icon: List,
  },
];

function downloadCsv(filename: string, csv: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function ReportRow({
  title,
  description,
  icon: Icon,
  windowDays,
  setWindowDays,
  action,
  error,
}: {
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  windowDays: number;
  setWindowDays: (v: number) => void;
  action: React.ReactNode;
  error?: string | null;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border border-line bg-paper p-4 transition-shadow hover:shadow-[0_8px_24px_-18px_rgba(23,26,31,0.4)] sm:p-5">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-canvas text-text">
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1 basis-64">
        <p className="text-[15px] font-semibold text-text">{title}</p>
        <p className="mt-0.5 text-[13px] leading-relaxed text-text-muted">{description}</p>
        {error && (
          <p className="mt-1.5 flex items-center gap-1.5 text-xs text-red">
            <TriangleAlert className="h-3.5 w-3.5 shrink-0" />
            {error}
          </p>
        )}
      </div>
      <div className="flex flex-wrap shrink-0 items-center gap-2">
        <SelectMenu
          label={`${windowDays} days`}
          value={String(windowDays)}
          onSelect={(v) => setWindowDays(Number(v))}
          options={WINDOW_OPTIONS}
        />
        {action}
      </div>
    </div>
  );
}

export function ReportsListView({
  orgId,
  projectId,
  brandName,
  domain,
  prompts,
  dashboardReportHref,
}: {
  orgId: string;
  projectId: string;
  brandName: string;
  domain: string | null;
  prompts: { id: string; text: string }[];
  dashboardReportHref: string;
}) {
  const [brandReportWindow, setBrandReportWindow] = useState(30);
  const [csvWindows, setCsvWindows] = useState<Record<CsvKind, number>>({
    "brand-summary": 30,
    "prompt-details": 30,
    citations: 30,
    competitors: 30,
    ranking: 30,
    sources: 30,
    answers: 30,
  });
  const [pendingKind, setPendingKind] = useState<CsvKind | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [, startTransition] = useTransition();
  const [sharePending, setSharePending] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);

  const [emailOpen, setEmailOpen] = useState(false);
  const [emailTo, setEmailTo] = useState("");
  const [emailMsg, setEmailMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [emailPending, setEmailPending] = useState(false);

  function handleEmail() {
    setEmailPending(true);
    setEmailMsg(null);
    startTransition(async () => {
      const res = await emailReportShare(orgId, projectId, brandReportWindow, emailTo);
      setEmailMsg(res.ok ? { ok: true, text: "Sent." } : { ok: false, text: res.error });
      if (res.ok) setEmailTo("");
      setEmailPending(false);
    });
  }

  const [revokePending, setRevokePending] = useState(false);
  const [revokeMsg, setRevokeMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function handleRevokeAll() {
    if (!window.confirm("Turn off every public share link for this brand? Anyone with an old link will lose access.")) return;
    setRevokePending(true);
    setRevokeMsg(null);
    startTransition(async () => {
      const res = await revokeReportShare(orgId, projectId);
      setRevokeMsg(res.ok ? { ok: true, text: res.revoked === 1 ? "1 link revoked." : `${res.revoked} links revoked.` } : { ok: false, text: res.error });
      setRevokePending(false);
    });
  }

  function handleShare() {
    setSharePending(true);
    setShareError(null);
    startTransition(async () => {
      const res = await createReportShareLink(orgId, projectId, brandReportWindow);
      if (res.ok) {
        await navigator.clipboard.writeText(res.url);
        setShareCopied(true);
        setTimeout(() => setShareCopied(false), 2500);
      } else {
        setShareError(res.error);
      }
      setSharePending(false);
    });
  }

  function handleCsv(kind: CsvKind) {
    setPendingKind(kind);
    setErrors((prev) => ({ ...prev, [kind]: "" }));
    startTransition(async () => {
      const res = await generateCsvReport(orgId, projectId, kind, csvWindows[kind]);
      if (res.ok) {
        downloadCsv(res.result.filename, res.result.csv);
      } else {
        setErrors((prev) => ({ ...prev, [kind]: res.error }));
      }
      setPendingKind(null);
    });
  }

  const q = search.trim().toLowerCase();
  const filteredPrompts = q ? prompts.filter((p) => p.text.toLowerCase().includes(q)) : prompts;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="relative overflow-hidden page-heading-panel">
        <LogoMark accent={false} className="pointer-events-none absolute right-24 -bottom-20 hidden h-64 w-auto text-text/[0.04] sm:block" />
        <div className="relative flex flex-wrap items-center justify-between gap-4 sm:gap-6 px-4 sm:px-6 py-6 sm:px-8 sm:py-7">
          <div className="min-w-0">
            <h1 className="font-display text-2xl sm:text-3xl leading-tight font-bold tracking-tight text-text">Reports</h1>
            <p className="mt-1 text-sm text-text-muted">
              Branded, print-ready reports for <span className="font-medium text-text">{brandName}</span> - generated from your real check data.
            </p>
          </div>
          <BrandLogo name={brandName} domain={hostOf(domain)} size="lg" />
        </div>
      </div>

      {/* Standard reports */}
      <div className={`${panelClass} p-4 sm:p-5`}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 px-1">
          <Eyebrow>Standard reports</Eyebrow>
          <p className="text-[13px] text-text-muted">All reports are built from your own check results.</p>
        </div>
        <div className="space-y-3">
          <ReportRow
            title="Brand Report (PDF)"
            description="A full, branded report: key metrics, visibility trend, per-platform breakdown, competitors, citations, how to improve, and detailed analytics for every prompt - ready to read, share, or print."
            icon={FileText}
            windowDays={brandReportWindow}
            setWindowDays={setBrandReportWindow}
            error={shareError}
            action={
              <>
                <button
                  type="button"
                  onClick={handleShare}
                  disabled={sharePending}
                  title="Copy a public link - no login needed to view"
                  className="inline-flex h-9 items-center justify-center gap-2 rounded-xl border border-line bg-paper px-3.5 text-[13px] font-medium whitespace-nowrap text-text shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors hover:bg-canvas disabled:cursor-wait disabled:opacity-60"
                >
                  {sharePending ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                  ) : shareCopied ? (
                    <Check className="h-4 w-4 shrink-0" />
                  ) : (
                    <Share2 className="h-4 w-4 shrink-0" />
                  )}
                  {shareCopied ? "Link copied" : "Copy share link"}
                </button>
                <button
                  type="button"
                  onClick={() => setEmailOpen((o) => !o)}
                  className="inline-flex h-9 items-center justify-center rounded-xl border border-line bg-paper px-3.5 text-[13px] font-medium whitespace-nowrap text-text transition-colors hover:bg-canvas"
                >
                  Email link
                </button>
                <button
                  type="button"
                  onClick={handleRevokeAll}
                  disabled={revokePending}
                  title="Turn off every public link shared for this brand"
                  className="inline-flex h-9 items-center justify-center rounded-xl border border-line bg-paper px-3.5 text-[13px] font-medium whitespace-nowrap text-text-muted transition-colors hover:bg-canvas hover:text-text disabled:cursor-wait disabled:opacity-60"
                >
                  {revokePending ? "Revoking…" : "Revoke links"}
                </button>
                {revokeMsg && <span className={`text-[12.5px] ${revokeMsg.ok ? "text-chart-positive" : "text-red"}`}>{revokeMsg.text}</span>}
                {emailOpen && (
                  <span className="flex w-full flex-wrap items-center gap-2">
                    <input
                      type="email"
                      value={emailTo}
                      onChange={(e) => setEmailTo(e.target.value)}
                      placeholder="name@company.com"
                      aria-label="Recipient email"
                      className="h-9 min-w-0 flex-1 rounded-xl border border-line bg-paper px-3 text-[13px] text-text outline-none focus:border-text-faint sm:max-w-xs"
                    />
                    <button
                      type="button"
                      onClick={handleEmail}
                      disabled={emailPending || !emailTo}
                      className="inline-flex h-9 items-center rounded-xl bg-text px-4 text-[13px] font-medium text-paper disabled:opacity-50"
                    >
                      {emailPending ? "Sending…" : "Send"}
                    </button>
                    {emailMsg && <span className={`text-[12.5px] ${emailMsg.ok ? "text-chart-positive" : "text-red"}`}>{emailMsg.text}</span>}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => window.open(`${dashboardReportHref}?window=${brandReportWindow}`, "_blank", "noopener,noreferrer")}
                  className="inline-flex h-9 min-w-[164px] items-center justify-center gap-2 rounded-xl bg-text px-4 text-[13px] font-medium whitespace-nowrap text-paper shadow-[0_8px_20px_-10px_rgba(23,26,31,0.6)] transition-opacity hover:opacity-90"
                >
                  <FileText className="h-4 w-4 shrink-0" />
                  Generate report
                </button>
              </>
            }
          />
          {CSV_REPORTS.map((r) => {
            const busy = pendingKind === r.kind;
            return (
              <ReportRow
                key={r.kind}
                title={r.title}
                description={r.description}
                icon={r.icon}
                windowDays={csvWindows[r.kind]}
                setWindowDays={(v) => setCsvWindows((prev) => ({ ...prev, [r.kind]: v }))}
                error={errors[r.kind]}
                action={
                  <button
                    type="button"
                    onClick={() => handleCsv(r.kind)}
                    disabled={busy}
                    className="inline-flex h-9 min-w-[164px] items-center justify-center gap-2 rounded-xl border border-line bg-paper px-4 text-[13px] font-medium whitespace-nowrap text-text shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors hover:bg-canvas disabled:cursor-wait disabled:opacity-60"
                  >
                    {busy ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <Download className="h-4 w-4 shrink-0" />}
                    {busy ? "Generating…" : "Generate CSV"}
                  </button>
                }
              />
            );
          })}
        </div>
      </div>

      {/* Per-prompt reports */}
      <div>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-text">Per-prompt reports</h2>
            <p className="mt-0.5 text-sm text-text-muted">A focused report for a single tracked prompt.</p>
          </div>
          {prompts.length > 0 && (
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-text-faint" />
              <input
                type="text"
                placeholder="Search prompts…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 w-full rounded-xl border border-line bg-paper pr-3 pl-8 text-[13px] text-text placeholder:text-text-faint focus:border-text-faint focus:outline-none"
              />
            </div>
          )}
        </div>

        {prompts.length === 0 ? (
          <div className={`${panelClass} mt-4 p-4 sm:p-6`}>
            <EmptyState title="No prompts yet" description="Add prompts from the Prompts page to generate per-prompt reports.">
              <Link
                href={`/orgs/${orgId}/projects/${projectId}/prompts`}
                className="inline-flex items-center gap-1 text-sm font-medium text-text hover:underline"
              >
                Go to Prompts
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </EmptyState>
          </div>
        ) : filteredPrompts.length === 0 ? (
          <div className={`${panelClass} mt-4 p-4 sm:p-6`}>
            <EmptyState title="No prompts match" description="Try a different search." />
          </div>
        ) : (
          <div className="mt-4 space-y-2">
            {filteredPrompts.map((p) => (
              <Link
                key={p.id}
                href={`/orgs/${orgId}/projects/${projectId}/reports/prompts/${p.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-center gap-3.5 rounded-xl border border-line bg-paper px-4 py-3 transition-shadow hover:shadow-[0_8px_24px_-18px_rgba(23,26,31,0.4)]"
              >
                <FileSearch className="h-[18px] w-[18px] shrink-0 text-text-muted" />
                <span className="min-w-0 flex-1 truncate text-sm text-text">{p.text}</span>
                <span className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-line px-3 text-xs font-medium text-text-muted transition-colors group-hover:bg-canvas group-hover:text-text">
                  Open report
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

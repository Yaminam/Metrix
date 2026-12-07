import Link from "next/link";
import { PrintButton } from "./print-button";
import { EntityAvatar } from "@/components/ui/entity-avatar";
import { LogoMark, Wordmark } from "@/components/brand/logo";
import type { ReportBranding } from "@/lib/reports/branding";

export function ReportShell({
  orgId,
  projectId,
  brandName,
  domain,
  reportSubtitle,
  reportTitle,
  windowDays,
  periodLabel,
  generatedAt,
  backHref,
  backLabel,
  branding,
  children,
}: {
  orgId: string;
  projectId: string;
  brandName: string;
  domain: string | null;
  reportSubtitle: string;
  reportTitle: string;
  windowDays: number;
  /** Replaces "Last N days", e.g. a snapshot's month. */
  periodLabel?: string;
  generatedAt: string;
  // Omit to link back to the org-scoped reports list (the default,
  // authenticated case); pass null to hide the link entirely - a public
  // share-link viewer has no org session to go "back" into.
  backHref?: string | null;
  /** Text of the back link (default "Back to Reports"). */
  backLabel?: string;
  /** White-label: the workspace's own name, logo and colour instead of MentionIndex. */
  branding?: ReportBranding;
  children: React.ReactNode;
}) {
  // Validated as #rrggbb when saved; checked again here because it is written into a style tag.
  const accent = branding?.accentColor && /^#[0-9a-fA-F]{6}$/.test(branding.accentColor) ? branding.accentColor : null;
  const resolvedBackHref = backHref === undefined ? `/orgs/${orgId}/projects/${projectId}/reports` : backHref;
  const generatedLabel = new Date(generatedAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

  return (
    <div className="report-root app-atmosphere min-h-screen">
      {/* Standard page size + margins, forcing color printing since Chrome
          strips background colors by default (every pill/wash/highlight
          would otherwise print plain white), and re-declaring every token
          that flips under .dark in globals.css so a report always renders
          light/white regardless of the viewer's dashboard theme - reports
          are branded documents meant to look the same for everyone who
          opens them, not a themed dashboard view. */}
      <style>{`
        @page { size: A4; margin: 16mm 14mm; }
        @media print {
          body { background: #fff !important; }
          .report-root { background: #fff !important; }
          .surface-panel { background: #fff; box-shadow: none; }
        }
        .report-root {
          color-scheme: light;
          --app-atmosphere: radial-gradient(ellipse 80% 45% at 85% 0%, #e7edff, transparent 70%), linear-gradient(180deg, #f8faff, #f4f6fa);
          --color-canvas: #f6f5f2;
          --color-paper: #ffffff;
          --color-line: #e6e4dd;
          --color-text: #14161c;
          --color-text-muted: #6b6f7b;
          --color-text-faint: #9a9da6;
          --color-signal-wash: #e7f3ed;
          --color-amber-wash: #faf1e0;
          --color-red-wash: #f9ebe9;
          --color-chart-grid: #e6e4dd;
          --color-chart-axis: #c3c2b7;
        }
        .report-root, .report-root * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        ${accent ? `.report-root { --color-signal: ${accent}; --color-signal-strong: ${accent}; }` : ""}
      `}</style>

      <div className="no-print sticky top-0 z-20 flex items-center justify-between border-b border-line/70 bg-paper/60 px-6 py-4 backdrop-blur print:hidden">
        {resolvedBackHref ? (
          <Link href={resolvedBackHref} className="text-sm font-medium text-text-muted hover:text-text">
            ← {backLabel ?? "Back to Reports"}
          </Link>
        ) : (
          <span />
        )}
        <PrintButton />
      </div>

      <div className="mx-auto my-5 max-w-[820px] rounded-[24px] border border-line bg-paper px-5 py-8 shadow-sm sm:px-10 sm:py-12 print:my-0 print:max-w-none print:rounded-none print:border-0 print:px-0 print:py-0 print:shadow-none">
        <header className="break-inside-avoid border-b-2 border-signal pb-7">
          <div className="flex items-center gap-2">
            {branding?.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- the agency's own logo, any https host
              <img src={branding.logoUrl} alt={branding.displayName ?? ""} referrerPolicy="no-referrer" className="h-7 w-auto max-w-[180px] object-contain" />
            ) : branding?.displayName ? null : (
              <LogoMark className="h-2.5 w-auto shrink-0 text-text" />
            )}
            {branding?.displayName ? (
              <span className="font-mono text-[11px] font-medium uppercase tracking-widest text-text-faint">{branding.displayName}</span>
            ) : (
              <Wordmark className="text-[15px] text-text" />
            )}
          </div>

          <div className="mt-7 flex items-end justify-between gap-6">
            <div className="flex items-center gap-3.5">
              {domain ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`https://www.google.com/s2/favicons?sz=128&domain=${domain}`}
                  alt=""
                  className="h-12 w-12 shrink-0 rounded-xl border border-line bg-paper object-contain p-1.5"
                />
              ) : (
                <EntityAvatar name={brandName} size="xl" />
              )}
              <div>
                <p className="font-mono text-[11px] font-medium uppercase tracking-widest text-signal-strong">
                  {reportSubtitle}
                </p>
                <h1 className="text-2xl font-bold tracking-tight text-text">{brandName}</h1>
                {domain && <p className="text-sm text-text-muted">{domain}</p>}
              </div>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-xs text-text-faint">Report period</p>
              <p className="text-sm font-medium text-text">{periodLabel ?? `Last ${windowDays} days`}</p>
              <p className="mt-1.5 text-xs text-text-faint">Generated {generatedLabel}</p>
            </div>
          </div>

          <h2 className="mt-6 text-base font-semibold text-text">{reportTitle}</h2>
        </header>

        <div className="mt-7 space-y-7">{children}</div>

        <footer className="mt-10 border-t border-line pt-4 text-center text-[11px] text-text-faint">
          {brandName} · AI Visibility Report · Generated {generatedLabel}
          {branding?.displayName && ` · Prepared by ${branding.displayName}`}
          {branding?.displayName && !branding.hidePlatformBranding && " · Powered by MentionIndex"}
        </footer>
      </div>
    </div>
  );
}

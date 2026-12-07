import Link from "next/link";
import { PrintButton } from "./print-button";
import { EntityAvatar } from "@/components/ui/entity-avatar";
import { Logo, LogoMark } from "@/components/brand/logo";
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
  /** White-label: the workspace's own name, logo and colour instead of Metrix. */
  branding?: ReportBranding;
  children: React.ReactNode;
}) {
  // Validated as #rrggbb when saved; checked again here because it is written into a style tag.
  const accent = branding?.accentColor && /^#[0-9a-fA-F]{6}$/.test(branding.accentColor) ? branding.accentColor : null;
  const whiteLabel = Boolean(branding?.displayName || branding?.logoUrl);
  const resolvedBackHref = backHref === undefined ? `/orgs/${orgId}/projects/${projectId}/reports` : backHref;
  const generatedLabel = new Date(generatedAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  const period = periodLabel ?? `Last ${windowDays} days`;
  // A snapshot's title is its month, already shown as the report period.
  const showTitle = reportTitle !== period;

  const brandAvatar = domain ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`https://www.google.com/s2/favicons?sz=128&domain=${domain}`}
      alt=""
      className="h-14 w-14 shrink-0 rounded-2xl border border-white/10 bg-white object-contain p-2"
    />
  ) : (
    <EntityAvatar name={brandName} size="xl" className="!h-14 !w-14 !rounded-2xl" />
  );

  const meta = [
    { label: "Report period", value: period },
    { label: "Generated", value: generatedLabel },
  ];

  return (
    <div className="report-root app-atmosphere min-h-screen">
      {/* Standard page size + margins, forcing color printing since Chrome
          strips background colors by default (the Ink cover, pills, washes and
          highlights would otherwise print plain white), and re-declaring every
          token that flips under .dark in globals.css so a report always renders
          in the light Metrix palette regardless of the viewer's dashboard theme -
          reports are branded documents meant to look the same for everyone who
          opens them, not a themed dashboard view. */}
      <style>{`
        @page { size: A4; margin: 14mm 12mm; }
        @media print {
          body { background: #fff !important; }
          .report-root { background: #fff !important; }
          .surface-panel { background: #fff; box-shadow: none; }
        }
        .report-root {
          color-scheme: light;
          --app-atmosphere: radial-gradient(ellipse 70% 40% at 88% -4%, #fde6dd, transparent 70%), linear-gradient(180deg, #f7f8f9, #f3f4f6);
          --color-canvas: #f3f4f6;
          --color-paper: #ffffff;
          --color-line: #e3e6ea;
          --color-text: #171a1f;
          --color-text-muted: #5b6470;
          --color-text-faint: #68717d;
          --color-signal: #f05a36;
          --color-signal-strong: #c23f1c;
          --color-signal-wash: #fdeee9;
          --color-brand: #c23f1c;
          --color-brand-wash: #fdeee9;
          --color-amber: #a86a0a;
          --color-amber-wash: #faf1e0;
          --color-red: #b4232f;
          --color-red-wash: #fbebec;
          --color-engine-chatgpt: #12a37f;
          --color-engine-gemini: #3b72f6;
          --color-engine-claude: #c7643a;
          --color-engine-perplexity: #0e8aa3;
          --color-engine-grok: #7d4fa6;
          --color-engine-google: #34a853;
          --color-chart-positive: #2f8a4c;
          --color-chart-neutral: #c9a227;
          --color-chart-negative: #c8304f;
          --color-chart-grid: #eceef1;
          --color-chart-axis: #d5d9de;
        }
        .report-root, .report-root * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        ${accent ? `.report-root { --color-signal: ${accent}; --color-signal-strong: ${accent}; --color-signal-wash: color-mix(in srgb, ${accent} 10%, #fff); }` : ""}
      `}</style>

      <div className="no-print sticky top-0 z-20 border-b border-line/70 bg-paper/70 backdrop-blur-md print:hidden">
        <div className="mx-auto flex h-16 max-w-[900px] items-center justify-between gap-4 px-5">
          {resolvedBackHref ? (
            <Link href={resolvedBackHref} className="text-sm font-medium text-text-muted transition-colors hover:text-text">
              ← {backLabel ?? "Back to Reports"}
            </Link>
          ) : whiteLabel ? (
            <span />
          ) : (
            <Logo markClassName="h-3.5 w-auto" textClassName="text-[18px]" />
          )}
          <PrintButton />
        </div>
      </div>

      <article className="mx-auto my-6 max-w-[860px] overflow-hidden rounded-[22px] border border-line bg-paper shadow-[0_1px_2px_rgba(23,26,31,0.04),0_24px_60px_-36px_rgba(23,26,31,0.35)] print:my-0 print:max-w-none print:overflow-visible print:rounded-none print:border-0 print:shadow-none">
        {whiteLabel ? (
          // White-label cover: light, so any agency logo reads, with the agency accent as the top rule.
          <header className="relative break-inside-avoid border-b border-line px-6 pb-8 pt-9 sm:px-10 print:px-0">
            <span aria-hidden className="absolute inset-x-0 top-0 h-1.5 bg-signal" />
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                {branding?.logoUrl && (
                  // eslint-disable-next-line @next/next/no-img-element -- the agency's own logo, any https host
                  <img src={branding.logoUrl} alt={branding.displayName ?? ""} referrerPolicy="no-referrer" className="h-8 w-auto max-w-[200px] object-contain" />
                )}
                {branding?.displayName && <span className="font-display text-[15px] font-bold tracking-[-0.01em] text-text">{branding.displayName}</span>}
              </div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-signal-strong">{reportSubtitle}</p>
            </div>
            <div className="mt-9 flex items-center gap-4">
              {brandAvatar}
              <div className="min-w-0">
                <h1 className="font-display text-[34px] font-extrabold leading-[1.05] tracking-[-0.035em] text-text">{brandName}</h1>
                {domain && <p className="mt-1 text-sm text-text-muted">{domain}</p>}
              </div>
            </div>
            {showTitle && <p className="mt-5 max-w-[620px] font-display text-lg font-semibold tracking-[-0.015em] text-text">{reportTitle}</p>}
            <dl className="mt-7 grid grid-cols-2 gap-4 border-t border-line pt-5 sm:max-w-[420px]">
              {meta.map((m) => (
                <div key={m.label}>
                  <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-text-faint">{m.label}</dt>
                  <dd className="mt-1 text-sm font-medium text-text">{m.value}</dd>
                </div>
              ))}
            </dl>
          </header>
        ) : (
          // Metrix cover: the Ink field from the identity sheet, with the Orange mark bleeding off the corner.
          <header className="relative isolate break-inside-avoid overflow-hidden bg-[#171A1F] px-6 pb-9 pt-8 text-white sm:px-10 print:rounded-[14px]">
            <LogoMark className="absolute -bottom-28 -right-24 -z-10 h-[330px] w-auto text-[#F05A36]" />
            <div
              aria-hidden
              className="absolute inset-0 -z-20 opacity-60 [background-image:linear-gradient(to_right,rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.05)_1px,transparent_1px)] [background-size:44px_44px] [mask-image:linear-gradient(120deg,black,transparent_70%)]"
            />
            <div className="flex items-center justify-between gap-4">
              <Logo className="!text-white" markClassName="h-4 w-auto" textClassName="text-[21px]" />
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#A4ABB5]">{reportSubtitle}</p>
            </div>
            <div className="mt-12 flex max-w-[600px] items-center gap-4">
              {brandAvatar}
              <div className="min-w-0">
                <h1 className="font-display text-[38px] font-extrabold leading-[1.02] tracking-[-0.04em] text-white">{brandName}</h1>
                {domain && <p className="mt-1 text-sm text-[#A4ABB5]">{domain}</p>}
              </div>
            </div>
            {showTitle && <p className="mt-6 max-w-[560px] font-display text-[19px] font-semibold leading-snug tracking-[-0.015em] text-white/90">{reportTitle}</p>}
            <dl className="mt-9 grid max-w-[420px] grid-cols-2 gap-4 border-t border-white/10 pt-5">
              {meta.map((m) => (
                <div key={m.label}>
                  <dt className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#8B939E]">{m.label}</dt>
                  <dd className="mt-1 text-[13.5px] font-medium text-white">{m.value}</dd>
                </div>
              ))}
            </dl>
          </header>
        )}

        <div className="space-y-10 px-6 py-9 sm:px-10 sm:py-10 print:px-0 print:py-8">{children}</div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-canvas/60 px-6 py-4 text-[11px] text-text-faint sm:px-10 print:bg-transparent print:px-0">
          <span>
            {brandName} · AI visibility report · Generated {generatedLabel}
            {branding?.displayName && ` · Prepared by ${branding.displayName}`}
          </span>
          {(!whiteLabel || !branding?.hidePlatformBranding) && (
            <span className="inline-flex items-center gap-1.5 text-text-muted">
              {whiteLabel ? "Powered by" : null}
              <Logo markClassName="h-2.5 w-auto" textClassName="text-[13px]" />
            </span>
          )}
        </footer>
      </article>
    </div>
  );
}

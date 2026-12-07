// TEMPORARY design preview (development only): renders the branded reports with fictional sample data
// so they can be screenshotted (and printed) without signing in.
//   ?view=prompt    the per-prompt report
//   ?view=snapshot  the monthly snapshot
//   ?branded=1      the white-label version (agency name and accent colour)
import { notFound } from "next/navigation";
import { ReportShell } from "@/features/reports/components/report-shell";
import { DashboardReportView } from "@/features/reports/components/dashboard-report-view";
import { PromptReportView } from "@/features/reports/components/prompt-report-view";
import { SnapshotReportView } from "@/features/reports/components/snapshot-report-view";
import { SAMPLE_PROMPT, SAMPLE_REPORT, SAMPLE_SNAPSHOT } from "./sample-data";

const BRAND_NAMES = ["Northwind Running", "Northwind"];
const COMPETITOR_NAMES = ["Pacer Athletics", "Summit Stride", "Harbor Sport"];

export default async function ReportPreview({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (process.env.NODE_ENV !== "development") notFound();
  const q = await searchParams;
  const view = q.view === "prompt" || q.view === "snapshot" ? q.view : "brand";
  const branding = q.branded === "1" ? { displayName: "Ridgeline Digital", logoUrl: null, accentColor: "#2563EB", hidePlatformBranding: false } : undefined;

  const shell = {
    brand: { subtitle: "AI visibility report", title: "Brand overview", body: <DashboardReportView data={SAMPLE_REPORT} brandNames={BRAND_NAMES} competitorNames={COMPETITOR_NAMES} /> },
    prompt: {
      subtitle: "Prompt report",
      title: "“What are the best running shoes for marathon training?”",
      body: <PromptReportView metrics={SAMPLE_PROMPT} brandNames={BRAND_NAMES} competitorNames={COMPETITOR_NAMES} />,
    },
    snapshot: { subtitle: "Monthly AI visibility report", title: SAMPLE_SNAPSHOT.period.label, body: <SnapshotReportView data={SAMPLE_SNAPSHOT} /> },
  }[view];

  return (
    <ReportShell
      orgId="preview"
      projectId="preview"
      brandName="Northwind Running"
      domain={null}
      reportSubtitle={shell.subtitle}
      reportTitle={shell.title}
      windowDays={30}
      periodLabel={view === "snapshot" ? SAMPLE_SNAPSHOT.period.label : undefined}
      generatedAt="2026-12-08T10:00:00Z"
      backHref={view === "snapshot" ? null : undefined}
      branding={branding}
    >
      {shell.body}
    </ReportShell>
  );
}

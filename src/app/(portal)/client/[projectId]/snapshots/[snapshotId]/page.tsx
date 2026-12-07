import { notFound, redirect } from "next/navigation";
import { createClient } from "@/server/supabase/server";
import { createServiceClient } from "@/server/supabase/service";
import { clientBrand } from "@/server/workspace/client-portal";
import { loadBranding } from "@/lib/reports/branding";
import { ReportShell } from "@/features/reports/components/report-shell";
import { SnapshotReportView } from "@/features/reports/components/snapshot-report-view";
import type { SnapshotData } from "@/lib/reports/snapshot";

export const metadata = { title: "Monthly AI visibility report", robots: { index: false, follow: false } };

export default async function ClientSnapshotPage(props: { params: Promise<{ projectId: string; snapshotId: string }> }) {
  const { projectId, snapshotId } = await props.params;
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  if (!user) redirect(`/login?next=/client/${projectId}`);
  const db = createServiceClient();
  const brand = await clientBrand(db, user, projectId);
  if (!brand) notFound();
  const { data: row } = await db.from("report_snapshots").select("data, created_at").eq("id", snapshotId).eq("project_id", brand.projectId).maybeSingle();
  if (!row) notFound();
  const data = row.data as SnapshotData;
  return (
    <ReportShell
      branding={await loadBranding(db, brand.orgId)}
      orgId={brand.orgId}
      projectId={brand.projectId}
      brandName={brand.brandName}
      domain={brand.domain}
      reportSubtitle="Monthly AI visibility report"
      reportTitle={data.period.label}
      windowDays={30}
      periodLabel={data.period.label}
      generatedAt={row.created_at as string}
      backHref={`/client/${brand.projectId}`}
      backLabel="Back to overview"
    >
      <SnapshotReportView data={data} />
    </ReportShell>
  );
}

import { notFound } from "next/navigation";
import { getProjectContext } from "@/server/workspace/project-context";
import { ReportShell } from "@/features/reports/components/report-shell";
import { loadBranding } from "@/lib/reports/branding";
import { ReportsUpgrade } from "@/features/reports/components/reports-upgrade";
import { SnapshotReportView } from "@/features/reports/components/snapshot-report-view";
import { reportsAllowed } from "@/lib/reports/plan-gate";
import type { SnapshotData } from "@/lib/reports/snapshot";
import { SnapshotShareButton } from "@/features/reports/components/snapshot-share-button";
import { canManageShares } from "@/server/reports/share-access";

export default async function SnapshotPage(props: { params: Promise<{ orgId: string; projectId: string; snapshotId: string }> }) {
  const { orgId, projectId, snapshotId } = await props.params;
  const { supabase, project, org, user } = await getProjectContext(orgId, projectId);
  if (!reportsAllowed(org?.plan)) return <ReportsUpgrade orgId={orgId} />;

  const { data: row } = await supabase
    .from("report_snapshots")
    .select("data, created_at")
    .eq("id", snapshotId)
    .eq("project_id", projectId)
    .maybeSingle();
  if (!row) notFound();
  const data = row.data as SnapshotData;
  const canShare = await canManageShares(supabase, orgId, user?.id);

  return (
    <ReportShell
      branding={await loadBranding(supabase, orgId)}
      orgId={orgId}
      projectId={projectId}
      brandName={project.brand_name}
      domain={project.domain}
      reportSubtitle="Monthly AI visibility report"
      reportTitle={data.period.label}
      windowDays={30}
      periodLabel={data.period.label}
      generatedAt={row.created_at as string}
    >
      {canShare && <SnapshotShareButton orgId={orgId} projectId={projectId} snapshotId={snapshotId} />}
      <SnapshotReportView data={data} />
    </ReportShell>
  );
}

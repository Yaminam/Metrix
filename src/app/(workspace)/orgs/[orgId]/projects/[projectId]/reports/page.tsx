import { getProjectContext } from "@/server/workspace/project-context";
import { AppShell } from "@/features/workspace/components/shell/app-shell";
import { ReportsListView } from "@/features/dashboard/components/reports-list-view";
import { ReportsUpgrade } from "@/features/reports/components/reports-upgrade";
import { reportsAllowed } from "@/lib/reports/plan-gate";
import { SnapshotsPanel, type SnapshotListItem } from "@/features/reports/components/snapshots-panel";
import type { SnapshotData } from "@/lib/reports/snapshot";

function nowIso() {
  return new Date().toISOString();
}

export default async function ReportsPage(props: {
  params: Promise<{ orgId: string; projectId: string }>;
}) {
  const { orgId, projectId } = await props.params;
  const { supabase, user, org, project, workspaces } = await getProjectContext(
    orgId,
    projectId,
  );

  const [{ data: prompts }, { data: snapshotRows }, { data: membership }] = await Promise.all([
    supabase.from("prompts").select("id, text").eq("project_id", projectId).eq("is_active", true).order("created_at", { ascending: false }),
    supabase.from("report_snapshots").select("id, period_start, created_at, data").eq("project_id", projectId).order("period_start", { ascending: false }).limit(24),
    user ? supabase.from("org_members").select("role").eq("org_id", orgId).eq("user_id", user.id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const snapshots: SnapshotListItem[] = (snapshotRows ?? []).map((s) => {
    const d = s.data as SnapshotData;
    return { id: s.id as string, periodStart: s.period_start as string, label: d.period.label, createdAt: s.created_at as string, visibility: d.visibility.current, delta: d.visibility.delta };
  });

  return (
    <AppShell
      workspace={org}
      workspaces={workspaces}
      activeBrandId={projectId}
      activeNav="reports"
      breadcrumbs={[
        {
          label: project.brand_name,
          href: `/orgs/${orgId}/projects/${projectId}`,
        },
        { label: "Reports" },
      ]}
      userEmail={user?.email ?? ""}
    >
      {!reportsAllowed(org.plan) ? (
        <ReportsUpgrade orgId={orgId} />
      ) : (
        <div className="space-y-5">
          <SnapshotsPanel
            orgId={orgId}
            projectId={projectId}
            snapshots={snapshots}
            canDelete={membership?.role === "owner" || membership?.role === "admin"}
            now={nowIso()}
          />
          <ReportsListView
            orgId={orgId}
            projectId={projectId}
            brandName={project.brand_name}
            domain={project.domain}
            prompts={prompts ?? []}
            dashboardReportHref={`/orgs/${orgId}/projects/${projectId}/reports/dashboard`}
          />
        </div>
      )}
    </AppShell>
  );
}

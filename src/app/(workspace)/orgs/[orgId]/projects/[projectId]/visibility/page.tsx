import { getProjectContext } from "@/server/workspace/project-context";
import { AppShell } from "@/features/workspace/components/shell/app-shell";
import { getVisibilityPageMetrics } from "@/lib/metrics/real-metrics";
import { getVisibilityComparison } from "@/lib/metrics/visibility-comparison";
import { VisibilityView } from "@/features/dashboard/components/visibility-view";

const WINDOW_OPTIONS = [7, 30, 90] as const;

export default async function VisibilityPage(props: {
  params: Promise<{ orgId: string; projectId: string }>;
  searchParams: Promise<{ days?: string }>;
}) {
  const { orgId, projectId } = await props.params;
  const { days: daysParam } = await props.searchParams;
  const days = WINDOW_OPTIONS.find((d) => String(d) === daysParam) ?? 30;
  const { supabase, user, org, project, workspaces } = await getProjectContext(orgId, projectId);

  const [metrics, comparison, { count: promptsCount }] = await Promise.all([
    getVisibilityPageMetrics(supabase, projectId, days),
    getVisibilityComparison(supabase, projectId, days),
    supabase.from("prompts").select("id", { count: "exact", head: true }).eq("project_id", projectId),
  ]);

  return (
    <AppShell
      workspace={org}
      workspaces={workspaces}
      activeBrandId={projectId}
      activeNav="visibility"
      breadcrumbs={[
        { label: project.brand_name, href: `/orgs/${orgId}/projects/${projectId}` },
        { label: "Visibility" },
      ]}
      userEmail={user?.email ?? ""}
    >
      <VisibilityView
        orgId={orgId}
        projectId={projectId}
        brandName={project.brand_name}
        domain={project.domain}
        country={project.country}
        promptsCount={promptsCount ?? 0}
        days={days}
        windowOptions={[...WINDOW_OPTIONS]}
        metrics={metrics}
        comparison={comparison}
      />
    </AppShell>
  );
}

import { getProjectContext } from "@/server/workspace/project-context";
import { AppShell } from "@/features/workspace/components/shell/app-shell";
import { getRecommendationsPageMetrics } from "@/lib/metrics/recommendations";
import { RecommendationsView } from "@/features/dashboard/components/recommendations-view";

const WINDOW_OPTIONS = [7, 30, 90] as const;

export default async function RecommendationsPage(props: {
  params: Promise<{ orgId: string; projectId: string }>;
  searchParams: Promise<{ days?: string }>;
}) {
  const { orgId, projectId } = await props.params;
  const { days: daysParam } = await props.searchParams;
  const days = WINDOW_OPTIONS.find((d) => String(d) === daysParam) ?? 30;
  const { supabase, user, org, project, workspaces } = await getProjectContext(orgId, projectId);

  const { data: projectEngines } = await supabase
    .from("project_engines")
    .select("engine_id")
    .eq("project_id", projectId);
  const enabledEngineIds = (projectEngines ?? []).map((pe) => pe.engine_id);

  const metrics = await getRecommendationsPageMetrics(supabase, projectId, project.domain, enabledEngineIds, days);

  return (
    <AppShell
      workspace={org}
      workspaces={workspaces}
      activeBrandId={projectId}
      activeNav="recommendations"
      breadcrumbs={[
        { label: project.brand_name, href: `/orgs/${orgId}/projects/${projectId}` },
        { label: "Recommendations" },
      ]}
      userEmail={user?.email ?? ""}
    >
      <RecommendationsView
        orgId={orgId}
        projectId={projectId}
        brandName={project.brand_name}
        domain={project.domain}
        days={days}
        windowOptions={[...WINDOW_OPTIONS]}
        metrics={metrics}
      />
    </AppShell>
  );
}

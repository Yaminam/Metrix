import { getProjectContext } from "@/server/workspace/project-context";
import { AppShell } from "@/features/workspace/components/shell/app-shell";
import { ErrorBanner } from "@/components/ui/app-kit";
import { PromptsView } from "@/features/dashboard/components/prompts-view";
import { getPromptsPageMetrics } from "@/lib/metrics/prompts-page";
import { TRIAL_TEMPLATE_LIMIT } from "@/lib/prompts/templates";
import { sortByEngineOrder, ENGINE_META, type EngineId } from "@/config/engines";

export default async function PromptsPage(props: {
  params: Promise<{ orgId: string; projectId: string }>;
  searchParams: Promise<{ error?: string; window?: string }>;
}) {
  const { orgId, projectId } = await props.params;
  const { error, window: windowParam } = await props.searchParams;
  const { supabase, user, org, project, workspaces } = await getProjectContext(orgId, projectId);

  const windowDays = [7, 30, 90].includes(Number(windowParam)) ? Number(windowParam) : 30;
  const isTrial = org.plan === "trial";

  const [metrics, { data: limits }, { data: orgProjects }, { data: projectEngines }] = await Promise.all([
    getPromptsPageMetrics(supabase, projectId, windowDays),
    supabase.from("plan_limits").select("max_prompts").eq("plan", org.plan).single(),
    supabase.from("projects").select("id").eq("org_id", orgId),
    supabase.from("project_engines").select("engine_id").eq("project_id", projectId),
  ]);

  const projectIds = (orgProjects ?? []).map((p) => p.id);
  const { count: orgPromptCount } = await supabase
    .from("prompts")
    .select("id", { count: "exact", head: true })
    .in("project_id", projectIds);

  const effectiveLimit = isTrial
    ? Math.min(limits?.max_prompts ?? TRIAL_TEMPLATE_LIMIT, TRIAL_TEMPLATE_LIMIT)
    : limits?.max_prompts;
  const atLimit = effectiveLimit !== undefined && (orgPromptCount ?? 0) >= effectiveLimit;

  const enabledEngines = sortByEngineOrder(
    (projectEngines ?? [])
      .map((pe) => ({ id: pe.engine_id }))
      .filter((e) => e.id in ENGINE_META),
  ).map((e) => {
    const id = e.id as EngineId;
    return { id, label: ENGINE_META[id].label, colorVar: ENGINE_META[id].colorVar };
  });

  return (
    <AppShell
      workspace={org}
      workspaces={workspaces}
      activeBrandId={projectId}
      activeNav="prompts"
      breadcrumbs={[
        { label: project.brand_name, href: `/orgs/${orgId}/projects/${projectId}` },
        { label: "Prompts" },
      ]}
      userEmail={user?.email ?? ""}
    >
      {error && (
        <div className="mb-5">
          <ErrorBanner message={error} />
        </div>
      )}
      <PromptsView
        orgId={orgId}
        projectId={projectId}
        brandName={project.brand_name}
        domain={project.domain}
        metrics={metrics}
        enabledEngines={enabledEngines}
        isTrial={isTrial}
        atLimit={atLimit}
        effectiveLimit={effectiveLimit}
        orgPromptCount={orgPromptCount ?? 0}
        windowDays={windowDays}
      />
    </AppShell>
  );
}

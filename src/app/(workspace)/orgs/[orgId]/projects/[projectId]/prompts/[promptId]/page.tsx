import { getProjectContext } from "@/server/workspace/project-context";
import { AppShell } from "@/features/workspace/components/shell/app-shell";
import { PromptDetailView } from "@/features/dashboard/components/prompt-detail-view";
import { getPromptDetailMetrics } from "@/lib/metrics/prompt-detail";
import { sortByEngineOrder, ENGINE_META, type EngineId } from "@/config/engines";

export default async function PromptDetailPage(props: {
  params: Promise<{ orgId: string; projectId: string; promptId: string }>;
  searchParams: Promise<{ window?: string }>;
}) {
  const { orgId, projectId, promptId } = await props.params;
  const { window: windowParam } = await props.searchParams;
  const { supabase, user, org, project, workspaces } = await getProjectContext(orgId, projectId);

  const windowDays = [7, 30, 90].includes(Number(windowParam)) ? Number(windowParam) : 30;

  // `category` comes from migration 0015. If that column is missing the whole query fails, which used to
  // show up as a 404 for every prompt, so fall back to the columns every database has.
  const first = await supabase.from("prompts").select("id, text, category").eq("id", promptId).eq("project_id", projectId).maybeSingle();
  let prompt = first.data;
  if (first.error) {
    console.error(`prompt page: could not load prompt ${promptId}:`, first.error.message);
    const fallback = await supabase.from("prompts").select("id, text").eq("id", promptId).eq("project_id", projectId).maybeSingle();
    prompt = fallback.data ? { ...fallback.data, category: null } : null;
  }

  const [{ data: projectEngines }, { data: brandRow }, { data: competitorRows }, metrics] = await Promise.all([
    supabase.from("project_engines").select("engine_id").eq("project_id", projectId),
    supabase.from("projects").select("brand_aliases").eq("id", projectId).single(),
    supabase.from("competitors").select("name").eq("project_id", projectId),
    getPromptDetailMetrics(supabase, promptId, windowDays),
  ]);

  if (!prompt) {
    // Say why instead of a bare 404: is the id unknown, in another brand, or did the query itself fail?
    const { data: anywhere, error: lookupError } = await supabase.from("prompts").select("id, project_id").eq("id", promptId).maybeSingle();
    const reason = first.error
      ? `The database returned an error: ${first.error.message}`
      : lookupError
        ? `The lookup failed: ${lookupError.message}`
        : anywhere
          ? "This question belongs to a different brand."
          : "No question with this id exists, or you don't have access to it.";
    console.error(`prompt page: ${promptId} not shown for project ${projectId}: ${reason}`);
    return (
      <AppShell
        workspace={org}
        workspaces={workspaces}
        activeBrandId={projectId}
        activeNav="prompts"
        breadcrumbs={[{ label: project.brand_name, href: `/orgs/${orgId}/projects/${projectId}` }, { label: "Prompts", href: `/orgs/${orgId}/projects/${projectId}/prompts` }, { label: "Question not found" }]}
        userEmail={user?.email ?? ""}
      >
        <div className="surface-panel mx-auto max-w-xl p-6 text-center">
          <h1 className="text-lg font-semibold text-text">We couldn&apos;t open this question</h1>
          <p className="mt-2 text-sm text-text-muted">{reason}</p>
          <p className="mt-1 break-all font-mono text-[11px] text-text-faint">{promptId}</p>
          <a href={`/orgs/${orgId}/projects/${projectId}/prompts`} className="mt-4 inline-block text-sm font-medium text-text underline underline-offset-4">
            Back to prompts
          </a>
        </div>
      </AppShell>
    );
  }

  // Every name the brand is known by, plus every tracked competitor - used
  // to highlight literal mentions in each run's raw response text.
  const brandNames = [project.brand_name, ...((brandRow?.brand_aliases as string[] | null) ?? [])].filter(
    (n): n is string => Boolean(n && n.trim()),
  );
  const competitorNames = (competitorRows ?? []).map((c) => c.name);

  const enabledEngines = sortByEngineOrder(
    (projectEngines ?? []).map((pe) => ({ id: pe.engine_id })).filter((e) => e.id in ENGINE_META),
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
        { label: "Prompts", href: `/orgs/${orgId}/projects/${projectId}/prompts` },
        { label: prompt.text.length > 40 ? `${prompt.text.slice(0, 40)}…` : prompt.text },
      ]}
      userEmail={user?.email ?? ""}
    >
      <PromptDetailView
        orgId={orgId}
        projectId={projectId}
        brandName={project.brand_name}
        brandNames={brandNames}
        competitorNames={competitorNames}
        prompt={prompt}
        enabledEngines={enabledEngines}
        metrics={metrics}
        windowDays={windowDays}
      />
    </AppShell>
  );
}

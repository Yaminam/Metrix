import { getProjectContext } from "@/server/workspace/project-context";
import { AppShell } from "@/features/workspace/components/shell/app-shell";
import { QueryFanoutBoard, type FanoutEntry } from "@/features/dashboard/components/query-fanout-board";
import { selectInChunks } from "@/lib/supabase/in-chunks";
import { getCitationsPageMetrics } from "@/lib/metrics/real-metrics";
import { getRecommendationsPageMetrics } from "@/lib/metrics/recommendations";
import { ENGINE_META, sortByEngineOrder, type EngineId } from "@/config/engines";

export default async function QueryFanOutPage(props: {
  params: Promise<{ orgId: string; projectId: string }>;
}) {
  const { orgId, projectId } = await props.params;
  const { supabase, user, org, project, workspaces } = await getProjectContext(orgId, projectId);

  const [{ data: prompts }, { data: projectEngines }] = await Promise.all([
    supabase.from("prompts").select("id, text").eq("project_id", projectId).order("created_at", { ascending: false }),
    supabase.from("project_engines").select("engine_id").eq("project_id", projectId),
  ]);

  const promptIds = (prompts ?? []).map((p) => p.id);
  const enabledEngineIds = (projectEngines ?? []).map((pe) => pe.engine_id);

  const [fanoutRows, citations, recommendations] = await Promise.all([
    // Chunked: a single .in() with hundreds of ids exceeds the URL limit.
    selectInChunks<{ prompt_id: string; sub_query: string; created_at: string }>(promptIds, (ids) =>
      supabase.from("prompt_fanout_queries").select("prompt_id, sub_query, created_at").in("prompt_id", ids),
    ),
    getCitationsPageMetrics(supabase, projectId, project.domain, 30),
    getRecommendationsPageMetrics(supabase, projectId, project.domain, enabledEngineIds, 30),
  ]);

  const fanoutByPrompt: Record<string, FanoutEntry> = {};
  for (const row of fanoutRows) {
    const entry = (fanoutByPrompt[row.prompt_id] ??= { queries: [], updatedAt: row.created_at });
    entry.queries.push(row.sub_query);
    if (row.created_at > entry.updatedAt!) entry.updatedAt = row.created_at;
  }

  // Fan-out is generated with the brand's first enabled engine (see fanout-actions).
  const generatorId = sortByEngineOrder(enabledEngineIds.map((id) => ({ id })))[0]?.id as EngineId | undefined;

  return (
    <AppShell
      workspace={org}
      workspaces={workspaces}
      activeBrandId={projectId}
      activeNav="query-fan-out"
      breadcrumbs={[
        { label: project.brand_name, href: `/orgs/${orgId}/projects/${projectId}` },
        { label: "Query Fan-Out" },
      ]}
      userEmail={user?.email ?? ""}
    >
      <QueryFanoutBoard
        orgId={orgId}
        projectId={projectId}
        brandName={project.brand_name}
        domain={project.domain}
        isTrial={org.plan === "trial"}
        generator={generatorId && generatorId in ENGINE_META ? { id: generatorId, label: ENGINE_META[generatorId].label } : null}
        prompts={prompts ?? []}
        fanoutByPrompt={fanoutByPrompt}
        recentSources={citations.detail.slice(0, 6)}
        ownDomainPct={recommendations.ownDomainPct}
        opportunityCount={recommendations.opportunityCount}
      />
    </AppShell>
  );
}

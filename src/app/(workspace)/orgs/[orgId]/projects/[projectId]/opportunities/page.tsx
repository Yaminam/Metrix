import { getProjectContext } from "@/server/workspace/project-context";
import { countInChunks } from "@/lib/supabase/in-chunks";
import { AppShell } from "@/features/workspace/components/shell/app-shell";
import { Card, EmptyState } from "@/components/ui/app-kit";
import { OpportunitiesView, type Opportunity, type CachedAnalysis } from "@/features/dashboard/components/opportunities-view";

export default async function OpportunitiesPage(props: {
  params: Promise<{ orgId: string; projectId: string }>;
}) {
  const { orgId, projectId } = await props.params;
  const { supabase, user, org, project, workspaces } = await getProjectContext(orgId, projectId);

  const { data: promptRows } = await supabase.from("prompts").select("id").eq("project_id", projectId);
  const promptIds = (promptRows ?? []).map((p) => p.id);

  const { data: checkRows } = promptIds.length
    ? await supabase.from("checks").select("id").in("prompt_id", promptIds)
    : { data: [] as { id: string }[] };
  const checkIds = (checkRows ?? []).map((c) => c.id);

  // Chunked: a single .in() with hundreds of ids exceeds the URL limit.
  const resultCount = await countInChunks(checkIds, (ids) =>
    supabase.from("check_results").select("id", { count: "exact", head: true }).in("check_id", ids),
  );

  const { data: opportunities } = await supabase.rpc("get_project_opportunities", {
    target_project_id: projectId,
  });

  const rows = (opportunities ?? []) as Opportunity[];

  // Hydrate any already-generated analyses so a page reload doesn't lose
  // them and doesn't need a client-side fetch just to show what's cached.
  const [{ data: analysisRows }, { data: planRows }] = await Promise.all([
    promptIds.length
      ? supabase
          .from("opportunity_analyses")
          .select("prompt_id, competitor_name, summary, likely_reason, recommended_action, created_at")
          .in("prompt_id", promptIds)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as CachedAnalysis[] }),
    supabase
      .from("improvement_plans")
      .select("summary, actions, created_at")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false })
      .limit(1),
  ]);

  // Only the most recent analysis per (prompt, competitor) pair matters.
  const latestAnalysisByKey = new Map<string, CachedAnalysis>();
  for (const row of (analysisRows ?? []) as CachedAnalysis[]) {
    const key = `${row.prompt_id}:${row.competitor_name}`;
    if (!latestAnalysisByKey.has(key)) latestAnalysisByKey.set(key, row);
  }

  const plan = planRows && planRows.length > 0 ? planRows[0] : null;

  return (
    <AppShell
      workspace={org}
      workspaces={workspaces}
      activeBrandId={projectId}
      activeNav="opportunities"
      breadcrumbs={[
        { label: project.brand_name, href: `/orgs/${orgId}/projects/${projectId}` },
        { label: "Opportunities" },
      ]}
      userEmail={user?.email ?? ""}
    >
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-semibold text-text">Opportunities</h1>
          <p className="text-sm text-text-muted">
            Prompts where {project.brand_name} has low AI visibility but a competitor is doing well - last 30
            days.
          </p>
        </div>

        {rows.length === 0 ? (
          <Card className="p-4 sm:p-6">
            {!resultCount ? (
              <EmptyState
                title="Opportunities appear after your next check run"
                description="This brand hasn't run any checks since visibility scoring was enabled. Run checks from the Overview page, then come back here."
              />
            ) : (
              <EmptyState
                title="No visibility gaps found"
                description="Your brand's mention rate isn't meaningfully behind a competitor's on any tracked prompt in the last 30 days. Nice work."
              />
            )}
          </Card>
        ) : (
          <OpportunitiesView
            orgId={orgId}
            projectId={projectId}
            opportunities={rows}
            analysesByKey={Object.fromEntries(latestAnalysisByKey)}
            initialPlan={plan}
          />
        )}
      </div>
    </AppShell>
  );
}

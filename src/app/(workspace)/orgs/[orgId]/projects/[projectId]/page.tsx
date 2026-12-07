import { getProjectContext } from "@/server/workspace/project-context";
import { AppShell } from "@/features/workspace/components/shell/app-shell";
import { ErrorBanner } from "@/components/ui/app-kit";
import { OverviewDashboard } from "@/features/dashboard/components/overview-dashboard";
import { getRealOverviewMetrics, getVisibilityPageMetrics } from "@/lib/metrics/real-metrics";
import { getOverviewExtras } from "@/lib/metrics/overview-extras";
import { sortByEngineOrder, ENGINE_META, TRIAL_ENGINE_IDS, type EngineId } from "@/config/engines";
import { displayModelName } from "@/lib/engines/model-tiers";
import { shownTier } from "@/server/engines/shown-tier";
import { loadPromptEvidence } from "@/lib/metrics/prompt-evidence";
import { describeChanges, type ChangeSummary } from "@/server/runs/changes";

function thirtyDaysAgoIso() {
  return new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
}

function trialDaysLeft(plan: string, trialEndsAt: string | null): number | null {
  if (plan !== "trial" || !trialEndsAt) return null;
  const days = Math.ceil((new Date(trialEndsAt).getTime() - Date.now()) / 86_400_000);
  return Math.max(0, days);
}

export default async function ProjectOverviewPage(props: {
  params: Promise<{ orgId: string; projectId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { orgId, projectId } = await props.params;
  const { error } = await props.searchParams;
  const { supabase, user, org, project, workspaces } = await getProjectContext(orgId, projectId);

  const [{ data: competitors }, { data: prompts }] = await Promise.all([
    supabase.from("competitors").select("name").eq("project_id", projectId).order("created_at", { ascending: true }),
    supabase.from("prompts").select("id, text").eq("project_id", projectId).order("created_at", { ascending: false }),
  ]);

  const competitorNames = (competitors ?? []).map((c) => c.name);
  const promptTexts = (prompts ?? []).map((p) => p.text);
  const promptIds = (prompts ?? []).map((p) => p.id);

  const [metrics, visibilityMetrics, extras, { data: engines }, { data: projectEngines }, { data: limits }, { count: evaluations30d }, { count: activeRuns }, { data: latestChange }] =
    await Promise.all([
      getRealOverviewMetrics(supabase, projectId, project.domain),
      getVisibilityPageMetrics(supabase, projectId, 30),
      getOverviewExtras(supabase, orgId, projectId, 30),
      supabase.from("engines").select("id, display_name").eq("is_active", true),
      supabase.from("project_engines").select("engine_id").eq("project_id", projectId),
      supabase.from("plan_limits").select("max_engines_per_project").eq("plan", org.plan).single(),
      promptIds.length
        ? supabase.from("checks").select("id", { count: "exact", head: true }).in("prompt_id", promptIds).gte("run_at", thirtyDaysAgoIso())
        : Promise.resolve({ count: 0 }),
      supabase.from("runs").select("id", { count: "exact", head: true }).eq("project_id", projectId).in("status", ["queued", "running"]),
      supabase.from("run_changes").select("created_at, summary").eq("project_id", projectId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    ]);

  const promptEvidence = await loadPromptEvidence(supabase, metrics);

  // What changed in the latest run compared with the one before it (null before the second run).
  const changeSummary = latestChange?.summary as ChangeSummary | undefined;
  const sinceLastRun =
    latestChange && changeSummary && !changeSummary.first ? { at: latestChange.created_at as string, lines: describeChanges(changeSummary) } : null;

  const enabledEngineIds = new Set((projectEngines ?? []).map((pe) => pe.engine_id));
  const visibilityByEngine = new Map(metrics.engineBreakdown.map((e) => [e.id, e.visibility]));

  const engineWidgetRows = sortByEngineOrder((engines ?? []).filter((e) => e.id in ENGINE_META)).map((e) => {
    const id = e.id as EngineId;
    return {
      id,
      label: ENGINE_META[id].label,
      colorVar: ENGINE_META[id].colorVar,
      model: displayModelName(id, shownTier(org.plan)),
      enabled: enabledEngineIds.has(id),
      locked: org.plan === "trial" && !TRIAL_ENGINE_IDS.includes(id),
      visibility: visibilityByEngine.get(id) ?? null,
    };
  });

  return (
    <AppShell
      workspace={org}
      workspaces={workspaces}
      activeBrandId={projectId}
      activeNav="overview"
      breadcrumbs={[{ label: project.brand_name }]}
      userEmail={user?.email ?? ""}
    >
      {error && (
        <div className="mb-6">
          <ErrorBanner message={error} />
        </div>
      )}
      <OverviewDashboard
        orgId={orgId}
        projectId={projectId}
        brandName={project.brand_name}
        domain={project.domain}
        country={project.country}
        plan={org.plan}
        promptsCount={promptTexts.length}
        metrics={metrics}
        dates={visibilityMetrics.dates}
        trendByEngine={visibilityMetrics.trendByEngine}
        trendAll={visibilityMetrics.trendAll}
        extras={extras}
        trialDaysLeft={trialDaysLeft(org.plan, extras.trialEndsAt)}
        engineWidgetRows={engineWidgetRows}
        maxEngines={Math.min(limits?.max_engines_per_project ?? 1, engineWidgetRows.length)}
        competitorCount={competitorNames.length}
        evaluations30d={evaluations30d ?? 0}
        hasActiveRun={(activeRuns ?? 0) > 0}
        sinceLastRun={sinceLastRun}
        promptEvidence={promptEvidence}
        questions={promptTexts.slice(0, 3)}
      />
    </AppShell>
  );
}

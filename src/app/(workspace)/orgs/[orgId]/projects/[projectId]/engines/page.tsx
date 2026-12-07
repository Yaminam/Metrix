import { getProjectContext } from "@/server/workspace/project-context";
import { AppShell } from "@/features/workspace/components/shell/app-shell";
import { ErrorBanner } from "@/components/ui/app-kit";
import { EnginesView } from "@/features/dashboard/components/engines-view";
import { LogoMark } from "@/components/brand/logo";
import { BrandLogo } from "@/features/dashboard/components/metric-bits";
import { hostOf } from "@/lib/host";
import { sortByEngineOrder, ENGINE_META, TRIAL_ENGINE_IDS, type EngineId } from "@/config/engines";
import { displayModelName } from "@/lib/engines/model-tiers";
import { shownTier } from "@/server/engines/shown-tier";
import { searchEnabled } from "@/server/engines/search-mode";

export default async function EnginesPage(props: {
  params: Promise<{ orgId: string; projectId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { orgId, projectId } = await props.params;
  const { error } = await props.searchParams;
  const { supabase, user, org, project, workspaces } = await getProjectContext(orgId, projectId);

  const [{ data: engines }, { data: projectEngines }, { data: limits }] = await Promise.all([
    supabase.from("engines").select("id, display_name, cost_per_check_usd").eq("is_active", true),
    supabase.from("project_engines").select("engine_id").eq("project_id", projectId),
    supabase.from("plan_limits").select("max_engines_per_project").eq("plan", org.plan).single(),
  ]);

  const projectEngineById = new Map((projectEngines ?? []).map((pe) => [pe.engine_id, pe]));
  const orderedEngines = sortByEngineOrder(engines ?? []);
  // The plan decides which model each engine runs (Starter fast, Pro better, Advanced latest).
  // The plan's models while online checkout is off (see shownTier).
  const planTier = shownTier(org.plan);
  const isTrial = org.plan === "trial";
  // Show the model that actually answers: with web search on, some engines switch to a search-capable model.
  const searchOn = searchEnabled();

  const engineRows = orderedEngines.map((engine) => {
    const id = engine.id as EngineId;
    const projectEngine = projectEngineById.get(engine.id);
    return {
      id: engine.id,
      displayName: engine.display_name,
      colorVar: ENGINE_META[id]?.colorVar ?? "currentColor",
      enabled: Boolean(projectEngine),
      locked: isTrial && !TRIAL_ENGINE_IDS.includes(id),
      model: displayModelName(id, planTier),
    };
  });
  const lockedCount = engineRows.filter((e) => e.locked).length;
  const trialNames = TRIAL_ENGINE_IDS.map((id) => ENGINE_META[id].label).join(" and ");

  return (
    <AppShell
      workspace={org}
      workspaces={workspaces}
      activeBrandId={projectId}
      activeNav="llms"
      breadcrumbs={[
        { label: project.brand_name, href: `/orgs/${orgId}/projects/${projectId}` },
        { label: "Engines" },
      ]}
      userEmail={user?.email ?? ""}
    >
      <div className="space-y-5">
        {error && <ErrorBanner message={error} />}

        <div className="relative overflow-hidden rounded-2xl border border-line bg-[linear-gradient(120deg,var(--color-paper)_0%,var(--color-paper)_45%,#e9e9ee_100%)] dark:bg-[linear-gradient(120deg,var(--color-paper)_0%,var(--color-canvas)_100%)]">
          <LogoMark accent={false} className="pointer-events-none absolute right-24 -bottom-20 hidden h-64 w-auto text-text/[0.04] sm:block" />
          <div className="relative flex flex-wrap items-center justify-between gap-4 sm:gap-6 px-4 sm:px-6 py-6 sm:px-8 sm:py-7">
            <div className="min-w-0 max-w-3xl">
              <h1 className="font-display text-2xl sm:text-3xl leading-tight font-bold tracking-tight text-text">LLMs</h1>
              <p className="mt-1 text-sm text-text-muted">
                Official APIs for every engine, except Google AI Mode, which has none and is read through a licensed search-data provider. Pick which engines to check <span className="font-medium text-text">{project.brand_name}</span> against
                and test whether a model is responding right now. Your plan sets which model each engine runs.
              </p>
              {isTrial && lockedCount > 0 && (
                <p className="mt-2 text-sm text-text">
                  Trial workspaces include {trialNames}. Upgrade to unlock the other {lockedCount} engine{lockedCount === 1 ? "" : "s"}.
                </p>
              )}
            </div>
            <BrandLogo name={project.brand_name} domain={hostOf(project.domain)} size="lg" />
          </div>
        </div>

        <EnginesView
          orgId={orgId}
          projectId={projectId}
          plan={org.plan}
          planTier={planTier}
          searchOn={searchOn}
          maxEngines={Math.min(limits?.max_engines_per_project ?? 1, engineRows.length)}
          engines={engineRows}
        />
      </div>
    </AppShell>
  );
}

import { AppShell } from "@/features/workspace/components/shell/app-shell";
import { StrengthsView } from "@/features/dashboard/components/strengths-view";
import { getProjectContext } from "@/server/workspace/project-context";
import { getRealOverviewMetrics } from "@/lib/metrics/real-metrics";
import { getRanking } from "@/lib/metrics/ranking";
import { getVisibilityComparison } from "@/lib/metrics/visibility-comparison";
import { collectDomains, latestByDomain, type StoredCheck } from "@/server/readiness/project";
import { selectInChunks } from "@/lib/supabase/in-chunks";
import { buildStrengths, strengthsAllowed } from "@/lib/metrics/strengths";

export const metadata = { title: "What you do better", robots: { index: false } };

const WINDOW_DAYS = 30;

/** Start of the measured window, as an ISO timestamp. */
function windowStart(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

export default async function StrengthsPage(props: { params: Promise<{ orgId: string; projectId: string }> }) {
  const { orgId, projectId } = await props.params;
  const { supabase, user, org, project, workspaces } = await getProjectContext(orgId, projectId);

  const since = windowStart(WINDOW_DAYS);
  const [metrics, ranking, comparison, { data: aliases }, { data: rows }, { data: profile }, { data: prompts }, { count: engines }, { count: competitors }] = await Promise.all([
    getRealOverviewMetrics(supabase, projectId, project.domain, WINDOW_DAYS),
    getRanking(supabase, projectId, WINDOW_DAYS, null).catch(() => ({ rows: [], totalAnswers: 0 })),
    getVisibilityComparison(supabase, projectId, WINDOW_DAYS),
    supabase.from("project_domain_aliases").select("domain").eq("project_id", projectId),
    supabase.from("readiness_checks").select("domain, score, grade, report, created_at").eq("project_id", projectId).order("created_at", { ascending: false }).limit(80),
    supabase.from("projects").select("domain, category, description, brand_aliases").eq("id", projectId).single(),
    supabase.from("prompts").select("id").eq("project_id", projectId),
    supabase.from("project_engines").select("engine_id", { count: "exact", head: true }).eq("project_id", projectId),
    supabase.from("competitors").select("id", { count: "exact", head: true }).eq("project_id", projectId),
  ]);

  // Sites cited in answers that named the brand: the sources that actually bring it into answers.
  const promptIds = (prompts ?? []).map((p) => p.id as string);
  const checks = promptIds.length
    ? await selectInChunks<{ id: string }>(promptIds, (ids) => supabase.from("checks").select("id").in("prompt_id", ids).gte("run_at", since))
    : [];
  const namedIds = checks.length
    ? (await selectInChunks<{ check_id: string }>(checks.map((c) => c.id), (ids) => supabase.from("check_results").select("check_id").in("check_id", ids).eq("mentioned", true))).map((r) => r.check_id)
    : [];
  const sourceRows = namedIds.length
    ? await selectInChunks<{ domain: string | null }>(namedIds, (ids) => supabase.from("check_sources").select("domain").in("check_id", ids))
    : [];
  const byDomain = new Map<string, number>();
  for (const r of sourceRows) if (r.domain) byDomain.set(r.domain, (byDomain.get(r.domain) ?? 0) + 1);
  const mentionSources = [...byDomain.entries()].map(([domain, citations]) => ({ domain, citations })).sort((a, b) => b.citations - a.citations);

  const domains = collectDomains(project.domain, (aliases ?? []).map((a) => a.domain as string));
  const latest = latestByDomain((rows ?? []) as StoredCheck[], domains).filter((r) => domains.includes(r.domain))[0] ?? null;

  // Locked plans still get the real list: the view blurs the details and offers an upgrade.
  const strengths = buildStrengths({
    brandName: project.brand_name,
    metrics,
    ranking: ranking.rows,
    readiness: latest?.report ?? null,
    visibility: { current: comparison.current.visibility, previous: comparison.previous.visibility },
    mentionSources,
    setup: {
      hasDomain: Boolean(profile?.domain),
      hasCategory: Boolean(profile?.category),
      hasDescription: Boolean(profile?.description),
      aliases: ((profile?.brand_aliases as string[] | null) ?? []).length,
      prompts: promptIds.length,
      engines: engines ?? 0,
      competitors: competitors ?? 0,
    },
    windowDays: WINDOW_DAYS,
  });

  return (
    <AppShell
      workspace={org}
      workspaces={workspaces}
      activeBrandId={projectId}
      activeNav="strengths"
      breadcrumbs={[{ label: project.brand_name, href: `/orgs/${orgId}/projects/${projectId}` }, { label: "What you do better" }]}
      userEmail={user?.email ?? ""}
    >
      <StrengthsView
        orgId={orgId}
        projectId={projectId}
        brandName={project.brand_name}
        strengths={strengths}
        locked={!strengthsAllowed(org.plan)}
        answers={metrics.resultsTotal}
        windowDays={WINDOW_DAYS}
        hasReadiness={Boolean(latest && !latest.report.unreachable && !latest.report.blocked)}
      />
    </AppShell>
  );
}

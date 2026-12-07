import { AppShell } from "@/features/workspace/components/shell/app-shell";
import { ImprovementsView } from "@/features/dashboard/components/improvements-view";
import { getProjectContext } from "@/server/workspace/project-context";
import { buildImprovements } from "@/lib/improvements/catalog";
import { getRealOverviewMetrics } from "@/lib/metrics/real-metrics";
import { loadPromptEvidence } from "@/lib/metrics/prompt-evidence";
import { collectDomains, latestByDomain, type StoredCheck } from "@/server/readiness/project";

export const metadata = { title: "Improvements", robots: { index: false } };

export default async function ImprovementsPage(props: { params: Promise<{ orgId: string; projectId: string }> }) {
  const { orgId, projectId } = await props.params;
  const { supabase, user, org, project, workspaces } = await getProjectContext(orgId, projectId);

  const [metrics, { count: competitorCount }, { data: aliases }, { data: rows }] = await Promise.all([
    getRealOverviewMetrics(supabase, projectId, project.domain),
    supabase.from("competitors").select("id", { count: "exact", head: true }).eq("project_id", projectId),
    supabase.from("project_domain_aliases").select("domain").eq("project_id", projectId),
    supabase.from("readiness_checks").select("domain, score, grade, report, created_at").eq("project_id", projectId).order("created_at", { ascending: false }).limit(80),
  ]);

  const domains = collectDomains(project.domain, (aliases ?? []).map((a) => a.domain as string));
  const latest = latestByDomain((rows ?? []) as StoredCheck[], domains).filter((r) => domains.includes(r.domain))[0] ?? null;
  const evidence = await loadPromptEvidence(supabase, metrics);

  const items = buildImprovements({
    brandName: project.brand_name,
    domain: project.domain,
    metrics,
    competitorCount: competitorCount ?? 0,
    readiness: latest?.report ?? null,
    evidence,
  });

  return (
    <AppShell
      workspace={org}
      workspaces={workspaces}
      activeBrandId={projectId}
      activeNav="improvements"
      breadcrumbs={[{ label: project.brand_name, href: `/orgs/${orgId}/projects/${projectId}` }, { label: "Improvements" }]}
      userEmail={user?.email ?? ""}
    >
      <ImprovementsView
        orgId={orgId}
        projectId={projectId}
        brandName={project.brand_name}
        items={items}
        readinessScore={latest ? { score: latest.score, grade: latest.grade, at: latest.created_at } : null}
        hasChecks={metrics.checksTotal > 0}
      />
    </AppShell>
  );
}

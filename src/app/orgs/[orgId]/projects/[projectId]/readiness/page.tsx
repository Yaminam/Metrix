import { AppShell } from "@/components/app-shell";
import { ReadinessView } from "@/components/readiness/readiness-view";
import { getProjectContext } from "@/lib/project-context";
import { collectDomains, latestByDomain, scoreHistory, type StoredCheck } from "@/lib/readiness/project";

export const metadata = { title: "AI readiness", robots: { index: false } };

export default async function ReadinessPage(props: { params: Promise<{ orgId: string; projectId: string }> }) {
  const { orgId, projectId } = await props.params;
  const { supabase, user, org, project, workspaces } = await getProjectContext(orgId, projectId);

  const [{ data: aliases }, { data: rows }] = await Promise.all([
    supabase.from("project_domain_aliases").select("domain").eq("project_id", projectId),
    supabase
      .from("readiness_checks")
      .select("domain, score, grade, report, created_at")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false })
      .limit(80),
  ]);

  const domains = collectDomains(project.domain, (aliases ?? []).map((a) => a.domain as string));
  const stored = (rows ?? []) as StoredCheck[];
  const latest = latestByDomain(stored, domains).filter((r) => domains.includes(r.domain));
  const history = Object.fromEntries(domains.map((d) => [d, scoreHistory(stored, d)]));

  return (
    <AppShell
      workspace={org}
      workspaces={workspaces}
      activeBrandId={projectId}
      activeNav="readiness"
      breadcrumbs={[{ label: project.brand_name, href: `/orgs/${orgId}/projects/${projectId}` }, { label: "AI readiness" }]}
      userEmail={user?.email ?? ""}
    >
      <ReadinessView orgId={orgId} projectId={projectId} domains={domains} latest={latest} history={history} />
    </AppShell>
  );
}

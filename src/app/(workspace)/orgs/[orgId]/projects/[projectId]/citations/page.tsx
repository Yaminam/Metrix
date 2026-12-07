import { getProjectContext } from "@/server/workspace/project-context";
import { AppShell } from "@/features/workspace/components/shell/app-shell";
import { getCitationsPageMetrics } from "@/lib/metrics/real-metrics";
import { CitationsView } from "@/features/dashboard/components/citations-view";
import { hostOf } from "@/lib/host";

const WINDOW_OPTIONS = [7, 30, 90] as const;

export default async function CitationsPage(props: {
  params: Promise<{ orgId: string; projectId: string }>;
  searchParams: Promise<{ days?: string }>;
}) {
  const { orgId, projectId } = await props.params;
  const { days: daysParam } = await props.searchParams;
  const days = WINDOW_OPTIONS.find((d) => String(d) === daysParam) ?? 30;
  const { supabase, user, org, project, workspaces } = await getProjectContext(orgId, projectId);

  // The double-width window lets us back out the previous period's own-domain
  // share (wide minus current) for the delta chip.
  const [metrics, wide, { data: aliasRows }] = await Promise.all([
    getCitationsPageMetrics(supabase, projectId, project.domain, days),
    getCitationsPageMetrics(supabase, projectId, project.domain, days * 2),
    supabase.from("project_domain_aliases").select("domain").eq("project_id", projectId),
  ]);

  const ownDomains = Array.from(
    new Set([project.domain, ...(aliasRows ?? []).map((a) => a.domain)].map(hostOf).filter((d): d is string => Boolean(d))),
  );
  const own = new Set(ownDomains);
  const totals = (rows: { domain: string; citations: number }[]) => ({
    all: rows.reduce((s, r) => s + r.citations, 0),
    own: rows.filter((r) => own.has(hostOf(r.domain) ?? "")).reduce((s, r) => s + r.citations, 0),
  });
  const current = totals(metrics.leaderboard);
  const widened = totals(wide.leaderboard);
  const previousAll = widened.all - current.all;
  const previousOwnPct = previousAll > 0 ? ((widened.own - current.own) / previousAll) * 100 : null;
  const ownDomainDelta =
    metrics.ownDomainPct !== null && previousOwnPct !== null ? Math.round((metrics.ownDomainPct - previousOwnPct) * 10) / 10 : null;

  return (
    <AppShell
      workspace={org}
      workspaces={workspaces}
      activeBrandId={projectId}
      activeNav="citations"
      breadcrumbs={[
        { label: project.brand_name, href: `/orgs/${orgId}/projects/${projectId}` },
        { label: "Citations" },
      ]}
      userEmail={user?.email ?? ""}
    >
      <CitationsView
        orgId={orgId}
        projectId={projectId}
        brandName={project.brand_name}
        domain={project.domain}
        ownDomains={ownDomains}
        days={days}
        windowOptions={[...WINDOW_OPTIONS]}
        ownDomainDelta={ownDomainDelta}
        metrics={metrics}
      />
    </AppShell>
  );
}

import { getProjectContext } from "@/server/workspace/project-context";
import { AppShell } from "@/features/workspace/components/shell/app-shell";
import { SourcesView, type SourcesTab } from "@/features/dashboard/components/sources-view";
import { parseDays, parseEngine } from "@/lib/metrics/insight-filters";
import { getSources } from "@/lib/metrics/sources";

const TABS: SourcesTab[] = ["domains", "urls", "gap"];

export default async function SourcesPage(props: {
  params: Promise<{ orgId: string; projectId: string }>;
  searchParams: Promise<{ days?: string; engine?: string; tab?: string }>;
}) {
  const { orgId, projectId } = await props.params;
  const sp = await props.searchParams;
  const days = parseDays(sp.days);
  const engine = parseEngine(sp.engine);
  const tab = TABS.find((t) => t === sp.tab) ?? "domains";
  const { supabase, user, org, project, workspaces } = await getProjectContext(orgId, projectId);
  const data = await getSources(supabase, projectId, days, engine);

  return (
    <AppShell
      workspace={org}
      workspaces={workspaces}
      activeBrandId={projectId}
      activeNav="sources"
      breadcrumbs={[{ label: project.brand_name, href: `/orgs/${orgId}/projects/${projectId}` }, { label: "Sources" }]}
      userEmail={user?.email ?? ""}
    >
      <SourcesView
        orgId={orgId}
        projectId={projectId}
        days={days}
        engine={engine}
        tab={tab}
        params={{ days: sp.days, engine: sp.engine, tab: sp.tab }}
        data={data}
      />
    </AppShell>
  );
}

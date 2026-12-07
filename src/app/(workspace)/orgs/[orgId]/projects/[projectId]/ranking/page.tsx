import { getProjectContext } from "@/server/workspace/project-context";
import { AppShell } from "@/features/workspace/components/shell/app-shell";
import { RankingView } from "@/features/dashboard/components/ranking-view";
import { parseDays, parseEngine } from "@/lib/metrics/insight-filters";
import { getRanking } from "@/lib/metrics/ranking";
import { getTopicMatrix, parseMatrixMode } from "@/lib/metrics/topic-matrix";
import { TopicMatrixView } from "@/features/dashboard/components/topic-matrix-view";

export default async function RankingPage(props: {
  params: Promise<{ orgId: string; projectId: string }>;
  searchParams: Promise<{ days?: string; engine?: string; matrix?: string }>;
}) {
  const { orgId, projectId } = await props.params;
  const sp = await props.searchParams;
  const days = parseDays(sp.days);
  const engine = parseEngine(sp.engine);
  const { supabase, user, org, project, workspaces } = await getProjectContext(orgId, projectId);
  const mode = parseMatrixMode(sp.matrix);
  const [{ rows, totalAnswers }, matrix] = await Promise.all([
    getRanking(supabase, projectId, days, engine),
    getTopicMatrix(supabase, projectId, days, engine, mode),
  ]);

  return (
    <AppShell
      workspace={org}
      workspaces={workspaces}
      activeBrandId={projectId}
      activeNav="ranking"
      breadcrumbs={[{ label: project.brand_name, href: `/orgs/${orgId}/projects/${projectId}` }, { label: "Ranking" }]}
      userEmail={user?.email ?? ""}
    >
      <RankingView
        orgId={orgId}
        projectId={projectId}
        brandName={project.brand_name}
        days={days}
        engine={engine}
        params={{ days: sp.days, engine: sp.engine }}
        rows={rows}
        totalAnswers={totalAnswers}
      />
      {rows.length > 0 && (
        <div className="mt-5">
          <TopicMatrixView matrix={matrix} mode={mode} days={days} params={{ days: sp.days, engine: sp.engine, matrix: sp.matrix }} />
        </div>
      )}
    </AppShell>
  );
}

import { notFound } from "next/navigation";
import { getProjectContext } from "@/server/workspace/project-context";
import { getPromptDetailMetrics } from "@/lib/metrics/prompt-detail";
import { ReportShell } from "@/features/reports/components/report-shell";
import { loadBranding } from "@/lib/reports/branding";
import { PromptReportView } from "@/features/reports/components/prompt-report-view";
import { ReportsUpgrade } from "@/features/reports/components/reports-upgrade";
import { reportsAllowed } from "@/lib/reports/plan-gate";

function nowIso() {
  return new Date().toISOString();
}

export default async function PromptReportPage(props: {
  params: Promise<{ orgId: string; projectId: string; promptId: string }>;
  searchParams: Promise<{ window?: string }>;
}) {
  const { orgId, projectId, promptId } = await props.params;
  const { window: windowParam } = await props.searchParams;
  const { supabase, project, org } = await getProjectContext(orgId, projectId);
  if (!reportsAllowed(org?.plan)) return <ReportsUpgrade orgId={orgId} />;

  const windowDays = [7, 30, 90].includes(Number(windowParam)) ? Number(windowParam) : 30;

  const [{ data: prompt }, { data: brandRow }, { data: competitorRows }, metrics] = await Promise.all([
    supabase.from("prompts").select("id, text").eq("id", promptId).eq("project_id", projectId).single(),
    supabase.from("projects").select("brand_aliases").eq("id", projectId).single(),
    supabase.from("competitors").select("name").eq("project_id", projectId),
    getPromptDetailMetrics(supabase, promptId, windowDays),
  ]);

  if (!prompt) notFound();

  const brandNames = [project.brand_name, ...((brandRow?.brand_aliases as string[] | null) ?? [])].filter(
    (n): n is string => Boolean(n && n.trim()),
  );
  const competitorNames = (competitorRows ?? []).map((c) => c.name);

  return (
    <ReportShell
      branding={await loadBranding(supabase, orgId)}
      orgId={orgId}
      projectId={projectId}
      brandName={project.brand_name}
      domain={project.domain}
      reportSubtitle="Prompt report"
      reportTitle={`"${prompt.text}"`}
      windowDays={windowDays}
      generatedAt={nowIso()}
    >
      <PromptReportView metrics={metrics} brandNames={brandNames} competitorNames={competitorNames} />
    </ReportShell>
  );
}

import { getProjectContext } from "@/server/workspace/project-context";
import { AppShell } from "@/features/workspace/components/shell/app-shell";
import { getShareOfVoicePageMetrics } from "@/lib/metrics/real-metrics";
import { ShareOfVoiceView } from "@/features/dashboard/components/share-of-voice-view";
import { hostOf } from "@/lib/host";

const WINDOW_OPTIONS = [7, 30, 90] as const;

export default async function ShareOfVoicePage(props: {
  params: Promise<{ orgId: string; projectId: string }>;
  searchParams: Promise<{ days?: string }>;
}) {
  const { orgId, projectId } = await props.params;
  const { days: daysParam } = await props.searchParams;
  const days = WINDOW_OPTIONS.find((d) => String(d) === daysParam) ?? 30;
  const { supabase, user, org, project, workspaces } = await getProjectContext(orgId, projectId);

  // The double-width window lets us back out the previous period's numbers
  // (wide minus current) without another RPC.
  const [{ data: competitors }, metrics, wide] = await Promise.all([
    supabase.from("competitors").select("name, website").eq("project_id", projectId).order("created_at", { ascending: true }),
    getShareOfVoicePageMetrics(supabase, projectId, days),
    getShareOfVoicePageMetrics(supabase, projectId, days * 2),
  ]);

  const previousRates = new Map<string, number>();
  for (const cur of metrics.shareOfVoice) {
    const w = wide.shareOfVoice.find((r) => r.name === cur.name);
    const sample = w ? w.sampleSize - cur.sampleSize : 0;
    if (!w || sample <= 0) continue;
    const mentions = (w.rawRate * w.sampleSize - cur.rawRate * cur.sampleSize) / 100;
    previousRates.set(cur.name, Math.max(0, (mentions / sample) * 100));
  }
  const previousTotal = Array.from(previousRates.values()).reduce((a, b) => a + b, 0);
  const previous: Record<string, { rate: number; share: number | null }> = {};
  for (const [name, rate] of previousRates) {
    previous[name] = { rate: Math.round(rate * 10) / 10, share: previousTotal ? Math.round((rate / previousTotal) * 100) : null };
  }

  const domains: Record<string, string | null> = { [project.brand_name]: hostOf(project.domain) };
  for (const c of competitors ?? []) domains[c.name] = hostOf(c.website);

  return (
    <AppShell
      workspace={org}
      workspaces={workspaces}
      activeBrandId={projectId}
      activeNav="share-of-voice"
      breadcrumbs={[
        { label: project.brand_name, href: `/orgs/${orgId}/projects/${projectId}` },
        { label: "Share of Voice" },
      ]}
      userEmail={user?.email ?? ""}
    >
      <ShareOfVoiceView
        orgId={orgId}
        projectId={projectId}
        brandName={project.brand_name}
        competitorCount={(competitors ?? []).length}
        domains={domains}
        days={days}
        windowOptions={[...WINDOW_OPTIONS]}
        previous={previous}
        metrics={metrics}
      />
    </AppShell>
  );
}

import Link from "next/link";
import { AppShell } from "@/features/workspace/components/shell/app-shell";
import { CrawlersView, type UploadRow } from "@/features/ai-crawlers/components/crawlers-view";
import { crawlVsCite } from "@/lib/botlogs/crawl-vs-cite";
import { parseBotSummary } from "@/lib/botlogs/summary";
import { getProjectContext } from "@/server/workspace/project-context";
import { CRAWLER_UPGRADE_MESSAGE, crawlerAnalyticsAllowed } from "@/lib/reports/plan-gate";

export const metadata = { title: "AI crawlers", robots: { index: false } };

const DAYS = [7, 30, 90];

export default async function AiCrawlersPage(props: {
  params: Promise<{ orgId: string; projectId: string }>;
  searchParams: Promise<{ days?: string }>;
}) {
  const { orgId, projectId } = await props.params;
  const { days: daysParam } = await props.searchParams;
  const { supabase, user, org, project, workspaces } = await getProjectContext(orgId, projectId);
  const days = DAYS.includes(Number(daysParam)) ? Number(daysParam) : 30;

  const shell = (children: React.ReactNode) => (
    <AppShell
      workspace={org}
      workspaces={workspaces}
      activeBrandId={projectId}
      activeNav="ai-crawlers"
      breadcrumbs={[{ label: project.brand_name, href: `/orgs/${orgId}/projects/${projectId}` }, { label: "AI crawlers" }]}
      userEmail={user?.email ?? ""}
    >
      {children}
    </AppShell>
  );

  if (!crawlerAnalyticsAllowed(org.plan)) {
    return shell(
      <div className="mx-auto max-w-lg px-6 py-20 text-center">
        <h1 className="font-display text-2xl font-semibold text-text">AI crawler analytics is on paid plans</h1>
        <p className="mt-3 text-[15px] text-text-muted">{CRAWLER_UPGRADE_MESSAGE}</p>
        <Link href={`/orgs/${orgId}/billing`} className="mt-6 inline-flex h-11 items-center rounded-xl bg-text px-5 text-[14px] font-medium text-paper">
          See plans
        </Link>
      </div>,
    );
  }

  const [{ data: raw }, { data: uploadRows }, { data: aliases }, { data: cited }] = await Promise.all([
    supabase.rpc("metrics_bot_summary", { p_project: projectId, p_days: days }),
    supabase
      .from("bot_log_uploads")
      .select("id, filename, format, lines_total, lines_matched, period_from, period_to, created_at")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase.from("project_domain_aliases").select("domain").eq("project_id", projectId),
    supabase.rpc("metrics_sources_urls", { p_project: projectId, p_days: 90, p_engine: null, p_limit: 500 }),
  ]);

  const summary = parseBotSummary(raw);
  const ownDomains = [project.domain as string | null, ...(aliases ?? []).map((a) => a.domain as string)]
    .filter((d): d is string => Boolean(d))
    .map((d) => d.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/[/?#].*$/, ""));
  const crossCheck = summary
    ? crawlVsCite(
        summary.crawledPaths, // all 500 crawled pages, not just the 50 shown in the table
        ((cited ?? []) as { url: string; domain: string | null }[]).map((c) => ({ url: c.url, domain: c.domain })),
        ownDomains,
      )
    : null;

  return shell(<CrawlersView orgId={orgId} projectId={projectId} summary={summary} uploads={(uploadRows ?? []) as UploadRow[]} crossCheck={crossCheck} days={days} />);
}

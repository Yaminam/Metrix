import { getProjectContext } from "@/server/workspace/project-context";
import { AppShell } from "@/features/workspace/components/shell/app-shell";
import { ChatsView } from "@/features/dashboard/components/chats-view";
import { parseDays, parseEngine } from "@/lib/metrics/insight-filters";
import { getChatDetail, getChatList, getChatStats, isUuid, parseMentioned, parsePage, totalPages, CHATS_PAGE_SIZE } from "@/lib/metrics/chats";

export default async function ChatsPage(props: {
  params: Promise<{ orgId: string; projectId: string }>;
  searchParams: Promise<{ days?: string; engine?: string; prompt?: string; mentioned?: string; page?: string; chat?: string }>;
}) {
  const { orgId, projectId } = await props.params;
  const sp = await props.searchParams;
  const days = parseDays(sp.days);
  const engine = parseEngine(sp.engine);
  const mentioned = parseMentioned(sp.mentioned);
  const promptId = isUuid(sp.prompt) ? sp.prompt : null;
  const { supabase, user, org, project, workspaces } = await getProjectContext(orgId, projectId);

  const filters = { days, engine, promptId, mentioned };
  const requestedPage = parsePage(sp.page, Number.MAX_SAFE_INTEGER);
  const [stats, first, { data: promptRows }, { data: aliasRow }, { data: competitorRows }, detail] = await Promise.all([
    getChatStats(supabase, projectId, days, engine),
    getChatList(supabase, projectId, { ...filters, page: requestedPage }),
    supabase.from("prompts").select("id, text").eq("project_id", projectId).order("created_at", { ascending: true }),
    supabase.from("projects").select("brand_aliases").eq("id", projectId).single(),
    supabase.from("competitors").select("name").eq("project_id", projectId),
    isUuid(sp.chat) ? getChatDetail(supabase, sp.chat) : Promise.resolve(null),
  ]);

  // A stale page number past the end falls back to the last page.
  const pages = totalPages(first.totalCount, CHATS_PAGE_SIZE);
  const page = Math.min(requestedPage, pages);
  const list = page === requestedPage ? first : await getChatList(supabase, projectId, { ...filters, page });

  const brandNames = [project.brand_name, ...((aliasRow?.brand_aliases as string[] | null) ?? [])].filter((n): n is string => Boolean(n && n.trim()));

  return (
    <AppShell
      workspace={org}
      workspaces={workspaces}
      activeBrandId={projectId}
      activeNav="chats"
      breadcrumbs={[{ label: project.brand_name, href: `/orgs/${orgId}/projects/${projectId}` }, { label: "Chats" }]}
      userEmail={user?.email ?? ""}
    >
      <ChatsView
        orgId={orgId}
        projectId={projectId}
        days={days}
        engine={engine}
        params={{ days: sp.days, engine: sp.engine, prompt: sp.prompt, mentioned: sp.mentioned, page: sp.page, chat: sp.chat }}
        prompts={(promptRows ?? []).map((p) => ({ id: p.id, text: p.text }))}
        promptId={promptId}
        mentioned={mentioned}
        stats={stats}
        rows={list.rows}
        totalCount={list.totalCount}
        page={page}
        totalPages={pages}
        detail={detail}
        brandNames={brandNames}
        competitorNames={(competitorRows ?? []).map((c) => c.name)}
      />
    </AppShell>
  );
}

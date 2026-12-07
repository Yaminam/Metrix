import { getProjectContext } from "@/server/workspace/project-context";
import { selectInChunks } from "@/lib/supabase/in-chunks";
import { AppShell } from "@/features/workspace/components/shell/app-shell";
import { RunHistoryList, type RunGroup, type RunItem } from "@/features/runs/components/run-history-list";

export default async function RunsPage(props: {
  params: Promise<{ orgId: string; projectId: string }>;
}) {
  const { orgId, projectId } = await props.params;
  const { supabase, user, org, project, workspaces } = await getProjectContext(orgId, projectId);

  const [{ data: prompts }, { data: brandRow }, { data: competitorRows }] = await Promise.all([
    supabase.from("prompts").select("id, text").eq("project_id", projectId),
    supabase.from("projects").select("brand_aliases").eq("id", projectId).single(),
    supabase.from("competitors").select("name").eq("project_id", projectId),
  ]);
  const promptIds = (prompts ?? []).map((p) => p.id);
  const promptTextById = new Map((prompts ?? []).map((p) => [p.id, p.text]));

  // Every name the brand is known by, plus every tracked competitor - used
  // to highlight literal mentions in the raw response text below.
  const brandNames = [project.brand_name, ...((brandRow?.brand_aliases as string[] | null) ?? [])].filter(
    (n): n is string => Boolean(n && n.trim()),
  );
  const competitorNames = (competitorRows ?? []).map((c) => c.name);

  const { data: checks } = promptIds.length
    ? await supabase
        .from("checks")
        .select("id, prompt_id, engine_id, status, run_at, run_batch_id, cost_usd, raw_response, error_message")
        .in("prompt_id", promptIds)
        .order("run_at", { ascending: false })
        .limit(500)
    : { data: [] as never[] };

  const checkIds = (checks ?? []).map((c) => c.id);
  // Chunked: a single .in() with hundreds of ids exceeds the URL limit.
  const results = await selectInChunks<{
    check_id: string;
    mentioned: boolean | null;
    position: number | null;
    sentiment: "positive" | "neutral" | "negative" | null;
    citations: { url: string; title?: string }[];
    competitor_mentions: Record<string, boolean | { mentioned: boolean; sentiment: string | null }> | null;
  }>(checkIds, (ids) =>
    supabase
      .from("check_results")
      .select("check_id, mentioned, position, sentiment, citations, competitor_mentions")
      .in("check_id", ids),
  );

  const resultByCheckId = new Map(results.map((r) => [r.check_id, r]));

  const groups = new Map<string, RunGroup>();
  for (const c of checks ?? []) {
    const key = c.run_batch_id ?? c.id;
    const r = resultByCheckId.get(c.id);
    const item: RunItem = {
      checkId: c.id,
      promptId: c.prompt_id,
      promptText: promptTextById.get(c.prompt_id) ?? "(deleted prompt)",
      engineId: c.engine_id,
      status: c.status,
      errorMessage: c.error_message,
      rawText: c.raw_response?.text ?? null,
      citations: c.raw_response?.citations ?? [],
      costUsd: c.cost_usd !== null ? Number(c.cost_usd) : null,
      mentioned: r?.mentioned ?? null,
      position: r?.position ?? null,
      sentiment: r?.sentiment ?? null,
      competitorMentions: r?.competitor_mentions ?? {},
    };

    const existing = groups.get(key);
    if (existing) {
      existing.items.push(item);
    } else {
      groups.set(key, { key, runAt: c.run_at, items: [item] });
    }
  }

  const runGroups = Array.from(groups.values()).sort(
    (a, b) => new Date(b.runAt).getTime() - new Date(a.runAt).getTime(),
  );

  return (
    <AppShell
      workspace={org}
      workspaces={workspaces}
      activeBrandId={projectId}
      activeNav="runs"
      breadcrumbs={[
        { label: project.brand_name, href: `/orgs/${orgId}/projects/${projectId}` },
        { label: "Run History" },
      ]}
      userEmail={user?.email ?? ""}
    >
      <RunHistoryList
        runGroups={runGroups}
        brandName={project.brand_name}
        brandNames={brandNames}
        competitorNames={competitorNames}
        orgId={orgId}
        projectId={projectId}
      />
    </AppShell>
  );
}

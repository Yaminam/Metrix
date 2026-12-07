import { getProjectContext } from "@/server/workspace/project-context";
import { AppShell } from "@/features/workspace/components/shell/app-shell";
import { ActionsView, type ActionView } from "@/features/dashboard/components/actions-view";
import { loadTeam } from "@/server/team/load";
import { BASE_ENGINES } from "@/lib/runs/plan";
import { ENGINE_CREDITS_PER_ANSWER } from "@/lib/billing/credits";
import { isActionStatus, isFixType } from "@/lib/action-items/rules";
import type { EngineId } from "@/config/engines";

export default async function ActionsPage(props: { params: Promise<{ orgId: string; projectId: string }> }) {
  const { orgId, projectId } = await props.params;
  // Verifies the viewer belongs to the workspace, so loadTeam below may read member emails.
  const { supabase, user, org, project, workspaces } = await getProjectContext(orgId, projectId);

  const [{ data: actionRows }, { data: prompts }, { data: competitors }, { data: engines }, team] = await Promise.all([
    supabase
      .from("actions")
      .select("id, title, fix_type, status, owner_id, due_date, prompt_ids, competitor, evidence, brief, notes, created_at, shipped_at")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.from("prompts").select("id, text, is_active").eq("project_id", projectId).order("created_at", { ascending: true }),
    supabase.from("competitors").select("name").eq("project_id", projectId).order("name"),
    supabase.from("project_engines").select("engine_id").eq("project_id", projectId),
    loadTeam(orgId, false),
  ]);

  const ids = (actionRows ?? []).map((a) => a.id as string);
  const { data: measurementRows } = ids.length
    ? await supabase
        .from("action_measurements")
        .select("action_id, kind, offset_days, status, result, due_at, note")
        .in("action_id", ids)
    : { data: [] };

  const byAction = new Map<string, ActionView["measurements"]>();
  for (const m of measurementRows ?? []) {
    const list = byAction.get(m.action_id as string) ?? [];
    list.push({ kind: m.kind as "baseline" | "remeasure", offset_days: m.offset_days as number, status: m.status as string, result: m.result as never, due_at: m.due_at as string, note: m.note as string | null });
    byAction.set(m.action_id as string, list);
  }

  const actions: ActionView[] = (actionRows ?? []).map((a) => ({
    id: a.id as string,
    title: a.title as string,
    fixType: isFixType(a.fix_type) ? a.fix_type : "other",
    status: isActionStatus(a.status) ? a.status : "todo",
    ownerId: (a.owner_id as string | null) ?? null,
    dueDate: (a.due_date as string | null) ?? null,
    promptIds: (a.prompt_ids as string[]) ?? [],
    competitor: (a.competitor as string | null) ?? null,
    evidence: (a.evidence as ActionView["evidence"]) ?? {},
    brief: Array.isArray(a.brief) ? (a.brief as ActionView["brief"]) : [],
    notes: (a.notes as string | null) ?? null,
    createdAt: a.created_at as string,
    shippedAt: (a.shipped_at as string | null) ?? null,
    measurements: byAction.get(a.id as string) ?? [],
  }));

  const enabled = new Set((engines ?? []).map((e) => e.engine_id as EngineId));
  const creditsPerPrompt = BASE_ENGINES.filter((e) => enabled.has(e)).reduce((sum, e) => sum + ENGINE_CREDITS_PER_ANSWER[e], 0);

  return (
    <AppShell
      workspace={org}
      workspaces={workspaces}
      activeBrandId={projectId}
      activeNav="actions"
      breadcrumbs={[{ label: project.brand_name, href: `/orgs/${orgId}/projects/${projectId}` }, { label: "Actions" }]}
      userEmail={user?.email ?? ""}
    >
      <div className="space-y-5">
        <div>
          <h1 className="font-display text-2xl leading-tight font-bold tracking-tight text-text sm:text-3xl">Actions</h1>
          <p className="mt-1 text-sm text-text-muted">
            The work that should move {project.brand_name}&apos;s AI visibility. Mark an action shipped and its prompts are checked again after 7, 14
            and 28 days, so you can see whether it worked.
          </p>
        </div>
        <ActionsView
          orgId={orgId}
          projectId={projectId}
          actions={actions}
          prompts={(prompts ?? []).map((p) => ({ id: p.id as string, text: p.text as string, active: Boolean(p.is_active) }))}
          competitors={(competitors ?? []).map((c) => c.name as string)}
          members={team.members.map((m) => ({ userId: m.userId, email: m.email }))}
          creditsPerPrompt={creditsPerPrompt}
        />
      </div>
    </AppShell>
  );
}

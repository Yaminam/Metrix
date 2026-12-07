import { getProjectContext } from "@/server/workspace/project-context";
import { AppShell } from "@/features/workspace/components/shell/app-shell";
import { loadTemplates } from "@/server/prompts/templates-db";
import { AddPromptView } from "@/features/dashboard/components/add-prompt-view";
import { TRIAL_TEMPLATE_LIMIT } from "@/lib/prompts/templates";
import { countryLabel } from "@/config/countries";
import { gscConfigured } from "@/server/gsc/oauth";

export default async function AddPromptPage(props: {
  params: Promise<{ orgId: string; projectId: string }>;
  searchParams: Promise<{ tab?: string; gsc?: string }>;
}) {
  const { orgId, projectId } = await props.params;
  const { tab, gsc: gscStatus } = await props.searchParams;
  const { supabase, user, org, project, workspaces } = await getProjectContext(orgId, projectId);

  const isTrial = org.plan === "trial";

  const [{ data: limits }, { data: orgProjects }, { data: topicRows }, { count: gscQueryCount }, { data: gscConn }, { data: membership }] = await Promise.all([
    supabase.from("plan_limits").select("max_prompts").eq("plan", org.plan).single(),
    supabase.from("projects").select("id").eq("org_id", orgId),
    supabase.from("topics").select("name").eq("project_id", projectId).order("created_at", { ascending: true }).limit(30),
    supabase.from("gsc_queries").select("query", { count: "exact", head: true }).eq("project_id", projectId),
    // Explicit columns: the encrypted token column is not readable by signed-in users (0071).
    supabase.from("gsc_connections").select("google_email, site_url, available_sites, last_synced_at, last_error").eq("project_id", projectId).maybeSingle(),
    user ? supabase.from("org_members").select("role").eq("org_id", orgId).eq("user_id", user.id).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  const projectIds = (orgProjects ?? []).map((p) => p.id);
  const { count: orgPromptCount } = await supabase
    .from("prompts")
    .select("id", { count: "exact", head: true })
    .in("project_id", projectIds);

  const effectiveLimit = isTrial
    ? Math.min(limits?.max_prompts ?? TRIAL_TEMPLATE_LIMIT, TRIAL_TEMPLATE_LIMIT)
    : limits?.max_prompts;
  const atLimit = effectiveLimit !== undefined && (orgPromptCount ?? 0) >= effectiveLimit;
  const remaining = effectiveLimit !== undefined ? Math.max(0, effectiveLimit - (orgPromptCount ?? 0)) : Infinity;

  return (
    <AppShell
      workspace={org}
      workspaces={workspaces}
      activeBrandId={projectId}
      activeNav="prompts"
      breadcrumbs={[
        { label: project.brand_name, href: `/orgs/${orgId}/projects/${projectId}` },
        { label: "Prompts", href: `/orgs/${orgId}/projects/${projectId}/prompts` },
        { label: "Add" },
      ]}
      userEmail={user?.email ?? ""}
    >
      <AddPromptView
        orgId={orgId}
        projectId={projectId}
        brandName={project.brand_name}
        isTrial={isTrial}
        atLimit={atLimit}
        remaining={remaining}
        templates={await loadTemplates()}
        topicOptions={(topicRows ?? []).map((t) => t.name as string)}
        marketName={countryLabel((project as { country?: string | null }).country || "IN")}
        initialTab={tab === "gsc" ? "gsc" : undefined}
        gsc={{
          queryCount: gscQueryCount ?? 0,
          configured: gscConfigured(),
          canManage: membership?.role === "owner" || membership?.role === "admin",
          status: gscStatus ?? null,
          connection: gscConn
            ? {
                email: (gscConn.google_email as string | null) ?? null,
                siteUrl: (gscConn.site_url as string | null) ?? null,
                availableSites: (gscConn.available_sites as string[] | null) ?? [],
                lastSyncedAt: (gscConn.last_synced_at as string | null) ?? null,
                lastError: (gscConn.last_error as string | null) ?? null,
              }
            : null,
        }}
      />
    </AppShell>
  );
}

import { notFound } from "next/navigation";
import { createClient } from "@/server/supabase/server";
import { BrandPicker } from "@/features/workspace/components/brand-picker";
import { visibleEngineLimit } from "@/config/engines";

export default async function OrgPage(props: {
  params: Promise<{ orgId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { orgId } = await props.params;
  const { error } = await props.searchParams;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: org } = await supabase
    .from("orgs")
    .select("id, name, plan")
    .eq("id", orgId)
    .single();

  if (!org) {
    notFound();
  }

  const [{ data: projects }, { data: limits }, { data: membership }] = await Promise.all([
    supabase
      .from("projects")
      .select("id, brand_name, country, domain, created_at")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false }),
    supabase
      .from("plan_limits")
      .select("max_projects, max_prompts, max_engines_per_project")
      .eq("plan", org.plan)
      .single(),
    supabase
      .from("org_members")
      .select("role")
      .eq("org_id", orgId)
      .eq("user_id", user?.id ?? "")
      .maybeSingle(),
  ]);

  const projectIds = (projects ?? []).map((p) => p.id);

  const [{ data: projectEngines }, { data: prompts }] = await Promise.all([
    projectIds.length
      ? supabase.from("project_engines").select("project_id, engine_id").in("project_id", projectIds)
      : Promise.resolve({ data: [] as { project_id: string; engine_id: string }[] }),
    projectIds.length
      ? supabase.from("prompts").select("id, project_id").in("project_id", projectIds)
      : Promise.resolve({ data: [] as { id: string; project_id: string }[] }),
  ]);

  const enginesByProject = new Map<string, Set<string>>();
  for (const pe of projectEngines ?? []) {
    if (!enginesByProject.has(pe.project_id)) {
      enginesByProject.set(pe.project_id, new Set());
    }
    enginesByProject.get(pe.project_id)!.add(pe.engine_id);
  }

  const promptCountByProject = new Map<string, number>();
  for (const p of prompts ?? []) {
    promptCountByProject.set(p.project_id, (promptCountByProject.get(p.project_id) ?? 0) + 1);
  }

  const brands = (projects ?? []).map((p) => {
    const enabledEngineIds = enginesByProject.get(p.id) ?? new Set<string>();
    return {
      id: p.id,
      brand_name: p.brand_name,
      domain: p.domain,
      country: p.country,
      promptCount: promptCountByProject.get(p.id) ?? 0,
      enabledEngineIds,
      // The onboarding wizard always ends by saving engines, so a brand with
      // none never finished setup and can be resumed.
      setupIncomplete: enabledEngineIds.size === 0,
    };
  });

  return (
    <BrandPicker
      orgId={orgId}
      orgName={org.name}
      plan={org.plan}
      brands={brands}
      canManage={membership?.role === "owner" || membership?.role === "admin"}
      usage={{
        brandsUsed: brands.length,
        brandsMax: limits?.max_projects ?? 1,
        promptsUsed: prompts?.length ?? 0,
        promptsMax: limits?.max_prompts ?? 10,
        engineLimit: visibleEngineLimit(limits?.max_engines_per_project ?? 3),
      }}
      userEmail={user?.email ?? ""}
      error={error}
    />
  );
}

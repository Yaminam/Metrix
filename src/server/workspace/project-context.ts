import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { createClient } from "@/server/supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";

// Org-level pages (Billing, workspace Settings) have no brand of their own -
// without this, their sidebar loses the whole "Dashboard" nav group and
// Competitors/Prompts/LLMs, which reads as the sidebar changing shape when
// you navigate there. The proxy remembers the last brand visited under each
// org (see src/server/supabase/proxy.ts); this resolves that back to a real
// project so those pages can keep the full sidebar, scoped to that brand.
export async function getLastViewedProject(supabase: SupabaseClient, orgId: string) {
  const cookieStore = await cookies();
  const projectId = cookieStore.get(`last_project_${orgId}`)?.value;
  if (!projectId) return null;

  const { data: project } = await supabase
    .from("projects")
    .select("id, brand_name")
    .eq("id", projectId)
    .eq("org_id", orgId)
    .maybeSingle();

  return project ?? null;
}

export async function getOrgProjects(supabase: SupabaseClient, orgId: string) {
  const { data: projects } = await supabase
    .from("projects")
    .select("id, brand_name")
    .eq("org_id", orgId)
    .order("brand_name", { ascending: true });

  return projects ?? [];
}

export async function getUserWorkspaces(supabase: SupabaseClient, userId: string | undefined) {
  if (!userId) return [];

  const { data: memberships } = await supabase.from("org_members").select("org_id").eq("user_id", userId);
  const orgIds = (memberships ?? []).map((m) => m.org_id);
  if (!orgIds.length) return [];

  const { data: orgs } = await supabase.from("orgs").select("id, name, plan").in("id", orgIds);
  return orgs ?? [];
}

export async function getProjectContext(orgId: string, projectId: string) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [{ data: org }, { data: project }, workspaces] = await Promise.all([
    supabase.from("orgs").select("id, name, plan").eq("id", orgId).single(),
    supabase
      .from("projects")
      .select("id, brand_name, country, language, timezone, domain, brand_paths, created_at, check_frequency_hours")
      .eq("id", projectId)
      .single(),
    getUserWorkspaces(supabase, user?.id),
  ]);

  if (!org || !project) {
    notFound();
  }

  return { supabase, user, org, project, workspaces };
}

import { createClient } from "@/server/supabase/server";

// Org-membership check shared by the report actions. Lives outside a "use server"
// file so it is a helper, not a callable endpoint.
export async function authorizeProject(orgId: string, projectId: string) {
  const supabase = await createClient();
  const { data: project } = await supabase
    .from("projects")
    .select("brand_name, domain, org_id")
    .eq("id", projectId)
    .eq("org_id", orgId)
    .single();
  if (!project) return { ok: false as const, error: "You don't have access to this brand." };

  const { data: org } = await supabase.from("orgs").select("plan").eq("id", orgId).maybeSingle();
  return { ok: true as const, supabase, brandName: project.brand_name as string, domain: project.domain as string | null, plan: (org?.plan ?? null) as string | null };
}

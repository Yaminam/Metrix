"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/server/supabase/server";
import { requireProjectAccess } from "@/server/auth/action-guards";
import { withinRateLimit } from "@/server/security/rate-limit";
import { refreshEntityFacts } from "@/server/entity/facts";

const REFRESHES_PER_HOUR = 10;

/** Looks the brand up on Wikipedia and Wikidata (free public APIs) and caches the result. */
export async function refreshEntityFactsAction(orgId: string, projectId: string) {
  const path = `/orgs/${orgId}/projects/${projectId}/entity-clarity`;
  const supabase = await createClient();
  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) redirect(`${path}?error=${encodeURIComponent(access.error)}`);

  if (!(await withinRateLimit(`entity-facts:${access.userId}`, REFRESHES_PER_HOUR, 3600))) {
    redirect(`${path}?error=${encodeURIComponent("Too many lookups. Please try again in a while.")}`);
  }

  const { data: project } = await supabase.from("projects").select("brand_name").eq("id", projectId).single();
  if (project?.brand_name) await refreshEntityFacts(projectId, project.brand_name, { force: true });
  revalidatePath(path);
  redirect(path);
}

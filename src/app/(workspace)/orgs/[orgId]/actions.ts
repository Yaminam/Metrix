"use server";

import { userError } from "@/lib/user-error";
import { redirect } from "next/navigation";
import { createClient } from "@/server/supabase/server";

export async function deleteProject(orgId: string, projectId: string) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("projects")
    .delete()
    .eq("id", projectId)
    .eq("org_id", orgId)
    .select("id");

  if (error) {
    redirect(`/orgs/${orgId}?error=${encodeURIComponent(userError(error.message))}`);
  }

  if (!data || data.length === 0) {
    redirect(
      `/orgs/${orgId}?error=${encodeURIComponent("Only a workspace owner or admin can delete a brand.")}`,
    );
  }

  redirect(`/orgs/${orgId}`);
}

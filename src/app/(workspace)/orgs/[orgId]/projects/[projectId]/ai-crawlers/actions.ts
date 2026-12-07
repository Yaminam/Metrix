"use server";

import { revalidatePath } from "next/cache";
import { requireProjectAccess } from "@/server/auth/action-guards";
import { createClient } from "@/server/supabase/server";
import { createServiceClient } from "@/server/supabase/service";

/** Deletes one upload. Its daily counts go with it (cascade). */
export async function deleteBotLogUpload(orgId: string, projectId: string, uploadId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!/^[0-9a-f-]{36}$/i.test(uploadId)) return { ok: false, error: "That upload was not found." };
  const supabase = await createClient();
  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) return { ok: false, error: access.error };
  const { error } = await createServiceClient().from("bot_log_uploads").delete().eq("id", uploadId).eq("project_id", projectId);
  if (error) return { ok: false, error: "Something went wrong. Please try again in a moment." };
  revalidatePath(`/orgs/${orgId}/projects/${projectId}/ai-crawlers`);
  return { ok: true };
}

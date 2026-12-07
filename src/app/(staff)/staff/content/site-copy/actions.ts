"use server";


import { ADMIN_BASE } from "@/server/staff/admin-path";
import { revalidatePath } from "next/cache";
import { authorizeStaff } from "@/server/staff/staff";
import { createServiceClient } from "@/server/supabase/service";
import { logAdminAction } from "@/server/staff/admin-audit";
import { SITE_CONTENT_FIELDS } from "@/lib/site-content/registry";

type ActionResult = { ok: true } | { ok: false; error: string };

export async function updateSiteContent(key: string, value: string): Promise<ActionResult> {
  const auth = await authorizeStaff("content.write");
  if (!auth.ok) return auth;
  const staffUser = { email: auth.email };

  const field = SITE_CONTENT_FIELDS.find((f) => f.key === key);
  if (!field) return { ok: false, error: "Not a real site-content key." };

  if (field.json) {
    try {
      JSON.parse(value);
    } catch {
      return { ok: false, error: "That isn't valid JSON." };
    }
  }

  const service = createServiceClient();
  const { error } = await service
    .from("site_content")
    .upsert({ key, value, updated_by: staffUser.email, updated_at: new Date().toISOString() }, { onConflict: "key" });

  if (error) return { ok: false, error: "Couldn't save." };

  await logAdminAction(staffUser.email, null, "site_content_updated", { key });
  revalidatePath(`${ADMIN_BASE}/content/site-copy`);
  revalidatePath("/");
  return { ok: true };
}

// Deletes the override, reverting the live site to the field's hardcoded
// fallback immediately - not a blank value.
export async function resetSiteContent(key: string): Promise<ActionResult> {
  const auth = await authorizeStaff("content.write");
  if (!auth.ok) return auth;
  const staffUser = { email: auth.email };

  const service = createServiceClient();
  const { error } = await service.from("site_content").delete().eq("key", key);
  if (error) return { ok: false, error: "Couldn't reset." };

  await logAdminAction(staffUser.email, null, "site_content_reset", { key });
  revalidatePath(`${ADMIN_BASE}/content/site-copy`);
  revalidatePath("/");
  return { ok: true };
}

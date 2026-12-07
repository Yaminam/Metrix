"use server";


import { ADMIN_BASE } from "@/lib/admin-path";
import { revalidatePath } from "next/cache";
import { authorizeStaff } from "@/lib/staff";
import { createServiceClient } from "@/lib/supabase/service";
import { logAdminAction } from "@/lib/admin-audit";

type ActionResult = { ok: true } | { ok: false; error: string };

export async function setSubmissionStatus(id: string, status: "new" | "read" | "archived"): Promise<ActionResult> {
  const auth = await authorizeStaff("support.write");
  if (!auth.ok) return auth;
  const staffUser = { email: auth.email };

  const service = createServiceClient();
  const { error } = await service.from("contact_submissions").update({ status }).eq("id", id);
  if (error) return { ok: false, error: "Couldn't update." };

  await logAdminAction(staffUser.email, null, "support_status_changed", { id, status });
  revalidatePath(`${ADMIN_BASE}/support`);
  return { ok: true };
}

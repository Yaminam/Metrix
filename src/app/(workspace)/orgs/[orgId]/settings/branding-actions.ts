"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/server/supabase/server";
import { createServiceClient } from "@/server/supabase/service";
import { cleanBranding, type BrandingInput } from "@/lib/reports/branding";
import { REPORTS_UPGRADE_MESSAGE, reportsAllowed } from "@/lib/reports/plan-gate";

/** White-label settings for the workspace's reports. Owners and admins, paid plans. Written with the service role (0069). */
export async function saveBranding(orgId: string, input: BrandingInput): Promise<{ ok: true } | { ok: false; error: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in again." };
  const [{ data: member }, { data: org }] = await Promise.all([
    supabase.from("org_members").select("role").eq("org_id", orgId).eq("user_id", user.id).maybeSingle(),
    supabase.from("orgs").select("plan").eq("id", orgId).maybeSingle(),
  ]);
  if (member?.role !== "owner" && member?.role !== "admin") return { ok: false, error: "Only workspace owners and admins can change report branding." };
  if (!reportsAllowed(org?.plan as string)) return { ok: false, error: REPORTS_UPGRADE_MESSAGE };

  const cleaned = cleanBranding(input);
  if (!cleaned.ok) return cleaned;
  const b = cleaned.value;
  const { error } = await createServiceClient()
    .from("org_branding")
    .upsert(
      { org_id: orgId, display_name: b.displayName, logo_url: b.logoUrl, accent_color: b.accentColor, hide_platform_branding: b.hidePlatformBranding, updated_at: new Date().toISOString() },
      { onConflict: "org_id" },
    );
  if (error) {
    console.error("saveBranding failed:", error.message);
    return { ok: false, error: "Could not save the branding. Please try again." };
  }
  revalidatePath(`/orgs/${orgId}/settings`);
  return { ok: true };
}

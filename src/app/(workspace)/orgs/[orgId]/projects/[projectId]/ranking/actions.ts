"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/server/supabase/server";

// Ranking actions. Both only ever touch brands with kind = 'discovered' inside the
// given project, and both rely on row level security for the membership check.
//
// Hide behaviour (no schema change allowed): hiding deletes the discovered brand row.
// Its per-answer mention rows go with it (on delete cascade), so it drops out of the
// ranking and out of share of voice. The row is only removed while it is still
// 'discovered': a brand that was promoted meanwhile is never deleted. If a later run
// names the brand again, analysis rediscovers it and it reappears, which is the
// expected "show me again if it keeps coming up" behaviour.

export type BrandActionResult = { ok: true } | { ok: false; error: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FAIL: BrandActionResult = { ok: false, error: "We couldn't update this brand. Please try again in a few minutes." };

function ids(projectId: string, brandId: string) {
  return UUID_RE.test(projectId) && UUID_RE.test(brandId);
}

export async function promoteBrand(orgId: string, projectId: string, brandId: string): Promise<BrandActionResult> {
  if (!ids(projectId, brandId)) return FAIL;
  const supabase = await createClient();

  const { data: brand } = await supabase
    .from("brands")
    .select("id, name, domain, kind")
    .eq("id", brandId)
    .eq("project_id", projectId)
    .maybeSingle();
  if (!brand || brand.kind !== "discovered") return { ok: false, error: "This brand is not a discovered brand any more." };

  // Keep the classic competitors list (used by Share of Voice, prompts and reports) in step.
  const { data: existing } = await supabase.from("competitors").select("id").eq("project_id", projectId).ilike("name", brand.name).limit(1);
  if (!existing?.length) {
    const { error: insertError } = await supabase
      .from("competitors")
      .insert({ project_id: projectId, name: brand.name, website: brand.domain ?? null });
    if (insertError) {
      console.error("promoteBrand: competitor insert failed", insertError.message);
      // A plan limit error carries its own customer-safe wording.
      if (insertError.message.startsWith("plan_limit")) return { ok: false, error: insertError.message.replace(/^plan_limit\w*:\s*/, "") };
      return FAIL;
    }
  }

  const { error } = await supabase.from("brands").update({ kind: "competitor" }).eq("id", brandId).eq("project_id", projectId).eq("kind", "discovered");
  if (error) {
    console.error("promoteBrand: update failed", error.message);
    return FAIL;
  }
  revalidatePath(`/orgs/${orgId}/projects/${projectId}/ranking`);
  revalidatePath(`/orgs/${orgId}/projects/${projectId}/competitors`);
  return { ok: true };
}

export async function hideBrand(orgId: string, projectId: string, brandId: string): Promise<BrandActionResult> {
  if (!ids(projectId, brandId)) return FAIL;
  const supabase = await createClient();
  const { error } = await supabase.from("brands").delete().eq("id", brandId).eq("project_id", projectId).eq("kind", "discovered");
  if (error) {
    console.error("hideBrand failed", error.message);
    return FAIL;
  }
  revalidatePath(`/orgs/${orgId}/projects/${projectId}/ranking`);
  return { ok: true };
}

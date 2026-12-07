"use server";

import { createClient } from "@/server/supabase/server";
import { createServiceClient } from "@/server/supabase/service";
import { requireProjectAccess } from "@/server/auth/action-guards";
import { setProjectIndex } from "@/lib/brand-index/link";
import type { IndustryChoice } from "@/features/onboarding/components/industry-picker";

/**
 * Saves the Brand Index industry chosen on the onboarding profile step. Customers can't set the niche columns
 * themselves (0092, 0094), so this decides what a choice may do:
 *   - a niche with that name, published for the brand's market (or Global): the brand is linked to it, and its
 *     row on the brand list matched automatically;
 *   - anything else (not published, not covered, or a suggested name): a request staff see in the control panel.
 * A brand that is already linked keeps its niche: after that only staff change it.
 * Never fails the onboarding step: errors come back as { ok: false } and the caller ignores them.
 */
export async function chooseIndexIndustry(orgId: string, projectId: string, choice: IndustryChoice | null): Promise<{ ok: boolean }> {
  if (!choice) return { ok: true };
  const supabase = await createClient();
  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) return { ok: false };

  const text = (choice.kind === "niche" ? choice.name : choice.text).replace(/\s+/g, " ").trim().slice(0, 120);
  if (text.length < 2) return { ok: false };

  const db = createServiceClient();
  const { data: project } = await db.from("projects").select("country, index_niche_id").eq("id", projectId).maybeSingle();
  if (!project || project.index_niche_id) return { ok: true };

  let nicheId: string | null = null;
  if (choice.kind === "niche") {
    const { data: niches } = await db.from("index_niches").select("id, market, status").ilike("name", text.replace(/[%_\\]/g, "\\$&"));
    const forMarket = (niches ?? []).filter((n) => n.market === project.country || n.market === "Global");
    const live = forMarket.find((n) => n.status === "published" && n.market === project.country) ?? forMarket.find((n) => n.status === "published");
    if (live) return { ok: (await setProjectIndex(db, projectId, live.id, "auto")).ok };
    nicheId = forMarket[0]?.id ?? null;
  }

  // One open request per brand: going Back and choosing again replaces it.
  await db.from("index_niche_requests").delete().eq("project_id", projectId);
  const { error } = await db.from("index_niche_requests").insert({ project_id: projectId, niche_id: nicheId, requested_text: text });
  return { ok: !error };
}

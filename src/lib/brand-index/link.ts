import type { SupabaseClient } from "@supabase/supabase-js";
import { compactName, normaliseDomain, rootDomain } from "@/lib/analysis/brands";

// Linking a customer's brand (project) to a Brand Index niche, and to its own row on that niche's brand list.
// Both columns are blocked for browser sessions (0092, 0094), so every link goes through here with the service
// role: staff from the control panel, or onboarding's server action after its own checks.

type ListedBrand = { id: string; name: string; aliases: string[] | null; domain: string | null };

/**
 * The listed brand that is this project, decided once when linking: website domain first (only when one listed
 * brand has that domain), then the brand name against listed names and other names. Null when nothing matches.
 * The project's own "other names" are deliberately not used: customers can edit them at any time.
 */
export function matchProjectBrand(project: { brand_name: string; domain: string | null }, brands: ListedBrand[]): string | null {
  const d = normaliseDomain(project.domain);
  if (d) {
    const byDomain = brands.filter((b) => b.domain && rootDomain(normaliseDomain(b.domain) ?? "") === rootDomain(d));
    if (byDomain.length === 1) return byDomain[0].id;
  }
  const key = compactName(project.brand_name);
  if (!key) return null;
  return brands.find((b) => [b.name, ...(b.aliases ?? [])].some((n) => compactName(n) === key))?.id ?? null;
}

/**
 * Sets a project's niche and its brand on that niche's list. `brandId` "auto" matches it (matchProjectBrand);
 * null leaves the project unmatched (shown as not ranked). A brand from another niche is refused.
 */
export async function setProjectIndex(
  db: SupabaseClient,
  projectId: string,
  nicheId: string | null,
  brandId: string | null | "auto",
): Promise<{ ok: true; brandId: string | null } | { ok: false; error: string }> {
  const { data: project } = await db.from("projects").select("brand_name, domain").eq("id", projectId).maybeSingle();
  if (!project) return { ok: false, error: "Brand not found." };

  let resolved: string | null = null;
  if (nicheId) {
    const [{ data: niche }, { data: brands }] = await Promise.all([
      db.from("index_niches").select("id").eq("id", nicheId).maybeSingle(),
      db.from("index_brands").select("id, name, aliases, domain").eq("niche_id", nicheId).eq("active", true),
    ]);
    if (!niche) return { ok: false, error: "Niche not found." };
    if (brandId === "auto") resolved = matchProjectBrand(project, (brands ?? []) as ListedBrand[]);
    else if (brandId) {
      if (!(brands ?? []).some((b) => b.id === brandId)) return { ok: false, error: "That brand isn't on this niche's list." };
      resolved = brandId;
    }
  }

  const { error } = await db.from("projects").update({ index_niche_id: nicheId, index_brand_id: resolved }).eq("id", projectId);
  if (error) return { ok: false, error: "Couldn't save." };
  return { ok: true, brandId: resolved };
}

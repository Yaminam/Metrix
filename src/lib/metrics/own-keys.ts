import type { SupabaseClient } from "@supabase/supabase-js";
import { parseBrandUrl, scopedKey } from "@/lib/brand-url";

/** The brand's page scope ("/caprese"), empty for a whole-site brand. Never throws: no scope is the safe reading. */
export async function loadBrandPaths(supabase: SupabaseClient, projectId: string): Promise<string[]> {
  try {
    const { data } = await supabase.from("projects").select("brand_paths").eq("id", projectId).maybeSingle();
    return ((data?.brand_paths as string[] | null) ?? []).filter((p) => typeof p === "string" && p.startsWith("/"));
  } catch {
    return [];
  }
}

/**
 * The keys in a domain-keyed citation list that count as "you". A whole-site brand owns its host. A
 * path-scoped brand owns "host/path" keys (the leaderboard SQL emits those for its pages) and never the
 * bare host, which would otherwise count the parent site's other brands. Alias domains are always whole.
 */
export function ownCitationKeys(domain: string | null | undefined, aliasDomains: readonly (string | null | undefined)[], brandPaths: readonly string[]): Set<string> {
  const host = parseBrandUrl(domain)?.host ?? null;
  const keys = new Set<string>();
  if (host) {
    if (brandPaths.length) for (const p of brandPaths) keys.add(scopedKey(host, p));
    else keys.add(host);
  }
  for (const a of aliasDomains) {
    const h = parseBrandUrl(a)?.host;
    if (h) keys.add(h);
  }
  return keys;
}

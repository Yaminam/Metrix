import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Topics are per brand: reuse an existing one (any casing) or create it. Returns a map
 * from lower-cased name to topic id. Names must already be cleaned with sanitizeLabel.
 */
export async function resolveTopicIds(supabase: SupabaseClient, projectId: string, names: string[]): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  const wanted = [...new Set(names.filter(Boolean))];
  if (wanted.length === 0) return ids;
  const { data: known } = await supabase.from("topics").select("id, name").eq("project_id", projectId);
  for (const t of known ?? []) ids.set((t.name as string).toLowerCase(), t.id as string);
  const missing = wanted.filter((n) => !ids.has(n.toLowerCase()));
  if (missing.length > 0) {
    const { data: created } = await supabase
      .from("topics")
      .insert(missing.map((name) => ({ project_id: projectId, name })))
      .select("id, name");
    for (const t of created ?? []) ids.set((t.name as string).toLowerCase(), t.id as string);
  }
  return ids;
}

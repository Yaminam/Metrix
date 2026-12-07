import { createClient } from "@/server/supabase/server";

// Every landing component fetches its own key(s) with a hardcoded fallback,
// so a missing/blank DB row never blanks out the live marketing site - the
// database is additive, not a hard dependency.
export async function getSiteContent(key: string, fallback: string): Promise<string> {
  const supabase = await createClient();
  const { data } = await supabase.from("site_content").select("value").eq("key", key).maybeSingle();
  return data?.value?.trim() ? data.value : fallback;
}

export async function getSiteContentMany(keys: string[]): Promise<Record<string, string>> {
  const supabase = await createClient();
  const { data } = await supabase.from("site_content").select("key, value").in("key", keys);
  const out: Record<string, string> = {};
  for (const row of data ?? []) out[row.key] = row.value;
  return out;
}

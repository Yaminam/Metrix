// The one Supabase project this application is allowed to talk to. Every
// client factory routes its URL and key through supabaseConfig(), so a wrong
// or leftover env value (another project, another account, a stale key)
// fails loudly at first use instead of silently reading or writing someone
// else's database. Change this constant only if the project is deliberately
// migrated.
export const SUPABASE_PROJECT_REF = "kawaszeeenakyznxgket";

function jwtRef(key: string): string | null {
  try {
    const part = key.split(".")[1];
    if (!part) return null;
    const json = atob(part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "="));
    return (JSON.parse(json) as { ref?: string }).ref ?? null;
  } catch {
    return null;
  }
}

export function supabaseConfig(key: string | undefined) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url || !key) throw new Error("Supabase is not configured (missing URL or key).");

  const host = new URL(url).hostname;
  if (host !== `${SUPABASE_PROJECT_REF}.supabase.co`) {
    throw new Error(`Refusing to start: NEXT_PUBLIC_SUPABASE_URL points at "${host}", not project ${SUPABASE_PROJECT_REF}.`);
  }
  // Legacy JWT keys carry their project ref; new-format keys (sb_…) don't, so those are checked by URL only.
  if (key.startsWith("eyJ")) {
    const ref = jwtRef(key);
    if (ref !== SUPABASE_PROJECT_REF) {
      throw new Error(`Refusing to start: a Supabase key belongs to project "${ref}", not ${SUPABASE_PROJECT_REF}.`);
    }
  }
  return { url, key };
}

"use server";

import { revalidatePath } from "next/cache";
import { requireProjectAccess } from "@/server/auth/action-guards";
import { withinRateLimit } from "@/server/security/rate-limit";
import { createClient } from "@/server/supabase/server";
import { createServiceClient } from "@/server/supabase/service";
import { CSV_MAX_BYTES, parseQueriesCsv } from "@/lib/gsc/csv";
import { queryToPrompt } from "@/lib/gsc/demand";
import { saveQueries } from "@/server/gsc/store";
import { revokeToken, syncGscConnection } from "@/server/gsc/oauth";
import { open as openSealed } from "@/server/security/secret-box";
import { promptKey, parseSuggestions } from "@/server/prompts/suggest";
import { INTENT_CATEGORY } from "@/lib/prompts/labels";
import { categoryForText } from "@/lib/prompts/templates";

type Fail = { ok: false; error: string };
const GENERIC = "Something went wrong. Please try again in a moment.";

const paths = (orgId: string, projectId: string) => [`/orgs/${orgId}/projects/${projectId}/prompts`, `/orgs/${orgId}/projects/${projectId}/prompts/new`];

const CSV_PERIODS = [28, 90, 180, 365];

/** Upload a Search Console "Queries" CSV export (Performance > Export). No Google account is connected. */
export async function uploadQueriesCsv(orgId: string, projectId: string, formData: FormData): Promise<{ ok: true; queries: number; skipped: number } | Fail> {
  const supabase = await createClient();
  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) return { ok: false, error: access.error };
  if (!(await withinRateLimit(`gsc-csv:${access.userId}`, 10, 3600))) return { ok: false, error: "Please try again in a little while." };

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose a CSV file first." };
  if (file.size > CSV_MAX_BYTES) return { ok: false, error: "That file is too large. Export the Queries tab only (2 MB or less)." };
  const period = Number(formData.get("period"));
  const periodDays = CSV_PERIODS.includes(period) ? period : 90;

  const parsed = parseQueriesCsv(await file.text(), file.size);
  if (!parsed.ok) return parsed;

  try {
    await saveQueries(createServiceClient(), projectId, parsed.queries, periodDays, new Date().toISOString().slice(0, 10));
  } catch {
    return { ok: false, error: GENERIC };
  }
  paths(orgId, projectId).forEach((p) => revalidatePath(p));
  return { ok: true, queries: parsed.queries.length, skipped: parsed.skipped };
}

export type GscIdea = { text: string; category: string; impressions: number };

/**
 * Prompt ideas from the stored Search Console queries. Each query becomes a buyer-style
 * question and then goes through the same validation as the AI suggestions (length, no URLs
 * or instructions, not the brand's own name, not a duplicate of an existing prompt).
 */
export async function getGscIdeas(orgId: string, projectId: string): Promise<{ ok: true; ideas: GscIdea[]; total: number } | Fail> {
  const supabase = await createClient();
  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) return { ok: false, error: access.error };

  const [{ data: rows }, { data: existing }, { data: project }] = await Promise.all([
    supabase.from("gsc_queries").select("query, impressions").eq("project_id", projectId).order("impressions", { ascending: false }).limit(200),
    supabase.from("prompts").select("text").eq("project_id", projectId).limit(500),
    supabase.from("projects").select("brand_name").eq("id", projectId).maybeSingle(),
  ]);
  const queries = (rows ?? []) as { query: string; impressions: number }[];
  if (queries.length === 0) return { ok: true, ideas: [], total: 0 };

  const built = queries.map((q) => ({ text: queryToPrompt(q.query), impressions: q.impressions }));
  const parsed = parseSuggestions(
    { prompts: built.map((b) => ({ text: b.text })) },
    { existing: (existing ?? []).map((p) => p.text as string), brandName: (project?.brand_name as string) ?? "", opts: { topics: [], persona: null, intent: null, count: 30 } },
  );
  const impressionsByKey = new Map(built.map((b) => [promptKey(b.text), b.impressions]));
  const ideas = parsed.map((p) => ({ text: p.text, category: categoryForText(p.text) ?? INTENT_CATEGORY.informational, impressions: impressionsByKey.get(promptKey(p.text)) ?? 0 }));
  return { ok: true, ideas, total: queries.length };
}

/** Removes the uploaded Search Console queries for this brand. */
export async function deleteStoredQueries(orgId: string, projectId: string): Promise<{ ok: true } | Fail> {
  const supabase = await createClient();
  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) return { ok: false, error: access.error };
  const { error } = await createServiceClient().from("gsc_queries").delete().eq("project_id", projectId);
  if (error) return { ok: false, error: GENERIC };
  paths(orgId, projectId).forEach((p) => revalidatePath(p));
  return { ok: true };
}

// ── Search Console connected with a Google login ─────────────────────────────

async function requireAdmin(orgId: string, projectId: string) {
  const supabase = await createClient();
  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) return { ok: false as const, error: access.error };
  const { data: member } = await supabase.from("org_members").select("role").eq("org_id", orgId).eq("user_id", access.userId).maybeSingle();
  if (member?.role !== "owner" && member?.role !== "admin") return { ok: false as const, error: "Only workspace owners and admins can manage the Search Console connection." };
  return { ok: true as const, userId: access.userId };
}

/** Switches the Search Console property the brand reads. Only properties the connected account can read. */
export async function chooseGscSite(orgId: string, projectId: string, siteUrl: string): Promise<{ ok: true; queries: number } | Fail> {
  const auth = await requireAdmin(orgId, projectId);
  if (!auth.ok) return auth;
  const db = createServiceClient();
  const { data: conn } = await db.from("gsc_connections").select("available_sites").eq("project_id", projectId).maybeSingle();
  if (!conn) return { ok: false, error: "Search Console is not connected for this brand." };
  if (!((conn.available_sites as string[]) ?? []).includes(siteUrl)) return { ok: false, error: "That property isn't available to the connected Google account." };
  await db.from("gsc_connections").update({ site_url: siteUrl }).eq("project_id", projectId);
  const res = await syncGscConnection(db, projectId);
  paths(orgId, projectId).forEach((p) => revalidatePath(p));
  return res;
}

export async function syncGscNow(orgId: string, projectId: string): Promise<{ ok: true; queries: number } | Fail> {
  const supabase = await createClient();
  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) return { ok: false, error: access.error };
  if (!(await withinRateLimit(`gsc-sync:${projectId}`, 6, 3600))) return { ok: false, error: "Please try again in a little while." };
  const res = await syncGscConnection(createServiceClient(), projectId);
  paths(orgId, projectId).forEach((p) => revalidatePath(p));
  return res;
}

/** Revokes Google's access and removes the connection. Queries already imported stay until replaced. */
export async function disconnectGsc(orgId: string, projectId: string): Promise<{ ok: true } | Fail> {
  const auth = await requireAdmin(orgId, projectId);
  if (!auth.ok) return auth;
  const db = createServiceClient();
  const { data: conn } = await db.from("gsc_connections").select("refresh_token_enc").eq("project_id", projectId).maybeSingle();
  if (conn) {
    try {
      await revokeToken(openSealed(conn.refresh_token_enc as string));
    } catch {
      // The token may already be invalid; removing the row is what matters.
    }
    await db.from("gsc_connections").delete().eq("project_id", projectId);
  }
  paths(orgId, projectId).forEach((p) => revalidatePath(p));
  return { ok: true };
}

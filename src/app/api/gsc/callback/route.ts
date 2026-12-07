import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/server/supabase/server";
import { createServiceClient } from "@/server/supabase/service";
import { requireProjectAccess } from "@/server/auth/action-guards";
import { SITE_URL } from "@/config/site";
import { seal } from "@/server/security/secret-box";
import { exchangeCode, gscConfigured, listSites, pickSite, syncGscConnection } from "@/server/gsc/oauth";
import { GSC_STATE_COOKIE, readGscState } from "@/server/gsc/state";

/**
 * Google sends the customer back here. The signed state cookie must match the nonce, belong to the
 * signed-in user and still be valid; access to the brand is checked again. The refresh token is stored
 * encrypted, the property matching the brand's domain is chosen, and the first sync runs.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const store = await cookies();
  const state = readGscState(store.get(GSC_STATE_COOKIE)?.value, params.get("state"));
  store.delete({ name: GSC_STATE_COOKIE, path: "/api/gsc" });
  if (!state) return NextResponse.redirect(`${SITE_URL}/dashboard`);
  const back = (status: string) => NextResponse.redirect(`${SITE_URL}/orgs/${state.orgId}/projects/${state.projectId}/prompts/new?tab=gsc&gsc=${status}`);

  if (params.get("error")) return back("denied");
  const code = params.get("code");
  if (!code || !gscConfigured()) return back("error");

  const supabase = await createClient();
  const access = await requireProjectAccess(supabase, state.orgId, state.projectId);
  if (!access.ok || access.userId !== state.userId) return NextResponse.redirect(`${SITE_URL}/login`);
  // Same rule as /api/gsc/connect, checked again: the role may have changed while the user was at Google.
  const { data: member } = await supabase.from("org_members").select("role").eq("org_id", state.orgId).eq("user_id", access.userId).maybeSingle();
  if (member?.role !== "owner" && member?.role !== "admin") return back("not_admin");

  try {
    const tokens = await exchangeCode(code);
    const sites = await listSites(tokens.accessToken);
    const { data: project } = await supabase.from("projects").select("domain").eq("id", state.projectId).maybeSingle();
    const siteUrl = pickSite(sites, (project?.domain as string | null) ?? null);

    const db = createServiceClient();
    const { error } = await db.from("gsc_connections").upsert(
      {
        project_id: state.projectId,
        org_id: state.orgId,
        google_email: tokens.email,
        site_url: siteUrl,
        available_sites: sites.map((s) => s.siteUrl).slice(0, 100),
        refresh_token_enc: seal(tokens.refreshToken),
        connected_by: state.userId,
        connected_at: new Date().toISOString(),
        last_error: null,
      },
      { onConflict: "project_id" },
    );
    if (error) throw new Error(error.message);
    if (!siteUrl) return back(sites.length ? "choose_site" : "no_sites");
    const sync = await syncGscConnection(db, state.projectId);
    return back(sync.ok ? "connected" : "sync_failed");
  } catch (err) {
    console.error("GSC callback failed:", err instanceof Error ? err.message : err);
    return back("error");
  }
}

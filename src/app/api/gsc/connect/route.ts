import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/server/supabase/server";
import { requireProjectAccess } from "@/server/auth/action-guards";
import { withinRateLimit } from "@/server/security/rate-limit";
import { SITE_URL } from "@/config/site";
import { gscAuthUrl, gscConfigured } from "@/server/gsc/oauth";
import { GSC_STATE_COOKIE, GSC_STATE_TTL_MS, makeGscState } from "@/server/gsc/state";

const UUID = /^[0-9a-f-]{36}$/i;

/** Starts "Connect Google Search Console" for a brand. Owners and admins only. */
export async function GET(request: NextRequest) {
  const orgId = request.nextUrl.searchParams.get("orgId") ?? "";
  const projectId = request.nextUrl.searchParams.get("projectId") ?? "";
  if (!UUID.test(orgId) || !UUID.test(projectId)) return NextResponse.redirect(`${SITE_URL}/dashboard`);
  const back = (status: string) => NextResponse.redirect(`${SITE_URL}/orgs/${orgId}/projects/${projectId}/prompts/new?tab=gsc&gsc=${status}`);

  if (!gscConfigured()) return back("unavailable");
  const supabase = await createClient();
  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) return NextResponse.redirect(`${SITE_URL}/login`);
  const { data: member } = await supabase.from("org_members").select("role").eq("org_id", orgId).eq("user_id", access.userId).maybeSingle();
  if (member?.role !== "owner" && member?.role !== "admin") return back("not_admin");
  if (!(await withinRateLimit(`gsc-connect:${access.userId}`, 20, 3600))) return back("error");

  const { cookie, nonce } = makeGscState({ orgId, projectId, userId: access.userId });
  (await cookies()).set(GSC_STATE_COOKIE, cookie, {
    httpOnly: true,
    secure: SITE_URL.startsWith("https://"),
    // Lax, not Strict: the cookie has to come back on Google's top-level redirect to the callback.
    sameSite: "lax",
    path: "/api/gsc",
    maxAge: Math.floor(GSC_STATE_TTL_MS / 1000),
  });
  return NextResponse.redirect(gscAuthUrl(nonce));
}

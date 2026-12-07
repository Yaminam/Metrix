import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseConfig } from "@/lib/supabase/project";
import { GEO_GATED, isGeoRestricted } from "@/server/security/geo";
import { adminPathSegment, safeAdminNext } from "@/server/staff/admin-path";
import { ACCEPT_TERMS_PATH, hasAcceptedTerms } from "@/lib/terms-acceptance";

export const PUBLIC_PATHS = [
  "/login",
  "/signup",
  "/forgot-password",
  "/auth/callback",
  "/blog",
  "/product",
  "/platforms",
  // Marketing landing pages (try-now, free brand report).
  "/platform",
  "/reports",
  "/about",
  "/privacy",
  "/security",
  "/legal",
  "/waitlist",
  "/terms",
  "/dpa",
  "/dpdp",
  "/ai-transparency",
  "/soc2-readiness",
  "/contact",
  "/robots.txt",
  "/sitemap.xml",
  "/llms.txt",
  "/llms-full.txt",
  "/feed.xml",
  "/ai",
  "/indexnow-key.txt",
  "/compare",
  "/pricing",
  "/refunds",
  "/delivery",
  "/invite",
  "/tools",
  "/opengraph-image",
  "/twitter-image",
];

export function normalizePath(pathname: string): string {
  let p = pathname;
  try {
    p = decodeURIComponent(pathname);
  } catch {
    /* malformed escape: compare the raw path */
  }
  return p.replace(/\/{2,}/g, "/");
}

export async function updateSession(request: NextRequest) {
  // Region gate first: no session lookup for visitors we are not serving yet.
  // Decoded and de-duplicated so "/%73taff" or "//staff" cannot slip past the
  // /staff and admin-prefix comparisons below while Next still routes them.
  const path = normalizePath(request.nextUrl.pathname);

  // Supabase falls back to the project's Site URL (the bare homepage) when the
  // requested redirectTo is not in its Redirect URLs allowlist, so an auth code
  // can land on "/". Hand it to the callback so the session still gets created.
  if (path === "/" && request.nextUrl.searchParams.has("code")) {
    const callbackUrl = request.nextUrl.clone();
    callbackUrl.pathname = "/auth/callback";
    return NextResponse.redirect(callbackUrl);
  }

  if (GEO_GATED.some((g) => path === g || path.startsWith(`${g}/`)) && isGeoRestricted(request)) {
    const url = request.nextUrl.clone();
    url.pathname = "/waitlist";
    url.search = "";
    return NextResponse.redirect(url);
  }

  // Admin panel: served only under the secret prefix. The routes live in
  // /staff internally, so the secret path is rewritten to it and a direct
  // request to /staff gets a plain 404 (it does not reveal the panel exists).
  // The panel's sign-in page lives in /staff-login (outside the gated /staff
  // layout) and is likewise only reachable as <prefix>/login. The same goes for
  // the one-time account setup page: /staff-login/setup, served as <prefix>/setup.
  const adminPath = adminPathSegment();
  const adminPrefix = adminPath ? `/${adminPath}` : "/staff";
  const isInternalDirect =
    (!!adminPath && (path === "/staff" || path.startsWith("/staff/"))) || path === "/staff-login" || path.startsWith("/staff-login/");
  if (isInternalDirect) {
    const notFound = request.nextUrl.clone();
    notFound.pathname = "/not-found-404";
    return NextResponse.rewrite(notFound, { status: 404 });
  }
  if (path === adminPrefix || path.startsWith(`${adminPrefix}/`)) {
    // The panel has its own sign-in (src/server/staff/admin-auth.ts) and never uses the
    // main app's Supabase session, so none of the app's login/terms redirects apply.
    const rest = path.slice(adminPrefix.length);
    const target = request.nextUrl.clone();
    target.pathname = rest === "/login" ? "/staff-login" : rest === "/setup" ? "/staff-login/setup" : `/staff${rest}`;
    return target.pathname === request.nextUrl.pathname ? NextResponse.next({ request }) : NextResponse.rewrite(target, { request });
  }
  const mk = () => NextResponse.next({ request });
  let response = mk();

  const { url: supabaseUrl, key: supabaseKey } = supabaseConfig(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const supabase = createServerClient(
    supabaseUrl,
    supabaseKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = mk();
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Exact-or-segment match, not a plain prefix - "/reports".startsWith would
  // otherwise also make a future unrelated route like "/reports-admin" public.
  const effectivePath = request.nextUrl.pathname;
  const isPublicPath = PUBLIC_PATHS.some((p) => effectivePath === p || effectivePath.startsWith(`${p}/`));
  // API routes authorize themselves (e.g. CRON_SECRET) and should return a
  // JSON error, not an HTML redirect to /login - a cron caller has no session.
  const isApiPath = request.nextUrl.pathname.startsWith("/api/");
  // IndexNow's key-verification file (src/app/(feeds)/[filename]/route.ts) must be
  // fetchable by bots with no session - matches only a bare top-level
  // "/<anything>.txt", never a real nested page.
  const isVerificationFile = /^\/[^/]+\.txt$/.test(request.nextUrl.pathname);

  if (!user && !isPublicPath && !isApiPath && !isVerificationFile && request.nextUrl.pathname !== "/") {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    // Send client-portal visitors back after they sign in (see safeAdminNext).
    if (safeAdminNext(request.nextUrl.pathname + request.nextUrl.search)) loginUrl.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.redirect(loginUrl);
  }

  // Already signed in: skip the login/signup forms and go straight to the
  // dashboard instead of making them log in again. The marketing homepage
  // itself stays visible while logged in (its header swaps the login/signup
  // buttons for a single "Go to dashboard" link instead).
  const isAuthFormPath = ["/login", "/signup"].includes(request.nextUrl.pathname);
  if (user && isAuthFormPath) {
    const dashboardUrl = request.nextUrl.clone();
    const back = safeAdminNext(request.nextUrl.searchParams.get("next"));
    dashboardUrl.pathname = back ? back.split(/[?#]/)[0] : "/dashboard";
    dashboardUrl.search = back?.includes("?") ? back.slice(back.indexOf("?")) : "";
    return NextResponse.redirect(dashboardUrl);
  }

  // Every signed-in user - Google, email or any other method - must agree to the
  // current Terms of Use + Privacy Policy before using the app. Public pages, the
  // homepage, API routes and the /auth/* flows (e.g. password reset) stay open.
  const isTermsExempt =
    isPublicPath || isApiPath || isVerificationFile || path === "/" ||
    path === ACCEPT_TERMS_PATH || path.startsWith("/auth/");
  if (user && !isTermsExempt && !hasAcceptedTerms(user)) {
    const termsUrl = request.nextUrl.clone();
    termsUrl.pathname = ACCEPT_TERMS_PATH;
    termsUrl.search = "";
    termsUrl.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.redirect(termsUrl);
  }

  // Remember which brand was last viewed under this org, so org-level pages
  // that have no brand of their own (Billing, workspace Settings) can still
  // render the full brand-scoped sidebar instead of collapsing down to just
  // "Brand"/"Billing" - the sidebar keeps its shape across navigation.
  const projectMatch = request.nextUrl.pathname.match(/^\/orgs\/([^/]+)\/projects\/([^/]+)/);
  if (projectMatch) {
    response.cookies.set(`last_project_${projectMatch[1]}`, projectMatch[2], {
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
  }

  return response;
}

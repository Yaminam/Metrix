import type { AuthErrorCode } from "@/lib/auth-errors";
import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/server/supabase/server";
import { SITE_URL } from "@/config/site";
import { authEventFor, withAuthEvent } from "@/lib/auth-event";

const OTP_TYPES: EmailOtpType[] = ["recovery", "signup", "invite", "magiclink", "email_change", "email"];

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  // Behind our reverse proxy this handler sees an internal host (localhost:3020), so
  // redirects must use the canonical public site URL, never the request origin.
  const origin = SITE_URL;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  // Only ever redirect to a path on this site (blocks //evil.com and absolute URLs).
  const rawNext = searchParams.get("next") ?? "/dashboard";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/dashboard";

  const supabase = await createClient();
  const loginError = (code: AuthErrorCode) => NextResponse.redirect(`${origin}/login?error=${code}`);

  // The provider (e.g. Google) reports cancellations and failures as query params
  // instead of a code - surface those rather than a misleading "expired link".
  const providerError = searchParams.get("error_description") ?? searchParams.get("error");
  if (providerError && !code && !tokenHash) {
    console.warn("[auth/callback] provider error:", providerError);
    return loginError("cancelled");
  }

  if (code) {
    const { data: exchanged, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return withAuthEvent(NextResponse.redirect(`${origin}${next}`), next.startsWith("/auth/reset-password") ? null : authEventFor(exchanged.user, "oauth"));
    console.warn("[auth/callback] code exchange failed:", error.message);

    // A code can fail yet the user still be signed in: the callback was loaded twice
    // (tab restore, back button) or an abandoned earlier attempt already finished.
    // Each OAuth start also overwrites the PKCE verifier cookie, so an older tab's
    // code no longer matches. If a session exists, just carry on.
    const { data: { user } } = await supabase.auth.getUser();
    if (user) return NextResponse.redirect(`${origin}${next}`);

    if (!tokenHash) {
      return loginError("interrupted");
    }
  }

  // Links we generate ourselves (e.g. "set your password" emails to new staff)
  // carry a token hash instead of a PKCE code, so they work from any browser.
  if (tokenHash && type && OTP_TYPES.includes(type)) {
    const { data: verified, error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) return withAuthEvent(NextResponse.redirect(`${origin}${next}`), type === "signup" ? authEventFor(verified.user, "otp") : null);
  }

  return loginError("link_expired");
}

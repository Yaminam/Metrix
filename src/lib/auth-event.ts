import type { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";

// Hand-off from the server (login / sign-up / OAuth callback) to the browser: a 2-minute cookie the
// GoogleAnalytics component reads once, turns into a GA event if the visitor consented, and deletes.
// It carries no identity, just the event name and sign-in method.
export const AUTH_EVENT_COOKIE = "hl_ev";

export const authEventCookie = (secure = process.env.NODE_ENV === "production") =>
  ({ path: "/", maxAge: 120, sameSite: "lax" as const, httpOnly: false, secure });

/** "sign_up.google" for a brand-new account, "login.google" otherwise, "signup_confirmed.email" after email confirmation. */
export function authEventFor(user: User | null, kind: "oauth" | "otp"): string | null {
  if (!user) return null;
  const method = String(user.app_metadata?.provider ?? "email");
  // An email account is "new" at the moment its email is confirmed (people confirm hours after signing up);
  // an OAuth account is new when it is created.
  const created = Date.parse(method === "email" ? (user.email_confirmed_at ?? "") : user.created_at);
  const last = Date.parse(user.last_sign_in_at ?? "");
  const isNew = Number.isFinite(created) && Number.isFinite(last) && Math.abs(last - created) < 120_000;
  // Email sign-ups already fired "sign_up" when the form was submitted, so confirming the email is a different event.
  if (isNew) return method === "email" ? "signup_confirmed.email" : `sign_up.${method}`;
  return kind === "oauth" ? `login.${method}` : null;
}

export function withAuthEvent(res: NextResponse, value: string | null): NextResponse {
  if (value) res.cookies.set(AUTH_EVENT_COOKIE, value, authEventCookie());
  return res;
}

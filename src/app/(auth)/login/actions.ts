"use server";

import { sendWelcomeEmail } from "@/server/email/messages";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/server/supabase/server";
import { clientIp, withinRateLimit } from "@/server/security/rate-limit";
import { safeAdminNext } from "@/server/staff/admin-path";
import { SITE_URL } from "@/config/site";
import { isWeakPasswordError } from "@/lib/auth-errors";
import { AUTH_EVENT_COOKIE, authEventCookie } from "@/lib/auth-event";

export async function signIn(formData: FormData) {
  const email = String(formData.get("email"));
  const password = String(formData.get("password"));
  const next = safeAdminNext(String(formData.get("next") ?? ""));
  const nextQs = next ? `&next=${encodeURIComponent(next)}` : "";

  // Per-IP and per-account, so neither one address nor one target can be brute-forced.
  const ip = await clientIp();
  if (!(await withinRateLimit(`login:ip:${ip}`, 20, 900)) || !(await withinRateLimit(`login:email:${email.toLowerCase()}`, 8, 900))) {
    redirect(`/login?error=rate_limit${nextQs}`);
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    // One message for every failure (wrong password, unknown email, unconfirmed email).
    redirect(`/login?error=credentials${nextQs}`);
  }

  (await cookies()).set(AUTH_EVENT_COOKIE, "login.password", authEventCookie());
  redirect(next ?? "/dashboard");
}

export async function signUp(formData: FormData) {
  const email = String(formData.get("email"));
  const password = String(formData.get("password"));

  if (!(await withinRateLimit(`signup:ip:${await clientIp()}`, 10, 3600))) {
    redirect("/signup?error=signup_rate_limit");
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${SITE_URL}/auth/callback`,
    },
  });

  if (error) {
    redirect(`/signup?error=${isWeakPasswordError(error) ? "weak_password" : "signup_failed"}`);
  }

  await sendWelcomeEmail(email);
  redirect("/signup?check_email=1");
}

export async function requestPasswordReset(formData: FormData) {
  const email = String(formData.get("email"));
  const supabase = await createClient();

  // Silent on purpose: the response must not reveal whether a limit or an account exists.
  if (await withinRateLimit(`reset:ip:${await clientIp()}`, 5, 3600)) {
    await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${SITE_URL}/auth/callback?next=/auth/reset-password`,
    });
  }

  // Always the same response whether or not the email exists — a
  // differentiated error here would let anyone enumerate registered
  // accounts by probing this form.
  redirect("/forgot-password?sent=1");
}

export async function updatePassword(formData: FormData) {
  const password = String(formData.get("password"));
  const supabase = await createClient();

  const { error } = await supabase.auth.updateUser({ password });

  if (error) {
    redirect(`/auth/reset-password?error=${isWeakPasswordError(error) ? "weak_password" : "reset_failed"}`);
  }

  redirect("/dashboard");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function signInWithGoogle() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${SITE_URL}/auth/callback`,
    },
  });

  if (error || !data.url) {
    redirect("/login?error=google");
  }

  redirect(data.url);
}

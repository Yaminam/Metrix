"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/server/supabase/server";
import { validateUsername } from "@/lib/username";
import { isWeakPasswordError } from "@/lib/auth-errors";
import { withinRateLimit } from "@/server/security/rate-limit";

export type FormResult = { ok: boolean; message: string } | null;

export async function updateUsername(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const username = String(formData.get("username") ?? "").trim();
  const problem = validateUsername(username);
  if (problem) return { ok: false, message: problem };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/account");
  if (!(await withinRateLimit(`username:${user.id}`, 10, 3600))) return { ok: false, message: "Too many changes. Try again later." };

  // Kept under its own key: Google re-syncs full_name / name on every sign-in (see src/lib/username.ts).
  const { error } = await supabase.auth.updateUser({ data: { username } });
  if (error) return { ok: false, message: "Couldn't save your name. Please try again." };
  revalidatePath("/account");
  revalidatePath("/dashboard");
  return { ok: true, message: "Name saved." };
}

export async function changePassword(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password.length < 8) return { ok: false, message: "Use at least 8 characters." };
  if (password !== confirm) return { ok: false, message: "The two passwords don't match." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/account");
  if (!(await withinRateLimit(`change-password:${user.id}`, 5, 3600))) return { ok: false, message: "Too many attempts. Try again later." };

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    return {
      ok: false,
      message: isWeakPasswordError(error) ? "That password is too weak. Try a longer one with a mix of characters." : "Couldn't update your password. Sign out and back in, then try again.",
    };
  }
  return { ok: true, message: "Password updated." };
}

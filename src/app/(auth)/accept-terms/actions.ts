"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/server/supabase/server";
import { ACCEPT_TERMS_PATH, TERMS_VERSION, safeNextPath } from "@/lib/terms-acceptance";
import { validateUsername } from "@/lib/username";

export async function acceptTerms(formData: FormData) {
  const next = safeNextPath(String(formData.get("next") ?? ""));
  const backHere = (error: string) =>
    redirect(`${ACCEPT_TERMS_PATH}?next=${encodeURIComponent(next)}&error=${encodeURIComponent(error)}`);

  // The button is disabled until the box is ticked, but never trust the client.
  if (formData.get("agree") !== "on") {
    backHere("Please agree to the Terms of Use and Privacy Policy to continue.");
  }

  // Optional: left blank, the provider's name keeps being used.
  const username = String(formData.get("username") ?? "").trim();
  if (username) {
    const problem = validateUsername(username);
    if (problem) backHere(`Username: ${problem}`);
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { error } = await supabase.auth.updateUser({
    data: {
      terms_version: TERMS_VERSION,
      terms_accepted_at: new Date().toISOString(),
      ...(username ? { username } : {}),
    },
  });
  if (error) backHere("Could not save your details. Please try again.");

  redirect(next);
}

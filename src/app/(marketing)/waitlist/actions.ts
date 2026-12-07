"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createServiceClient } from "@/server/supabase/service";
import { clientIp, withinRateLimit } from "@/server/security/rate-limit";
import { visitorCountry } from "@/server/security/geo";
import { sendWaitlistEmail } from "@/server/email/messages";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function joinWaitlist(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  // Honeypot: bots fill it, people never see it. Pretend success.
  if (String(formData.get("website") ?? "").trim()) redirect("/waitlist?joined=1");

  if (!(await withinRateLimit(`waitlist:${await clientIp()}`, 5, 3600))) {
    redirect(`/waitlist?error=${encodeURIComponent("Too many attempts from this connection. Please try again later.")}`);
  }
  if (!EMAIL_RE.test(email) || email.length > 254) {
    redirect(`/waitlist?error=${encodeURIComponent("Please enter a valid email address.")}`);
  }

  const country = visitorCountry({ headers: await headers() });
  const { error } = await createServiceClient()
    .from("waitlist_signups")
    .insert({ email, country, source: "geo_gate" });

  // 23505 = already on the list. Same friendly outcome, and it doesn't reveal who is signed up.
  if (error && error.code !== "23505") {
    console.error("waitlist insert failed:", error.message);
    redirect(`/waitlist?error=${encodeURIComponent("Something went wrong. Please try again in a moment.")}`);
  }
  // Only a first-time signup gets the confirmation, so repeats can't be used to mail-bomb an address.
  if (!error) await sendWaitlistEmail(email);
  redirect("/waitlist?joined=1");
}

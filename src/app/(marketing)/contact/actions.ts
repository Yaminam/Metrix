"use server";

import { redirect } from "next/navigation";
import { createServiceClient } from "@/server/supabase/service";
import { clientIp, withinRateLimit } from "@/server/security/rate-limit";
import { sendContactAck, sendContactStaffAlert } from "@/server/email/messages";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function submitContactForm(formData: FormData) {
  // Untrusted input: control characters stripped, lengths capped before anything is stored or mailed.
  const clean = (v: FormDataEntryValue | null, max: number) =>
    String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, max);
  const name = clean(formData.get("name"), 100);
  const email = clean(formData.get("email"), 254);
  const company = clean(formData.get("company"), 200);
  const message = clean(formData.get("message"), 5000);
  // Hidden field real visitors never fill in — a bot's form-autofill
  // usually does. Silently accept-and-drop rather than error, so a bot
  // doesn't learn its submission was rejected.
  const honeypot = String(formData.get("website") ?? "").trim();

  if (honeypot) {
    redirect("/contact?sent=1");
  }

  if (!(await withinRateLimit(`contact:${await clientIp()}`, 5, 3600))) {
    redirect(`/contact?error=${encodeURIComponent("Too many messages from this connection. Please try again later.")}`);
  }

  if (!name || !EMAIL_RE.test(email) || !message) {
    redirect(`/contact?error=${encodeURIComponent("Please fill in your name, a valid email and a message.")}`);
  }

  const supabase = createServiceClient();
  const { error } = await supabase.from("contact_submissions").insert({
    name,
    email,
    company: company || null,
    message,
  });

  if (error) {
    redirect(`/contact?error=${encodeURIComponent("Something went wrong. Try again in a moment.")}`);
  }

  // Best-effort: the submission is already saved and visible at /staff/support
  // whether or not these emails go out. Reply-To on the alert is the sender.
  await Promise.all([sendContactStaffAlert({ name, email, company: company || null, message }), sendContactAck(email, name)]);
  redirect("/contact?sent=1");
}

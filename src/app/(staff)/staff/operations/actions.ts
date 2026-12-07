"use server";

import * as Sentry from "@sentry/nextjs";
import { authorizeStaff } from "@/server/staff/staff";
import { logAdminAction } from "@/server/staff/admin-audit";

/** Sends one harmless test event so staff can confirm Sentry is receiving errors. */
export async function sendSentryTest(): Promise<{ ok: boolean; message: string }> {
  const auth = await authorizeStaff("orgs.write");
  if (!auth.ok) return { ok: false, message: auth.error };
  if (!process.env.NEXT_PUBLIC_SENTRY_DSN) return { ok: false, message: "Sentry is not configured (NEXT_PUBLIC_SENTRY_DSN)." };
  if (process.env.NODE_ENV !== "production") return { ok: false, message: "Sentry only reports from production builds." };
  Sentry.captureMessage("Admin test event from Metrix (safe to ignore)", "info");
  const flushed = await Sentry.flush(4000);
  await logAdminAction(auth.email, null, "sentry_test_sent");
  return flushed ? { ok: true, message: "Test event sent. Check Sentry Issues in a minute." } : { ok: false, message: "Sentry did not confirm delivery in time." };
}

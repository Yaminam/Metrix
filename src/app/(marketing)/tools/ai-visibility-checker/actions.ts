"use server";

import { clientIp } from "@/server/security/rate-limit";
import { runReadinessCheck, type ReadinessReport } from "@/server/readiness/check";
import { allowReadinessCheck } from "@/lib/readiness/limit";

export type CheckerState = { report?: ReadinessReport; error?: string; input?: string };

export async function checkReadiness(_prev: CheckerState, formData: FormData): Promise<CheckerState> {
  const input = String(formData.get("domain") ?? "").trim().slice(0, 300);
  // Honeypot: bots fill it, people never see it. Answer with a neutral error.
  if (String(formData.get("website") ?? "").trim()) return { input, error: "Enter a public website domain, like example.com." };

  if (!allowReadinessCheck(await clientIp())) {
    return { input, error: "Too many checks from this connection. Please try again in an hour, or sign up to track your brand in AI answers." };
  }

  try {
    const result = await runReadinessCheck(input);
    return result.ok ? { input, report: result.report } : { input, error: result.error };
  } catch {
    return { input, error: "Something went wrong while checking that site. Please try again in a moment." };
  }
}

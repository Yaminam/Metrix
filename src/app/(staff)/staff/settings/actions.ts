"use server";

import * as Sentry from "@sentry/nextjs";
import { authorizeStaff } from "@/server/staff/staff";
import { createServiceClient } from "@/server/supabase/service";
import { SITE_URL } from "@/config/site";
import { logAdminAction } from "@/server/staff/admin-audit";
import { BUDGET_PROVIDERS } from "@/server/spend/provider-budget";

export type TestResult = { ok: boolean; message: string; ms?: number };

// Every test is a read-only or near-free call. Keys travel only in request
// headers and are never echoed back; provider error text is trimmed.
const short = (s: string) => s.replace(/\s+/g, " ").slice(0, 180);

async function http(url: string, init: RequestInit, okMessage: string): Promise<TestResult> {
  const t = Date.now();
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(15000), cache: "no-store" });
    const ms = Date.now() - t;
    if (res.ok) return { ok: true, message: okMessage, ms };
    let detail = "";
    try {
      const body = await res.json();
      detail = short(body?.error?.message ?? body?.message ?? body?.error ?? JSON.stringify(body));
    } catch {
      detail = res.statusText;
    }
    const hint = res.status === 401 || res.status === 403 ? "The key was rejected. " : res.status === 429 ? "Rate limited or out of credit. " : "";
    return { ok: false, message: `${hint}HTTP ${res.status}: ${detail}`, ms };
  } catch (e) {
    return { ok: false, message: e instanceof Error && e.name === "TimeoutError" ? "Timed out after 15 seconds." : `Could not reach the service: ${short(e instanceof Error ? e.message : String(e))}`, ms: Date.now() - t };
  }
}

const need = (key: string): string | null => process.env[key] || null;

const TESTS: Record<string, () => Promise<TestResult>> = {
  supabase: async () => {
    const t = Date.now();
    const { error, count } = await createServiceClient().from("orgs").select("id", { count: "exact", head: true });
    return error ? { ok: false, message: short(error.message), ms: Date.now() - t } : { ok: true, message: `Database reachable (${count ?? 0} organisations).`, ms: Date.now() - t };
  },
  openai: async () => {
    const k = need("OPENAI_API_KEY");
    return k ? http("https://api.openai.com/v1/models", { headers: { Authorization: `Bearer ${k}` } }, "Key accepted by OpenAI.") : { ok: false, message: "OPENAI_API_KEY is not set." };
  },
  gemini: async () => {
    const k = need("GOOGLE_API_KEY");
    return k ? http("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", { headers: { "x-goog-api-key": k } }, "Key accepted by Google.") : { ok: false, message: "GOOGLE_API_KEY is not set." };
  },
  anthropic: async () => {
    const k = need("ANTHROPIC_API_KEY");
    return k ? http("https://api.anthropic.com/v1/models?limit=1", { headers: { "x-api-key": k, "anthropic-version": "2023-06-01" } }, "Key accepted by Anthropic.") : { ok: false, message: "ANTHROPIC_API_KEY is not set." };
  },
  perplexity: async () => {
    const k = need("PERPLEXITY_API_KEY");
    // Perplexity retired the Sonar chat endpoint; the Agent API (/v1/responses) replaces it.
    // There is no free "list models" call, so this sends a tiny request (a fraction of a cent).
    return k
      ? http("https://api.perplexity.ai/v1/responses", { method: "POST", headers: { Authorization: `Bearer ${k}`, "Content-Type": "application/json" }, body: JSON.stringify({ model: "perplexity/sonar", input: "ok", max_output_tokens: 16 }) }, "Key accepted by Perplexity (tiny test).")
      : { ok: false, message: "PERPLEXITY_API_KEY is not set." };
  },
  xai: async () => {
    const k = need("XAI_API_KEY");
    return k ? http("https://api.x.ai/v1/models", { headers: { Authorization: `Bearer ${k}` } }, "Key accepted by xAI.") : { ok: false, message: "XAI_API_KEY is not set." };
  },
  resend: async () => {
    const k = need("RESEND_API_KEY");
    if (!k) return { ok: false, message: "RESEND_API_KEY is not set." };
    const t = Date.now();
    try {
      const res = await fetch("https://api.resend.com/domains", { headers: { Authorization: `Bearer ${k}` }, signal: AbortSignal.timeout(15000), cache: "no-store" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, message: `${res.status === 401 || res.status === 403 ? "The key was rejected. " : ""}HTTP ${res.status}: ${short(body?.message ?? "")}`, ms: Date.now() - t };
      const from = (process.env.EMAIL_FROM ?? "").match(/@([^>\s]+)/)?.[1];
      const domain = (body.data ?? []).find((d: { name: string }) => d.name === from);
      if (!from) return { ok: false, message: "Key works, but EMAIL_FROM is not set.", ms: Date.now() - t };
      if (!domain) return { ok: false, message: `Key works, but ${from} is not a domain on this Resend account. Emails to customers will be rejected.`, ms: Date.now() - t };
      if (domain.status !== "verified") return { ok: false, message: `Key works, but ${from} is ${domain.status}, not verified.`, ms: Date.now() - t };
      return { ok: true, message: `Key accepted. Sending domain ${from} is verified.`, ms: Date.now() - t };
    } catch (e) {
      return { ok: false, message: `Could not reach Resend: ${short(e instanceof Error ? e.message : String(e))}` };
    }
  },
  indexnow: async () => {
    const k = need("INDEXNOW_KEY");
    if (!k) return { ok: false, message: "INDEXNOW_KEY is not set." };
    const t = Date.now();
    try {
      const res = await fetch(`${SITE_URL}/${k}.txt`, { signal: AbortSignal.timeout(15000), cache: "no-store" });
      const text = (await res.text()).trim();
      return res.ok && text === k ? { ok: true, message: "Verification file is served correctly at the site root.", ms: Date.now() - t } : { ok: false, message: `Verification file not served correctly (HTTP ${res.status}). Search engines will reject pings.`, ms: Date.now() - t };
    } catch (e) {
      return { ok: false, message: `Could not fetch the verification file: ${short(e instanceof Error ? e.message : String(e))}` };
    }
  },
  sentry: async () => {
    if (!process.env.NEXT_PUBLIC_SENTRY_DSN) return { ok: false, message: "NEXT_PUBLIC_SENTRY_DSN is not set." };
    if (process.env.NODE_ENV !== "production") return { ok: false, message: "Sentry only reports from production builds." };
    const t = Date.now();
    Sentry.captureMessage("Admin connectivity test from Metrix (safe to ignore)", "info");
    const flushed = await Sentry.flush(5000);
    return flushed ? { ok: true, message: "Test event delivered. It appears in Sentry Issues shortly.", ms: Date.now() - t } : { ok: false, message: "Sentry did not confirm delivery in time.", ms: Date.now() - t };
  },
  ga4: async () => {
    const id = need("NEXT_PUBLIC_GA_MEASUREMENT_ID");
    return id ? (/^G-[A-Z0-9]{6,}$/.test(id) ? { ok: true, message: `Measurement ID ${id} is set and well formed. Live data is only visible inside Google Analytics.` } : { ok: false, message: "The measurement ID does not look valid (expected G-XXXXXXXXXX)." }) : { ok: false, message: "NEXT_PUBLIC_GA_MEASUREMENT_ID is not set." };
  },
  clarity: async () => {
    const id = need("NEXT_PUBLIC_CLARITY_PROJECT_ID");
    return id ? (/^[a-z0-9]{8,12}$/.test(id) ? { ok: true, message: `Project ID ${id} is set and well formed. Recordings only appear inside Clarity.` } : { ok: false, message: "The project ID does not look valid." }) : { ok: false, message: "NEXT_PUBLIC_CLARITY_PROJECT_ID is not set." };
  },
  cron: async () => {
    if (!process.env.CRON_SECRET) return { ok: false, message: "CRON_SECRET is not set." };
    const { data } = await createServiceClient().from("cron_runs").select("started_at, ok").order("started_at", { ascending: false }).limit(1);
    const last = data?.[0];
    if (!last) return { ok: false, message: "Secret is set, but the job has not run yet. It runs daily at 03:00 IST." };
    const hours = Math.round((Date.now() - new Date(last.started_at).getTime()) / 3_600_000);
    return last.ok && hours < 26 ? { ok: true, message: `Last run succeeded ${hours}h ago.` } : { ok: false, message: last.ok ? `No run in the last ${hours} hours.` : "The last run failed. See Operations." };
  },
};

/** Keeps the last test time and outcome per provider (app_settings 'provider_health', field tests) for the health cards. */
async function recordTestResult(key: string, ok: boolean) {
  if (!(BUDGET_PROVIDERS as readonly string[]).includes(key)) return;
  try {
    const db = createServiceClient();
    const { data } = await db.from("app_settings").select("value").eq("key", "provider_health").maybeSingle();
    const value = (data?.value ?? {}) as { tests?: Record<string, { at: string; ok: boolean; last_ok_at?: string }> };
    const prev = value.tests?.[key];
    const at = new Date().toISOString();
    const tests = { ...(value.tests ?? {}), [key]: { at, ok, last_ok_at: ok ? at : prev?.last_ok_at } };
    await db.from("app_settings").upsert({ key: "provider_health", value: { ...value, tests }, updated_at: at }, { onConflict: "key" });
  } catch (e) {
    console.error("recordTestResult failed:", e instanceof Error ? e.message : e);
  }
}

export async function testIntegration(key: string): Promise<TestResult> {
  const auth = await authorizeStaff("orgs.write");
  if (!auth.ok) return { ok: false, message: auth.error };
  const run = TESTS[key];
  if (!run) return { ok: false, message: "Unknown integration." };
  const result = await run();
  await logAdminAction(auth.email, null, "integration_tested", { key, ok: result.ok });
  await recordTestResult(key, result.ok);
  return result;
}

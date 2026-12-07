"use server";

import { revalidatePath } from "next/cache";
import { ADMIN_BASE } from "@/server/staff/admin-path";
import { authorizeStaff } from "@/server/staff/staff";
import { createServiceClient } from "@/server/supabase/service";
import { logAdminAction } from "@/server/staff/admin-audit";
import { BUDGET_PROVIDERS, DEFAULT_LOW_ALERT_PCT, MAX_PREPAID_USD, parseBudgets, resetBudgetCache, serializeBudgets, type BudgetProvider } from "@/server/spend/provider-budget";

type Result = { ok: true; message: string } | { ok: false; error: string };

const MAX_CAP_USD = 100000;

/** Change the monthly provider-spend cap and/or pause or resume all runs. */
export async function saveSpendSettings(input: { capUsd: number; paused: boolean }): Promise<Result> {
  const auth = await authorizeStaff("billing.write");
  if (!auth.ok) return auth;

  const cap = Number(input.capUsd);
  if (!Number.isFinite(cap) || cap <= 0 || cap > MAX_CAP_USD) return { ok: false, error: `Enter a cap between 1 and ${MAX_CAP_USD.toLocaleString("en-US")} USD.` };
  const paused = Boolean(input.paused);

  const service = createServiceClient();
  const { data: before } = await service.from("app_settings").select("value").eq("key", "spend").maybeSingle();
  const prev = (before?.value ?? {}) as { monthly_cap_usd?: number; paused?: boolean };
  const prevCap = Number(prev.monthly_cap_usd ?? 150);
  const prevPaused = Boolean(prev.paused);

  if (prevCap === cap && prevPaused === paused) return { ok: true, message: "Nothing changed." };

  const { error } = await service
    .from("app_settings")
    .upsert({ key: "spend", value: { ...prev, monthly_cap_usd: cap, paused }, updated_by: auth.email, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) {
    console.error("saveSpendSettings failed:", error.message);
    return { ok: false, error: "Could not save the spend settings. Please try again." };
  }

  if (prevCap !== cap) await logAdminAction(auth.email, null, "spend_cap_updated", { before: prevCap, after: cap });
  if (prevPaused !== paused) await logAdminAction(auth.email, null, paused ? "runs_paused" : "runs_resumed", { cap });

  revalidatePath(`${ADMIN_BASE}/spend`);
  return { ok: true, message: paused ? "Saved. Runs are paused for every customer." : "Saved. Runs are allowed." };
}

/**
 * Records a top-up for one provider (or clears its budget). The amount is the total
 * prepaid on the provider account now; spend is counted from `since` (now by default).
 */
export async function saveProviderBudget(input: { provider: string; prepaidUsd: number; lowAlertPct?: number; hardStop: boolean; clear?: boolean; restartCount?: boolean }): Promise<Result> {
  const auth = await authorizeStaff("billing.write");
  if (!auth.ok) return auth;
  if (!(BUDGET_PROVIDERS as readonly string[]).includes(input.provider)) return { ok: false, error: "Unknown provider." };
  const provider = input.provider as BudgetProvider;

  const service = createServiceClient();
  const { data: row } = await service.from("app_settings").select("value").eq("key", "provider_budgets").maybeSingle();
  const map = parseBudgets(row?.value);
  const before = map[provider];

  if (input.clear) {
    delete map[provider];
  } else {
    const prepaid = Number(input.prepaidUsd);
    if (!Number.isFinite(prepaid) || prepaid <= 0 || prepaid > MAX_PREPAID_USD) return { ok: false, error: `Enter an amount between 1 and ${MAX_PREPAID_USD.toLocaleString("en-US")} USD.` };
    const low = input.lowAlertPct === undefined ? DEFAULT_LOW_ALERT_PCT : Number(input.lowAlertPct);
    if (!Number.isFinite(low) || low < 0 || low > 100) return { ok: false, error: "The low-balance warning must be between 0 and 100 percent." };
    // A new top-up starts a new counting window; editing thresholds alone keeps the old one.
    const since = input.restartCount === false && before ? before.since : new Date().toISOString();
    map[provider] = { prepaidUsd: prepaid, since, lowAlertPct: low, hardStop: Boolean(input.hardStop) };
  }

  const { error } = await service
    .from("app_settings")
    .upsert({ key: "provider_budgets", value: serializeBudgets(map), updated_by: auth.email, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) {
    console.error("saveProviderBudget failed:", error.message);
    return { ok: false, error: "Could not save the budget. Please try again." };
  }
  resetBudgetCache();
  await logAdminAction(auth.email, null, input.clear ? "provider_budget_cleared" : "provider_budget_updated", {
    provider,
    before: before ? { prepaid_usd: before.prepaidUsd, hard_stop: before.hardStop } : null,
    after: map[provider] ? { prepaid_usd: map[provider]!.prepaidUsd, hard_stop: map[provider]!.hardStop } : null,
  });
  revalidatePath(`${ADMIN_BASE}/spend`);
  revalidatePath(`${ADMIN_BASE}/operations`);
  return { ok: true, message: input.clear ? "Budget cleared. This provider is no longer capped." : "Budget saved." };
}

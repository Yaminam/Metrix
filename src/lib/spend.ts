import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Global provider spend guard. The cap and the pause switch live in
 * app_settings (key 'spend'); month-to-date spend comes from the
 * provider_spend RPC. Service-role client only.
 */
export type SpendSettings = { monthlyCapUsd: number; paused: boolean };
export const DEFAULT_SPEND_SETTINGS: SpendSettings = { monthlyCapUsd: 150, paused: false };
/** From this share of the cap only the cheaper run kinds are allowed. */
export const SPEND_SOFT_LIMIT = 0.9;

export type SpendState = SpendSettings & { spentUsd: number };
export type SpendVerdict = { ok: true } | { ok: false; reason: "paused" | "cap" | "soft_cap" };

/** Run kinds still allowed when spend is between 90% and 100% of the cap. */
const CHEAP_KINDS = new Set(["quick", "standard", "small"]);

/** Pure rule: may a run of this kind start (or continue) given the spend state? */
export function evaluateSpend(state: SpendState, kind?: string): SpendVerdict {
  if (state.paused) return { ok: false, reason: "paused" };
  if (state.monthlyCapUsd > 0 && state.spentUsd >= state.monthlyCapUsd) return { ok: false, reason: "cap" };
  if (kind && state.monthlyCapUsd > 0 && state.spentUsd >= state.monthlyCapUsd * SPEND_SOFT_LIMIT && !CHEAP_KINDS.has(kind)) {
    return { ok: false, reason: "soft_cap" };
  }
  return { ok: true };
}

export async function readSpendSettings(db: SupabaseClient): Promise<SpendSettings> {
  const { data } = await db.from("app_settings").select("value").eq("key", "spend").maybeSingle();
  const v = (data?.value ?? {}) as { monthly_cap_usd?: unknown; paused?: unknown };
  const cap = Number(v.monthly_cap_usd);
  return {
    monthlyCapUsd: Number.isFinite(cap) && cap >= 0 ? cap : DEFAULT_SPEND_SETTINGS.monthlyCapUsd,
    paused: v.paused === true,
  };
}

export function monthStartIso(now = new Date()): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}

export async function readMonthSpendUsd(db: SupabaseClient, now = new Date()): Promise<number> {
  const { data, error } = await db.rpc("provider_spend", { p_from: monthStartIso(now) });
  if (error) {
    console.error("provider_spend failed:", error.message);
    return 0;
  }
  return ((data ?? []) as { cost_usd: number | string | null }[]).reduce((sum, r) => sum + Number(r.cost_usd ?? 0), 0);
}

export async function readSpendState(db: SupabaseClient): Promise<SpendState> {
  const [settings, spentUsd] = await Promise.all([readSpendSettings(db), readMonthSpendUsd(db)]);
  return { ...settings, spentUsd };
}

export async function checkSpend(db: SupabaseClient, kind?: string): Promise<SpendVerdict> {
  return evaluateSpend(await readSpendState(db), kind);
}

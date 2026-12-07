import type { SupabaseClient } from "@supabase/supabase-js";
import { sendBranded, staffNotifyAddress } from "@/server/email/send";
import { SITE_URL } from "@/config/site";
import { ADMIN_BASE } from "@/server/staff/admin-path";

/**
 * Prepaid budgets per AI provider. Most providers expose no balance API, so we
 * keep our own: staff record what was topped up and when, and the remaining
 * budget is that amount minus what the answers since then cost (provider_spend,
 * attributed by engine; analysis calls are counted against the answer's engine).
 * Stored in app_settings key 'provider_budgets'. Service-role client only.
 */
export const BUDGET_PROVIDERS = ["openai", "anthropic", "gemini", "perplexity", "xai", "search_data"] as const;
export type BudgetProvider = (typeof BUDGET_PROVIDERS)[number];

export const PROVIDER_LABEL: Record<BudgetProvider, string> = {
  openai: "OpenAI (ChatGPT)",
  anthropic: "Anthropic (Claude)",
  gemini: "Google (Gemini)",
  perplexity: "Perplexity",
  xai: "xAI (Grok)",
  search_data: "Search-data API (Google AI Mode)",
};

export const PROVIDER_ENV_KEY: Record<BudgetProvider, string> = {
  openai: "OPENAI_API_KEY",
  anthropic: "ANTHROPIC_API_KEY",
  gemini: "GOOGLE_API_KEY",
  perplexity: "PERPLEXITY_API_KEY",
  xai: "XAI_API_KEY",
  search_data: "GOOGLE_AI_MODE_API_KEY",
};

const ENGINE_PROVIDER: Record<string, BudgetProvider> = {
  chatgpt: "openai",
  claude: "anthropic",
  gemini: "gemini",
  perplexity: "perplexity",
  grok: "xai",
  google_ai_mode: "search_data",
};

export function providerForEngine(engineId: string): BudgetProvider | null {
  return ENGINE_PROVIDER[engineId] ?? null;
}

/** Providers whose API key is not set in this environment. Their engines cannot answer, so runs leave them out. */
export function unconfiguredProviders(env: Record<string, string | undefined> = process.env): Set<BudgetProvider> {
  const set = (k: string) => Boolean((env[k] ?? "").trim());
  // The search-data API also needs its endpoint, not just a key.
  return new Set(BUDGET_PROVIDERS.filter((p) => !set(PROVIDER_ENV_KEY[p]) || (p === "search_data" && !set("GOOGLE_AI_MODE_API_URL"))));
}

export function engineForProvider(provider: BudgetProvider): string {
  return Object.keys(ENGINE_PROVIDER).find((e) => ENGINE_PROVIDER[e] === provider) as string;
}

export type ProviderBudget = {
  prepaidUsd: number;
  /** ISO time the prepaid amount was topped up; spend is counted from here. */
  since: string;
  /** Warn when the remaining budget falls to this share of the prepaid amount. */
  lowAlertPct: number;
  /** Refuse calls to this provider once the budget is used up. */
  hardStop: boolean;
};

export type BudgetMap = Partial<Record<BudgetProvider, ProviderBudget>>;
export const DEFAULT_LOW_ALERT_PCT = 20;
export const MAX_PREPAID_USD = 1_000_000;

export type BudgetState = "untracked" | "ok" | "low" | "exhausted";
export type BudgetStatus = { state: BudgetState; remainingUsd: number; spentUsd: number; pctRemaining: number };

/** Parses the stored JSON defensively; anything malformed is dropped. */
export function parseBudgets(value: unknown): BudgetMap {
  const out: BudgetMap = {};
  if (!value || typeof value !== "object") return out;
  for (const p of BUDGET_PROVIDERS) {
    const raw = (value as Record<string, unknown>)[p] as Record<string, unknown> | undefined;
    if (!raw || typeof raw !== "object") continue;
    const prepaid = Number(raw.prepaid_usd);
    const since = typeof raw.since === "string" && !Number.isNaN(Date.parse(raw.since)) ? new Date(raw.since).toISOString() : null;
    if (!Number.isFinite(prepaid) || prepaid <= 0 || !since) continue;
    const low = Number(raw.low_alert_pct);
    out[p] = {
      prepaidUsd: prepaid,
      since,
      lowAlertPct: Number.isFinite(low) && low >= 0 && low <= 100 ? low : DEFAULT_LOW_ALERT_PCT,
      hardStop: raw.hard_stop === true,
    };
  }
  return out;
}

export function serializeBudgets(map: BudgetMap): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const p of BUDGET_PROVIDERS) {
    const b = map[p];
    if (b) out[p] = { prepaid_usd: b.prepaidUsd, since: b.since, low_alert_pct: b.lowAlertPct, hard_stop: b.hardStop };
  }
  return out;
}

/** Pure: budget state from what was topped up and what has been spent since. */
export function budgetStatus(budget: ProviderBudget | undefined, spentUsd: number): BudgetStatus {
  const spent = Math.max(0, Number.isFinite(spentUsd) ? spentUsd : 0);
  if (!budget) return { state: "untracked", remainingUsd: 0, spentUsd: spent, pctRemaining: 100 };
  const remaining = budget.prepaidUsd - spent;
  const pct = Math.max(0, (remaining / budget.prepaidUsd) * 100);
  const state: BudgetState = remaining <= 0 ? "exhausted" : pct <= budget.lowAlertPct ? "low" : "ok";
  return { state, remainingUsd: remaining, spentUsd: spent, pctRemaining: pct };
}

export type BudgetSummary = Record<BudgetProvider, { budget: ProviderBudget | undefined; status: BudgetStatus }>;

/** Pure: providers whose calls must be refused (exhausted budget with hard stop on). */
export function blockedProviders(summary: BudgetSummary): Set<BudgetProvider> {
  const out = new Set<BudgetProvider>();
  for (const p of BUDGET_PROVIDERS) {
    const s = summary[p];
    if (s.budget?.hardStop && s.status.state === "exhausted") out.add(p);
  }
  return out;
}

/** Pure: keeps only the engines whose provider is not blocked. Unknown engines pass through. */
export function allowedEngines<T extends string>(engines: T[], blocked: Set<BudgetProvider>): T[] {
  return engines.filter((e) => {
    const p = providerForEngine(e);
    return !p || !blocked.has(p);
  });
}

export function blockedEngineIds(blocked: Set<BudgetProvider>): string[] {
  return [...blocked].map(engineForProvider);
}

export async function readBudgets(db: SupabaseClient): Promise<BudgetMap> {
  const { data } = await db.from("app_settings").select("value").eq("key", "provider_budgets").maybeSingle();
  return parseBudgets(data?.value);
}

type SpendRow = { engine_id: string; cost_usd: number | string | null };

/** Cost since `since` for one provider's engine (one RPC per provider that has a budget). */
async function spentSince(db: SupabaseClient, provider: BudgetProvider, since: string): Promise<number> {
  const { data, error } = await db.rpc("provider_spend", { p_from: since });
  if (error) {
    console.error("provider_spend (budget) failed:", error.message);
    return 0;
  }
  const engine = engineForProvider(provider);
  return ((data ?? []) as SpendRow[]).filter((r) => r.engine_id === engine).reduce((s, r) => s + Number(r.cost_usd ?? 0), 0);
}

export async function readBudgetSummary(db: SupabaseClient): Promise<BudgetSummary> {
  const budgets = await readBudgets(db);
  const entries = await Promise.all(
    BUDGET_PROVIDERS.map(async (p) => {
      const budget = budgets[p];
      const spent = budget ? await spentSince(db, p, budget.since) : 0;
      return [p, { budget, status: budgetStatus(budget, spent) }] as const;
    }),
  );
  return Object.fromEntries(entries) as BudgetSummary;
}

// ---------------------------------------------------------------------------
// Enforcement helper used by the run engine. Cached briefly so a run's loop
// does not recompute five spend queries per batch.
// ---------------------------------------------------------------------------
const CACHE_MS = 30_000;
let cache: { at: number; blocked: Set<BudgetProvider> } | null = null;

export function resetBudgetCache() {
  cache = null;
}

/** Providers currently blocked by an exhausted prepaid budget. Fails open on any error. */
export async function readBlockedProviders(db: SupabaseClient, now = Date.now()): Promise<Set<BudgetProvider>> {
  if (cache && now - cache.at < CACHE_MS) return cache.blocked;
  try {
    const summary = await readBudgetSummary(db);
    const blocked = blockedProviders(summary);
    cache = { at: now, blocked };
    await notifyBudgetStates(db, summary).catch((e) => console.error("budget alert failed:", e instanceof Error ? e.message : e));
    return blocked;
  } catch (e) {
    console.error("readBlockedProviders failed:", e instanceof Error ? e.message : e);
    return new Set();
  }
}

/** Customer-safe wording: never names a provider or a budget. */
export const ENGINE_UNAVAILABLE_MESSAGE = "This engine is temporarily unavailable, so its answers were skipped. Nothing was charged for them.";

// ---------------------------------------------------------------------------
// Alerts: one email per state change into low or exhausted (state kept in
// app_settings key 'provider_health', field `alerted`).
// ---------------------------------------------------------------------------
export function alertsToSend(prev: Partial<Record<BudgetProvider, BudgetState>>, summary: BudgetSummary): BudgetProvider[] {
  return BUDGET_PROVIDERS.filter((p) => {
    const now = summary[p].status.state;
    if (now !== "low" && now !== "exhausted") return false;
    const before = prev[p] ?? "ok";
    return before !== now && !(before === "exhausted" && now === "low");
  });
}

export async function notifyBudgetStates(db: SupabaseClient, summary: BudgetSummary) {
  const { data } = await db.from("app_settings").select("value").eq("key", "provider_health").maybeSingle();
  const value = (data?.value ?? {}) as { alerted?: Partial<Record<BudgetProvider, BudgetState>> } & Record<string, unknown>;
  const prev = value.alerted ?? {};
  const toSend = alertsToSend(prev, summary);
  const next: Partial<Record<BudgetProvider, BudgetState>> = {};
  for (const p of BUDGET_PROVIDERS) next[p] = summary[p].status.state;
  const changed = BUDGET_PROVIDERS.some((p) => (prev[p] ?? "untracked") !== next[p]);
  if (!changed) return;

  const to = staffNotifyAddress();
  if (to && toSend.length > 0) {
    const usd = (n: number) => `$${n.toFixed(2)}`;
    await sendBranded({
      to,
      subject: toSend.some((p) => summary[p].status.state === "exhausted") ? "Provider budget used up" : "Provider budget running low",
      heading: "Provider prepaid budget",
      paragraphs: ["Top up the provider account, then record the new amount in the admin panel so runs are not blocked."],
      facts: toSend.map((p) => ({
        label: PROVIDER_LABEL[p],
        value: `${summary[p].status.state === "exhausted" ? "used up" : "low"}: ${usd(Math.max(0, summary[p].status.remainingUsd))} left of ${usd(summary[p].budget?.prepaidUsd ?? 0)}`,
      })),
      cta: { label: "Open provider budgets", href: `${SITE_URL}${ADMIN_BASE}/spend` },
    }).catch(() => null);
  }
  await db.from("app_settings").upsert({ key: "provider_health", value: { ...value, alerted: next }, updated_at: new Date().toISOString() }, { onConflict: "key" });
}

// ---------------------------------------------------------------------------
// Admin "provider health" view model
// ---------------------------------------------------------------------------
export type HealthPill = "not_configured" | "exhausted" | "low" | "test_failed" | "ok";

/** Pure: one status for the card, worst first. An untracked budget does not make a provider unhealthy. */
export function healthPill(configured: boolean, state: BudgetState, lastTestOk: boolean | null): HealthPill {
  if (!configured) return "not_configured";
  if (state === "exhausted") return "exhausted";
  if (state === "low") return "low";
  if (lastTestOk === false) return "test_failed";
  return "ok";
}

export type ProviderHealth = {
  provider: BudgetProvider;
  label: string;
  configured: boolean;
  budget: ProviderBudget | undefined;
  status: BudgetStatus;
  monthSpendUsd: number;
  lastTest: { at: string; ok: boolean; lastOkAt: string | null } | null;
  pill: HealthPill;
};

export async function readProviderHealth(db: SupabaseClient, now = new Date()): Promise<ProviderHealth[]> {
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const [summary, { data: health }, { data: month }] = await Promise.all([
    readBudgetSummary(db),
    db.from("app_settings").select("value").eq("key", "provider_health").maybeSingle(),
    db.rpc("provider_spend", { p_from: monthStart }),
  ]);
  const tests = ((health?.value ?? {}) as { tests?: Record<string, { at?: string; ok?: boolean; last_ok_at?: string }> }).tests ?? {};
  const monthRows = (month ?? []) as SpendRow[];
  return BUDGET_PROVIDERS.map((provider) => {
    const configured = Boolean(process.env[PROVIDER_ENV_KEY[provider]]);
    const t = tests[provider];
    const lastTest = t?.at ? { at: t.at, ok: t.ok === true, lastOkAt: t.last_ok_at ?? null } : null;
    const engine = engineForProvider(provider);
    const monthSpendUsd = monthRows.filter((r) => r.engine_id === engine).reduce((s, r) => s + Number(r.cost_usd ?? 0), 0);
    const { budget, status } = summary[provider];
    return { provider, label: PROVIDER_LABEL[provider], configured, budget, status, monthSpendUsd, lastTest, pill: healthPill(configured, status.state, lastTest ? lastTest.ok : null) };
  });
}

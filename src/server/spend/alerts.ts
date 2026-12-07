import type { SupabaseClient } from "@supabase/supabase-js";
import { sendBranded, staffNotifyAddress } from "@/server/email/send";
import { SITE_URL } from "@/config/site";
import { ADMIN_BASE } from "@/server/staff/admin-path";
import { spendPercent } from "@/lib/billing/commercials";
import { readSpendState } from "@/lib/spend/guard";

/**
 * One staff email the first time each of 50%, 80% and 100% of the monthly provider-spend
 * cap is crossed in a calendar month. State lives in app_settings key 'spend_alerts'
 * ({ month: "YYYY-MM", sent: [50, 80] }) and resets on its own when the month changes.
 */
export const ALERT_THRESHOLDS = [50, 80, 100] as const;
export type SpendAlertsState = { month: string; sent: number[] };

export function monthKey(now = new Date()): string {
  return now.toISOString().slice(0, 7);
}

/** Pure: thresholds now crossed that were not yet sent this month, lowest first. */
export function newThresholds(pct: number, state: SpendAlertsState | null, month: string): number[] {
  const already = state && state.month === month ? state.sent : [];
  return ALERT_THRESHOLDS.filter((t) => pct >= t && !already.includes(t));
}

const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const COPY: Record<number, { subject: string; lead: string }> = {
  50: { subject: "Provider spend passed 50% of the monthly cap", lead: "Provider spend is at half of this month's cap." },
  80: { subject: "Provider spend passed 80% of the monthly cap", lead: "Provider spend is close to this month's cap. At 90% only the cheaper run types stay available." },
  100: { subject: "Provider spend cap reached: new runs are paused", lead: "The monthly cap is used up, so new runs are paused for every customer until it is raised or the month ends." },
};

/**
 * Sends the alert for any newly crossed threshold. Best effort: it never throws and never
 * blocks a run. When one check crosses several thresholds at once (for example 40% to 85%)
 * a single email is sent for the highest, and all of them are marked as sent.
 * Returns the thresholds it marked as sent.
 */
export async function maybeSendSpendAlerts(db: SupabaseClient, now = new Date()): Promise<number[]> {
  try {
    const spend = await readSpendState(db);
    const { data } = await db.from("app_settings").select("value").eq("key", "spend_alerts").maybeSingle();
    if (spend.monthlyCapUsd <= 0) return [];
    const month = monthKey(now);
    const prev = (data?.value ?? null) as SpendAlertsState | null;
    const crossed = newThresholds(spendPercent(spend.spentUsd, spend.monthlyCapUsd), prev, month);
    if (crossed.length === 0) return [];

    // Record first so a second worker finishing at the same moment does not send it again.
    const sent = [...new Set([...(prev && prev.month === month ? prev.sent : []), ...crossed])].sort((a, b) => a - b);
    const { error } = await db.from("app_settings").upsert({ key: "spend_alerts", value: { month, sent }, updated_at: new Date().toISOString() }, { onConflict: "key" });
    if (error) return [];

    const to = staffNotifyAddress();
    const top = crossed[crossed.length - 1];
    if (to) {
      await sendBranded({
        to,
        subject: COPY[top].subject,
        heading: "Monthly provider spend",
        paragraphs: [COPY[top].lead],
        facts: [
          { label: "Spent this month", value: usd(spend.spentUsd) },
          { label: "Monthly cap", value: usd(spend.monthlyCapUsd) },
          { label: "Used", value: `${Math.round(spendPercent(spend.spentUsd, spend.monthlyCapUsd))}%` },
        ],
        cta: { label: "Open spend", href: `${SITE_URL}${ADMIN_BASE}/spend` },
      }).catch(() => null);
    }
    return crossed;
  } catch (err) {
    console.error("spend alerts failed:", err instanceof Error ? err.message : err);
    return [];
  }
}

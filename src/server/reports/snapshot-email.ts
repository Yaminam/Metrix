import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { emailConfigured, sendBranded } from "@/server/email/send";
import { SITE_URL } from "@/config/site";
import { reportsAllowed } from "@/lib/reports/plan-gate";
import { loadBranding } from "@/lib/reports/branding";
import { ensureSnapshotShareToken } from "./share-access";
import { buildMonthlySnapshot, monthBounds, type SnapshotData } from "@/lib/reports/snapshot";
import { MAX_SNAPSHOT_RECIPIENTS } from "@/lib/reports/recipients";

export { cleanRecipients, MAX_SNAPSHOT_RECIPIENTS } from "@/lib/reports/recipients";

/**
 * Monthly snapshot email (P2). On the first daily cron of a month, each brand that turned it on gets the
 * previous month frozen as a snapshot and its no-login link emailed to its recipients. Paid plans only.
 * A brand is marked for the month only after a successful send, so a failure is retried the next day.
 */

/** The month to report on at `now`: the previous calendar month (UTC). */
export function previousMonth(now: Date): { year: number; month0: number; start: string } {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const year = d.getUTCFullYear();
  const month0 = d.getUTCMonth();
  return { year, month0, start: monthBounds(year, month0).start };
}

export function snapshotEmailLines(d: SnapshotData): { label: string; value: string }[] {
  const v = d.visibility;
  return [
    { label: "Visibility", value: v.current === null ? "-" : `${v.current}% of AI answers` },
    { label: "Change vs previous month", value: v.delta === null ? "-" : `${v.delta > 0 ? "+" : ""}${v.delta} points` },
    { label: "Actions shipped", value: `${d.actions.shipped.length} (${d.actions.improved} with a measured improvement)` },
  ];
}

export async function sendMonthlySnapshotEmails(db: SupabaseClient, now = new Date()): Promise<{ sent: number; skipped: boolean }> {
  if (!emailConfigured()) return { sent: 0, skipped: true };
  const period = previousMonth(now);
  const { data: projects } = await db
    .from("projects")
    .select("id, org_id, brand_name, snapshot_recipients, last_snapshot_email_period")
    .eq("snapshot_email_enabled", true)
    .limit(500);

  let sent = 0;
  for (const p of projects ?? []) {
    const recipients = ((p.snapshot_recipients as string[] | null) ?? []).slice(0, MAX_SNAPSHOT_RECIPIENTS);
    const last = p.last_snapshot_email_period as string | null;
    if (recipients.length === 0 || (last && last >= period.start)) continue;
    try {
      const { data: org } = await db.from("orgs").select("plan, suspended_at").eq("id", p.org_id).maybeSingle();
      if (!org || org.suspended_at || !reportsAllowed(org.plan as string)) continue;

      const data = await buildMonthlySnapshot(db, { id: p.id as string, brand_name: p.brand_name as string }, period.year, period.month0);
      const { end } = monthBounds(period.year, period.month0);
      const { data: saved, error } = await db
        .from("report_snapshots")
        .upsert({ org_id: p.org_id, project_id: p.id, period_start: period.start, period_end: end, data, created_at: now.toISOString() }, { onConflict: "project_id,period_start" })
        .select("id")
        .single();
      if (error || !saved) throw new Error(error?.message ?? "snapshot not saved");
      const token = await ensureSnapshotShareToken(db, saved.id as string, now);
      if (!token) throw new Error("share token not created");

      const branding = await loadBranding(db, p.org_id as string);
      const from = branding.displayName ? ` from ${branding.displayName}` : "";
      const res = await sendBranded({
        to: recipients,
        subject: `${p.brand_name}: AI visibility report for ${data.period.label}`,
        preheader: `Your monthly AI visibility report${from}.`,
        heading: `${p.brand_name}: ${data.period.label}`,
        paragraphs: [
          `Here is the AI visibility report for ${data.period.label}${from}. It shows how often AI assistants mention ${p.brand_name}, how that changed, and what the work shipped this month achieved.`,
        ],
        facts: snapshotEmailLines(data),
        cta: { label: "Open the report", href: `${SITE_URL}/reports/snapshot/${token}` },
        footnote: "The link works for 90 days without logging in. Anyone you forward it to can open it.",
      });
      if (!res.ok) continue;
      await db.from("projects").update({ last_snapshot_email_period: period.start }).eq("id", p.id);
      sent++;
    } catch (err) {
      console.error(`monthly snapshot email for brand ${p.id} failed:`, err instanceof Error ? err.message : err);
    }
  }
  return { sent, skipped: false };
}

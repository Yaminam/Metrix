import { NextResponse } from "next/server";
import { verifyBearerSecret } from "@/server/security/verify-bearer";
import * as Sentry from "@sentry/nextjs";
import { createServiceClient } from "@/server/supabase/service";
import { reconcileAllSubscriptions } from "@/server/billing/subscription";
import { sendPendingReminders } from "@/server/billing/reminders";
import { sendTrialEmails } from "@/server/billing/trial-emails";
import { maybeSendSpendAlerts } from "@/server/spend/alerts";
import { processActionMeasurements } from "@/server/action-items/measure";
import { sendMonthlySnapshotEmails } from "@/server/reports/snapshot-email";
import { syncDueGscConnections } from "@/server/gsc/oauth";

// Daily entry point: housekeeping (subscription lapses, payment reminders, trial emails), then the
// re-measures of shipped actions (src/server/action-items/measure.ts), then the monthly snapshot emails
// (src/server/reports/snapshot-email.ts), then the weekly Search Console re-sync for connected brands
// (src/server/gsc/oauth.ts). Checks are never run automatically: customers start every run. Point a cron job here
// (e.g. `curl -X POST https://.../api/cron/run-checks -H "Authorization: Bearer $CRON_SECRET"`),
// whether that's Supabase pg_cron calling out, a system crontab entry, or a platform trigger.
// The route path is kept so an existing scheduler entry keeps working.
export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!verifyBearerSecret(request.headers.get("authorization"), secret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createServiceClient();
  // Record the run so /admin can show real last-run status.
  const { data: run } = await supabase.from("cron_runs").insert({}).select("id").single();

  try {
    const subscriptions = await reconcileAllSubscriptions();
    const reminders = await sendPendingReminders();
    const trialEmails = await sendTrialEmails();
    await maybeSendSpendAlerts(supabase); // safety net: covers spend that crossed a threshold outside a run
    const proof = await processActionMeasurements(supabase);
    const snapshotEmails = await sendMonthlySnapshotEmails(supabase);
    const gsc = await syncDueGscConnections(supabase);

    const payload = { ranAt: new Date().toISOString(), subscriptions, reminders, trialEmails, proof, snapshotEmails, gsc };
    if (run?.id) {
      await supabase
        .from("cron_runs")
        .update({ finished_at: new Date().toISOString(), ok: true, summary: { reminders, trialEmails, proof, snapshotEmails, gsc } })
        .eq("id", run.id);
    }
    return NextResponse.json(payload);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("daily housekeeping failed:", message);
    Sentry.captureException(err);
    if (run?.id) await supabase.from("cron_runs").update({ finished_at: new Date().toISOString(), ok: false, error: message.slice(0, 500) }).eq("id", run.id);
    return NextResponse.json({ error: "Daily housekeeping failed" }, { status: 500 });
  }
}

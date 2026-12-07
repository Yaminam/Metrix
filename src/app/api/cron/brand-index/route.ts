import { NextResponse } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { verifyBearerSecret } from "@/server/security/verify-bearer";
import { createServiceClient } from "@/server/supabase/service";
import { IndexSpendError, monthKey, processRunBatch, scoreNicheMonth, startRun } from "@/server/brand-index/runner";
import { brandIndexTick } from "@/server/brand-index/schedule";

// Brand Index runs (src/server/brand-index/runner.ts). Same secret as the daily cron.
//
// Scheduled: a server cron sends {"action":"tick"} every 10 minutes (deploy/README.md). Each tick does one batch
// of whichever run is due and scores the month when a run finishes (src/server/brand-index/schedule.ts).
//
// By hand, one batch per call: call "run" until `remaining` is 0, then once with "score":
//
//   curl -X POST .../api/cron/brand-index -H "Authorization: Bearer $CRON_SECRET" \
//     -d '{"action":"run","nicheId":"crm-software-in","month":"2026-10","runNo":1}'
//   curl -X POST .../api/cron/brand-index -H "Authorization: Bearer $CRON_SECRET" \
//     -d '{"action":"score","nicheId":"crm-software-in","month":"2026-10"}'
export const maxDuration = 300;

export async function POST(request: Request) {
  if (!verifyBearerSecret(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as { action?: string; nicheId?: string; month?: string; runNo?: number; maxAnswers?: number } | null;
  if (body?.action === "tick") {
    try {
      return NextResponse.json(await brandIndexTick(createServiceClient()));
    } catch (err) {
      console.error("brand index tick failed:", err instanceof Error ? err.message : err);
      Sentry.captureException(err);
      return NextResponse.json({ error: "Brand Index tick failed" }, { status: 500 });
    }
  }
  const nicheId = typeof body?.nicheId === "string" ? body.nicheId : "";
  const month = monthKey(typeof body?.month === "string" && /^\d{4}-\d{2}$/.test(body.month) ? body.month : new Date());
  if (!nicheId) return NextResponse.json({ error: "nicheId is required" }, { status: 400 });

  const db = createServiceClient();
  try {
    if (body?.action === "score") return NextResponse.json(await scoreNicheMonth(db, nicheId, month));
    if (body?.action !== "run") return NextResponse.json({ error: 'action must be "tick", "run" or "score"' }, { status: 400 });

    const runNo = body.runNo === 2 ? 2 : 1;
    const maxAnswers = Math.min(Math.max(Number(body.maxAnswers) || 25, 1), 50);
    const run = await startRun(db, nicheId, month, runNo);
    return NextResponse.json(await processRunBatch(db, run.id, { maxAnswers }));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (err instanceof IndexSpendError) return NextResponse.json({ error: message, stopped: "spend" }, { status: 429 });
    console.error("brand index failed:", message);
    Sentry.captureException(err);
    return NextResponse.json({ error: message.slice(0, 300) }, { status: 500 });
  }
}

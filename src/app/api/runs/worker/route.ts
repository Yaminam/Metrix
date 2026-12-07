import { verifyBearerSecret } from "@/server/security/verify-bearer";
import { NextResponse } from "next/server";
import { processRun } from "@/server/runs/process";
import { sweepStaleRuns } from "@/server/runs/sweep";
import { kickWorker } from "@/server/runs/kick";

export const dynamic = "force-dynamic";

/** How long one worker request keeps processing before it hands over to a new request. */
const WORKER_BUDGET_MS = 240_000;

function authorised(header: string | null): boolean {
  return verifyBearerSecret(header, process.env.CRON_SECRET);
}

// Continues a customer-started run. Called by the app itself right after a run is
// created and again whenever a slice ends with work left. Nothing calls it on a timer.
export async function POST(request: Request) {
  if (!authorised(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let runId: unknown;
  try {
    runId = ((await request.json()) as { runId?: unknown }).runId;
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  if (typeof runId !== "string" || !/^[0-9a-f-]{36}$/i.test(runId)) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  try {
    // Recover jobs whose worker died before doing this run's work.
    const sweep = await sweepStaleRuns();
    for (const id of sweep.resume) if (id !== runId) void kickWorker(id);
    const result = await processRun(runId, { budgetMs: WORKER_BUDGET_MS });
    return NextResponse.json({ ok: true, ...result, requeued: sweep.requeued });
  } catch (err) {
    console.error("run worker failed:", err);
    return NextResponse.json({ error: "Worker failed" }, { status: 500 });
  }
}

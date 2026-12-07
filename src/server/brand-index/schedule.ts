import type { SupabaseClient } from "@supabase/supabase-js";
import { ADMIN_BASE } from "@/server/staff/admin-path";
import { sendBranded, staffNotifyAddress } from "@/server/email/send";
import { SITE_URL } from "@/config/site";
import { marketLabel, monthLabel } from "./data";
import { IndexSpendError, monthKey, processRunBatch, scoreNicheMonth, startRun, type RunnerDeps } from "./runner";

// Automatic Brand Index runs. A server cron calls POST /api/cron/brand-index {"action":"tick"} every 10 minutes;
// each tick does at most ONE batch of answers, for the first niche with a run that is due:
//   run 1 from the 1st of the month, run 2 from the 15th (UTC).
// When a run finishes, the month is scored (in review) and staff get an email. A month staff already published
// gets no more runs. Ticks must not overlap: keep the cron interval above the route's 5-minute limit.

export const RUN_2_FROM_DAY = 15;
export const TICK_BATCH = 25;
/** A run whose last batch failed completely waits this long before the next try. */
export const FAILED_RETRY_HOURS = 6;

type NicheRow = { id: string; name: string; market: string; status: string; question_version: number };
type RunRow = { id: string; niche_id: string; run_no: number; status: string; finished_at: string | null };

/** Runs that should exist by this day of the month. */
export function dueRuns(dayOfMonth: number): (1 | 2)[] {
  return dayOfMonth >= RUN_2_FROM_DAY ? [1, 2] : [1];
}

/**
 * Pure choice of the next run to work on: niches in id order, run 1 before run 2. Skips niches without approved
 * questions or paused, months already published, finished runs, runs that failed recently, and niches in `skip`.
 */
export function nextWork(
  niches: NicheRow[],
  runs: RunRow[],
  publishedNiches: Set<string>,
  now: Date,
  skip: Set<string> = new Set(),
): { nicheId: string; runNo: 1 | 2 } | null {
  const retryAfter = now.getTime() - FAILED_RETRY_HOURS * 3600_000;
  for (const n of [...niches].sort((a, b) => a.id.localeCompare(b.id))) {
    if (n.question_version < 1 || n.status === "paused" || n.status === "needs_questions") continue;
    if (publishedNiches.has(n.id) || skip.has(n.id)) continue;
    for (const runNo of dueRuns(now.getUTCDate())) {
      const run = runs.find((r) => r.niche_id === n.id && r.run_no === runNo);
      if (run?.status === "done") continue;
      if (run?.status === "failed" && run.finished_at && new Date(run.finished_at).getTime() > retryAfter) continue;
      return { nicheId: n.id, runNo };
    }
  }
  return null;
}

export type TickResult =
  | { state: "idle" }
  | { state: "worked"; nicheId: string; runNo: number; done: number; total: number; status: string; scored: boolean }
  | { state: "spend"; reason: string };

export async function brandIndexTick(db: SupabaseClient, now = new Date(), deps: RunnerDeps = {}): Promise<TickResult> {
  const month = monthKey(now);
  const [{ data: niches }, { data: runs }, { data: months }] = await Promise.all([
    db.from("index_niches").select("id, name, market, status, question_version"),
    db.from("index_runs").select("id, niche_id, run_no, status, finished_at").eq("month", month),
    db.from("index_months").select("niche_id, status").eq("month", month),
  ]);
  const published = new Set((months ?? []).filter((m) => m.status === "published").map((m) => m.niche_id));
  const skip = new Set<string>();

  // A niche at its own spend cap is skipped and the next one tried; a global limit ends the tick.
  for (;;) {
    const work = nextWork((niches ?? []) as NicheRow[], (runs ?? []) as RunRow[], published, now, skip);
    if (!work) return { state: "idle" };
    const niche = (niches ?? []).find((n) => n.id === work.nicheId) as NicheRow;
    try {
      const run = await startRun(db, work.nicheId, month, work.runNo);
      if (niche.status !== "running") await db.from("index_niches").update({ status: "running", updated_at: now.toISOString() }).eq("id", niche.id);
      const res = await processRunBatch(db, run.id, { maxAnswers: TICK_BATCH }, deps);
      let scored = false;
      if (res.status === "done") {
        await scoreNicheMonth(db, work.nicheId, month);
        scored = true;
        await notifyStaff(niche, month, work.runNo, res.total, res.costUsd);
      }
      return { state: "worked", nicheId: work.nicheId, runNo: work.runNo, done: res.done, total: res.total, status: res.status, scored };
    } catch (err) {
      if (err instanceof IndexSpendError && err.scope === "niche") {
        skip.add(work.nicheId);
        continue;
      }
      if (err instanceof IndexSpendError) return { state: "spend", reason: err.message };
      throw err;
    }
  }
}

async function notifyStaff(niche: NicheRow, month: string, runNo: number, answers: number, costUsd: number) {
  const to = staffNotifyAddress();
  if (!to) return;
  const name = `${niche.name} · ${marketLabel(niche.market)}`;
  try {
    await sendBranded({
      to,
      subject: `Brand Index: ${name}, ${monthLabel(month)} run ${runNo} ready for review`,
      heading: `${name}: run ${runNo} of 2 is done`,
      paragraphs: [
        runNo === 1
          ? "The month is scored on the first run and waiting in review. Run 2 starts on the 15th; you can review now or wait for it."
          : "Both runs are in and the month is scored. Check the flagged names, then publish it.",
      ],
      facts: [
        { label: "Month", value: monthLabel(month) },
        { label: "Answers this run", value: String(answers) },
        { label: "AI cost this run", value: `$${costUsd.toFixed(2)}` },
      ],
      cta: { label: "Review in the control panel", href: `${SITE_URL}${ADMIN_BASE}/product/brand-index/${niche.id}` },
    });
  } catch (e) {
    console.error("brand index staff email failed:", e instanceof Error ? e.message : e);
  }
}

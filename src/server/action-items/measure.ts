import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { selectInChunks } from "@/lib/supabase/in-chunks";
import { BASE_ENGINES } from "@/lib/runs/plan";
import { createRun, type RunDeps } from "@/server/runs/create";
import { startProcessing } from "@/server/runs/start";
import { buildBrief, type BriefAnswer, type BriefItem } from "@/lib/action-items/brief";
import { BASELINE_WINDOW_DAYS, REMEASURE_OFFSETS, summarizeAnswers, type PromptMeasure } from "@/lib/action-items/rules";

/**
 * Proof for actions (Delta 4). When an action ships: a baseline from the last 30 days of stored answers
 * (no spend) and three re-measures at +7, +14 and +28 days. A re-measure is a Small run of the action's
 * prompts (ChatGPT and Perplexity, like every Small run), so the baseline only counts those engines too.
 * The daily cron starts due re-measures; a finished run completes its measurement right away.
 */

const DAY = 86_400_000;

function competitorMentioned(v: unknown): boolean {
  if (typeof v === "boolean") return v;
  if (v && typeof v === "object") return (v as { mentioned?: unknown }).mentioned === true;
  return false;
}

type LoadOpts = { promptIds: string[]; runId?: string; since?: string; engines?: readonly string[]; competitor?: string | null; withSources?: boolean };

/** The action prompts' stored answers, with brand and competitor mentions (and sources when asked). */
export async function loadAnswers(db: SupabaseClient, opts: LoadOpts): Promise<BriefAnswer[]> {
  if (opts.promptIds.length === 0) return [];
  let q = db.from("checks").select("id, prompt_id, engine_id, status, run_at, run_id").in("prompt_id", opts.promptIds).eq("status", "success");
  if (opts.runId) q = q.eq("run_id", opts.runId);
  if (opts.since) q = q.gte("run_at", opts.since);
  const { data: checks } = await q.limit(2000);
  const rows = (checks ?? []).filter((c) => !opts.engines || opts.engines.includes(c.engine_id as string));
  const ids = rows.map((c) => c.id as string);
  if (ids.length === 0) return [];

  const [results, sources] = await Promise.all([
    selectInChunks(ids, (chunk) => db.from("check_results").select("check_id, mentioned, competitor_mentions").in("check_id", chunk)),
    opts.withSources
      ? selectInChunks(ids, (chunk) => db.from("check_sources").select("check_id, domain, domain_type").in("check_id", chunk))
      : Promise.resolve([] as { check_id: string; domain: string; domain_type: string | null }[]),
  ]);
  const byCheck = new Map((results as { check_id: string; mentioned: boolean; competitor_mentions: Record<string, unknown> | null }[]).map((r) => [r.check_id, r]));
  const srcByCheck = new Map<string, { domain: string; type: string | null }[]>();
  for (const s of sources as { check_id: string; domain: string; domain_type: string | null }[]) {
    const list = srcByCheck.get(s.check_id) ?? [];
    list.push({ domain: s.domain, type: s.domain_type });
    srcByCheck.set(s.check_id, list);
  }

  const out: BriefAnswer[] = [];
  for (const c of rows) {
    const r = byCheck.get(c.id as string);
    if (!r) continue; // not analysed: says nothing either way
    const comp = opts.competitor ? r.competitor_mentions?.[opts.competitor] : undefined;
    out.push({
      promptId: c.prompt_id as string,
      brandMentioned: Boolean(r.mentioned),
      competitorMentioned: opts.competitor ? competitorMentioned(comp) : false,
      sources: srcByCheck.get(c.id as string) ?? [],
    });
  }
  return out;
}

export function measureOf(answers: BriefAnswer[], competitor: string | null): PromptMeasure {
  return summarizeAnswers(answers.map((a) => ({ promptId: a.promptId, mentioned: a.brandMentioned, competitorMentioned: competitor ? a.competitorMentioned : null })));
}

/** The engines a re-measure run will ask for this brand. */
async function remeasureEngines(db: SupabaseClient, projectId: string): Promise<string[]> {
  const { data } = await db.from("project_engines").select("engine_id").eq("project_id", projectId);
  const enabled = new Set((data ?? []).map((e) => e.engine_id as string));
  return BASE_ENGINES.filter((e) => enabled.has(e));
}

export async function buildActionBrief(
  db: SupabaseClient,
  a: { project_id: string; prompt_ids: string[]; competitor: string | null },
  now = new Date(),
): Promise<BriefItem[]> {
  const answers = await loadAnswers(db, {
    promptIds: a.prompt_ids,
    since: new Date(now.getTime() - BASELINE_WINDOW_DAYS * DAY).toISOString(),
    competitor: a.competitor,
    withSources: true,
  });
  const { data: prompts } = a.prompt_ids.length ? await db.from("prompts").select("id, text").in("id", a.prompt_ids) : { data: [] };
  const texts = new Map((prompts ?? []).map((p) => [p.id as string, p.text as string]));
  return buildBrief(answers, a.competitor, (id) => texts.get(id) ?? "your tracked prompt");
}

type ActionRow = { id: string; org_id: string; project_id: string; status: string; prompt_ids: string[]; competitor: string | null };

/** Records the baseline and queues the re-measures. Service role. Idempotent: does nothing if already started. */
export async function startActionProof(db: SupabaseClient, action: ActionRow, now = new Date()): Promise<void> {
  const { data: existing } = await db.from("action_measurements").select("id").eq("action_id", action.id).limit(1);
  if ((existing ?? []).length > 0) return;

  const engines = await remeasureEngines(db, action.project_id);
  const answers = await loadAnswers(db, {
    promptIds: action.prompt_ids,
    since: new Date(now.getTime() - BASELINE_WINDOW_DAYS * DAY).toISOString(),
    engines,
    competitor: action.competitor,
  });
  const baseline = measureOf(answers, action.competitor);
  const base = { action_id: action.id, project_id: action.project_id, org_id: action.org_id };
  const rows = [
    {
      ...base,
      kind: "baseline",
      offset_days: 0,
      due_at: now.toISOString(),
      status: "done",
      measured_at: now.toISOString(),
      result: baseline,
      note: baseline.answers === 0 ? "No answers for these prompts in the last 30 days, so the first re-measure is the reference." : null,
    },
    ...REMEASURE_OFFSETS.map((d) => ({ ...base, kind: "remeasure", offset_days: d, due_at: new Date(now.getTime() + d * DAY).toISOString(), status: "pending" })),
  ];
  const { error } = await db.from("action_measurements").insert(rows);
  if (error && error.code !== "23505") throw new Error(error.message);
}

/** When an action is reopened or dismissed, the re-measures that have not started are dropped. */
export async function cancelPendingProof(db: SupabaseClient, actionId: string): Promise<void> {
  await db.from("action_measurements").delete().eq("action_id", actionId).eq("status", "pending");
}

/** Completes the measurements waiting on a finished run. Best effort, never throws. */
export async function completeMeasurementsForRun(db: SupabaseClient, runId: string): Promise<void> {
  try {
    const { data: ms } = await db.from("action_measurements").select("id, action_id").eq("run_id", runId).eq("status", "running");
    if (!ms || ms.length === 0) return;
    const { data: run } = await db.from("runs").select("status").eq("id", runId).maybeSingle();
    for (const m of ms) {
      if (run?.status !== "done") {
        await db.from("action_measurements").update({ status: "skipped", note: "The re-measure run did not finish." }).eq("id", m.id);
        continue;
      }
      const { data: action } = await db.from("actions").select("prompt_ids, competitor").eq("id", m.action_id).maybeSingle();
      if (!action) continue;
      const answers = await loadAnswers(db, { promptIds: action.prompt_ids as string[], runId, competitor: action.competitor as string | null });
      await db
        .from("action_measurements")
        .update({ status: "done", measured_at: new Date().toISOString(), result: measureOf(answers, action.competitor as string | null) })
        .eq("id", m.id);
    }
  } catch (err) {
    console.error(`completeMeasurementsForRun ${runId} failed:`, err instanceof Error ? err.message : err);
  }
}

/** Refusals that clear up by themselves; the re-measure is tried again on the next daily tick. */
const RETRY_CODES = new Set(["run_in_progress", "cooldown", "daily_limit", "spend_paused", "engine_unavailable"]);
/** A re-measure that could not start for this long is given up. */
const GIVE_UP_MS = 7 * DAY;

export type ProofSummary = { started: number; completed: number; skipped: number; waiting: number };

/** Daily cron: finishes measurements whose run ended, then starts the re-measures that are due. Never throws. */
export async function processActionMeasurements(
  db: SupabaseClient,
  deps: RunDeps & { now?: Date; create?: typeof createRun; start?: (runId: string) => Promise<void> } = {},
): Promise<ProofSummary> {
  const now = deps.now ?? new Date();
  const create = deps.create ?? createRun;
  const start = deps.start ?? startProcessing;
  const summary: ProofSummary = { started: 0, completed: 0, skipped: 0, waiting: 0 };

  try {
    // 1. Running measurements whose run has ended (a safety net for the finalizeRun hook).
    const { data: running } = await db.from("action_measurements").select("run_id").eq("status", "running").limit(200);
    for (const runId of new Set((running ?? []).map((r) => r.run_id as string).filter(Boolean))) {
      const { data: run } = await db.from("runs").select("status").eq("id", runId).maybeSingle();
      if (run && run.status !== "queued" && run.status !== "running") {
        await completeMeasurementsForRun(db, runId);
        summary.completed++;
      }
    }

    // 2. Due re-measures.
    const { data: due } = await db
      .from("action_measurements")
      .select("id, action_id, due_at")
      .eq("status", "pending")
      .eq("kind", "remeasure")
      .order("due_at", { ascending: true })
      .limit(200);
    for (const m of due ?? []) {
      if (new Date(m.due_at as string).getTime() > now.getTime()) continue;
      const skip = async (note: string) => {
        await db.from("action_measurements").update({ status: "skipped", note }).eq("id", m.id);
        summary.skipped++;
      };
      const { data: action } = await db.from("actions").select("id, project_id, status, prompt_ids").eq("id", m.action_id).maybeSingle();
      if (!action || action.status !== "shipped") {
        await skip("The action is no longer marked shipped.");
        continue;
      }
      const promptIds = (action.prompt_ids as string[]) ?? [];
      if (promptIds.length === 0) {
        await skip("The action has no prompts to measure.");
        continue;
      }
      const res = await create(
        { projectId: action.project_id as string, userId: null, kind: "small", selectedPromptIds: promptIds, trigger: "remeasure" },
        { db, rls: db, env: deps.env },
      );
      if (res.ok) {
        await db.from("action_measurements").update({ status: "running", run_id: res.runId }).eq("id", m.id);
        await start(res.runId);
        summary.started++;
      } else if (RETRY_CODES.has(res.code) && now.getTime() - new Date(m.due_at as string).getTime() < GIVE_UP_MS) {
        summary.waiting++;
      } else {
        await skip(res.error);
      }
    }
  } catch (err) {
    console.error("processActionMeasurements failed:", err instanceof Error ? err.message : err);
  }
  return summary;
}

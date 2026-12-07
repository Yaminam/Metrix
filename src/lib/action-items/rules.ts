// Actions (Delta 3) and their proof (Delta 4): pure rules, free of server imports so the UI and tests can use them.

export const FIX_TYPES = ["get_listed", "page_change", "schema", "content", "other"] as const;
export type FixType = (typeof FIX_TYPES)[number];
export const FIX_TYPE_LABEL: Record<FixType, string> = {
  get_listed: "Get listed",
  page_change: "Page change",
  schema: "Structured data",
  content: "Content",
  other: "Other",
};

export const ACTION_STATUSES = ["todo", "doing", "shipped", "dismissed"] as const;
export type ActionStatus = (typeof ACTION_STATUSES)[number];
export const ACTION_STATUS_LABEL: Record<ActionStatus, string> = { todo: "To do", doing: "In progress", shipped: "Shipped", dismissed: "Dismissed" };

export const MAX_ACTION_PROMPTS = 10;
/** Days after shipping when the action's prompts are asked again. */
export const REMEASURE_OFFSETS = [7, 14, 28] as const;
/** Days of existing answers the baseline is taken from when an action ships. */
export const BASELINE_WINDOW_DAYS = 30;

export const isFixType = (v: unknown): v is FixType => typeof v === "string" && (FIX_TYPES as readonly string[]).includes(v);
export const isActionStatus = (v: unknown): v is ActionStatus => typeof v === "string" && (ACTION_STATUSES as readonly string[]).includes(v);

/** How the action's prompts did in a set of answers. Rates are % of answers, 1 decimal. */
export type PromptMeasure = {
  answers: number;
  mentionRate: number | null;
  competitorRate: number | null;
  perPrompt: Record<string, { answers: number; mentionRate: number }>;
};

type AnswerRow = { promptId: string; mentioned: boolean; competitorMentioned: boolean | null };

const pct = (n: number, d: number) => Math.round((n / d) * 1000) / 10;

export function summarizeAnswers(rows: AnswerRow[]): PromptMeasure {
  const perPrompt: Record<string, { answers: number; hits: number }> = {};
  let hits = 0;
  let compHits = 0;
  let compKnown = 0;
  for (const r of rows) {
    const p = (perPrompt[r.promptId] ??= { answers: 0, hits: 0 });
    p.answers++;
    if (r.mentioned) {
      p.hits++;
      hits++;
    }
    if (r.competitorMentioned !== null) {
      compKnown++;
      if (r.competitorMentioned) compHits++;
    }
  }
  return {
    answers: rows.length,
    mentionRate: rows.length ? pct(hits, rows.length) : null,
    competitorRate: compKnown ? pct(compHits, compKnown) : null,
    perPrompt: Object.fromEntries(Object.entries(perPrompt).map(([id, p]) => [id, { answers: p.answers, mentionRate: pct(p.hits, p.answers) }])),
  };
}

export type MeasurementLike = { kind: "baseline" | "remeasure"; offset_days: number; status: string; result: PromptMeasure | null };

/**
 * The reference the re-measures are compared with: the baseline when it had answers, otherwise the first
 * finished re-measure (an action on prompts that had never been asked has nothing earlier to compare with).
 */
export function referenceMeasure(ms: MeasurementLike[]): { offset: number; measure: PromptMeasure } | null {
  const done = ms.filter((m) => m.status === "done" && m.result && m.result.answers > 0).sort((a, b) => a.offset_days - b.offset_days);
  const base = done.find((m) => m.kind === "baseline");
  const ref = base ?? done[0];
  return ref ? { offset: ref.offset_days, measure: ref.result! } : null;
}

/** Before/after for the action: the latest finished re-measure against the reference, in points. */
export function actionDelta(ms: MeasurementLike[]): { before: number; after: number; delta: number; afterDays: number } | null {
  const ref = referenceMeasure(ms);
  if (!ref || ref.measure.mentionRate === null) return null;
  const later = ms
    .filter((m) => m.kind === "remeasure" && m.status === "done" && m.result && m.result.answers > 0 && m.offset_days > (ref.offset ?? -1))
    .sort((a, b) => b.offset_days - a.offset_days)[0];
  if (!later || later.result!.mentionRate === null) return null;
  const before = ref.measure.mentionRate;
  const after = later.result!.mentionRate;
  return { before, after, delta: Math.round((after - before) * 10) / 10, afterDays: later.offset_days };
}

export function defaultActionTitle(promptText: string, competitor: string | null): string {
  const q = promptText.length > 90 ? `${promptText.slice(0, 87)}…` : promptText;
  return competitor ? `Close the gap with ${competitor} on "${q}"` : `Get mentioned for "${q}"`;
}

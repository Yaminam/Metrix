import type { SupabaseClient } from "@supabase/supabase-js";
import { ENGINE_META, ENGINE_ORDER } from "@/config/engines";
import { INTENT_LABELS, PROMPT_INTENTS, type PromptIntent } from "@/lib/prompts/labels";
import { pct } from "./insight-filters";

// Topic-by-tag matrix: rows are the project's topics, columns are engines, personas
// or intents, and each cell is the share of answers that mentioned the own brand.

export const MATRIX_MODES = ["engine", "persona", "intent"] as const;
export type MatrixMode = (typeof MATRIX_MODES)[number];

export const MATRIX_MODE_LABEL: Record<MatrixMode, string> = { engine: "Engines", persona: "Personas", intent: "Intents" };

/** Unknown input falls back to engines. */
export function parseMatrixMode(value: string | undefined): MatrixMode {
  return (MATRIX_MODES as readonly string[]).includes(value ?? "") ? (value as MatrixMode) : "engine";
}

/** One row of public.metrics_prompt_visibility. Counts arrive as numbers or numeric strings. */
export type PromptVisibilityRaw = {
  prompt_id: string;
  engine_id: string;
  total_answers: number | string;
  answers_mentioned: number | string;
};

export type MatrixPrompt = { id: string; topicId: string | null; persona: string | null; intent: string | null };
export type MatrixTopic = { id: string; name: string };

export type MatrixCell = { total: number; mentioned: number; pct: number };
export type MatrixColumn = { key: string; label: string };
export type MatrixRow = {
  /** null for the row that gathers prompts without a topic. */
  topicId: string | null;
  name: string;
  cells: Record<string, MatrixCell | null>;
  overall: MatrixCell | null;
};
export type TopicMatrix = { columns: MatrixColumn[]; rows: MatrixRow[]; overall: MatrixCell | null };

export const NO_TOPIC_LABEL = "No topic";
export const UNTAGGED_LABEL = "Untagged";

const n = (v: number | string | null | undefined) => Number(v ?? 0) || 0;

function cell(total: number, mentioned: number): MatrixCell | null {
  return total > 0 ? { total, mentioned, pct: pct(mentioned, total, 0) } : null;
}

function isIntent(v: string | null): v is PromptIntent {
  return v !== null && (PROMPT_INTENTS as readonly string[]).includes(v);
}

/** Persona text is free-form, so compare it case-insensitively and keep the first spelling seen. */
function personaKey(p: string | null): string {
  return p ? p.trim().toLowerCase() : "";
}

export function buildTopicMatrix(input: {
  visibility: PromptVisibilityRaw[];
  prompts: MatrixPrompt[];
  topics: MatrixTopic[];
  mode: MatrixMode;
}): TopicMatrix {
  const { visibility, prompts, topics, mode } = input;
  const promptById = new Map(prompts.map((p) => [p.id, p]));
  const topicName = new Map(topics.map((t) => [t.id, t.name]));

  const personaLabel = new Map<string, string>();
  for (const p of prompts) {
    const key = personaKey(p.persona);
    if (key && !personaLabel.has(key)) personaLabel.set(key, p.persona!.trim());
  }

  const columnKeyOf = (prompt: MatrixPrompt, engineId: string): string => {
    if (mode === "engine") return engineId;
    if (mode === "intent") return isIntent(prompt.intent) ? prompt.intent : "";
    return personaKey(prompt.persona);
  };

  // Accumulate totals per (row, column), with a row of its own for prompts that have no topic.
  const acc = new Map<string, { name: string; cols: Map<string, { total: number; mentioned: number }> }>();
  const colTotals = new Map<string, number>();
  let allTotal = 0;
  let allMentioned = 0;

  for (const v of visibility) {
    const prompt = promptById.get(v.prompt_id);
    if (!prompt) continue;
    const total = n(v.total_answers);
    const mentioned = Math.min(n(v.answers_mentioned), total);
    if (total <= 0) continue;

    const rowKey = prompt.topicId && topicName.has(prompt.topicId) ? prompt.topicId : "";
    const row = acc.get(rowKey) ?? { name: rowKey ? topicName.get(rowKey)! : NO_TOPIC_LABEL, cols: new Map() };
    const colKey = columnKeyOf(prompt, v.engine_id);
    const c = row.cols.get(colKey) ?? { total: 0, mentioned: 0 };
    c.total += total;
    c.mentioned += mentioned;
    row.cols.set(colKey, c);
    acc.set(rowKey, row);

    colTotals.set(colKey, (colTotals.get(colKey) ?? 0) + total);
    allTotal += total;
    allMentioned += mentioned;
  }

  // Columns: engines in product order, intents in fixed order, personas by volume.
  let columns: MatrixColumn[];
  if (mode === "engine") {
    columns = ENGINE_ORDER.filter((id) => colTotals.has(id)).map((id) => ({ key: id, label: ENGINE_META[id].label }));
    for (const key of colTotals.keys()) {
      if (key && !columns.some((c) => c.key === key)) columns.push({ key, label: key });
    }
  } else if (mode === "intent") {
    columns = PROMPT_INTENTS.filter((i) => colTotals.has(i)).map((i) => ({ key: i, label: INTENT_LABELS[i] }));
  } else {
    columns = [...colTotals.keys()]
      .filter((k) => k !== "")
      .sort((a, b) => (colTotals.get(b) ?? 0) - (colTotals.get(a) ?? 0) || a.localeCompare(b))
      .map((k) => ({ key: k, label: personaLabel.get(k) ?? k }));
  }
  if (colTotals.has("") && mode !== "engine") columns.push({ key: "", label: UNTAGGED_LABEL });

  const rows: MatrixRow[] = [...acc.entries()].map(([rowKey, row]) => {
    let rowTotal = 0;
    let rowMentioned = 0;
    const cells: Record<string, MatrixCell | null> = {};
    for (const col of columns) {
      const c = row.cols.get(col.key);
      cells[col.key] = c ? cell(c.total, c.mentioned) : null;
    }
    for (const c of row.cols.values()) {
      rowTotal += c.total;
      rowMentioned += c.mentioned;
    }
    return { topicId: rowKey || null, name: row.name, cells, overall: cell(rowTotal, rowMentioned) };
  });

  // Weakest topics first is the useful order for finding gaps; the no-topic row sits last.
  rows.sort((a, b) => {
    if ((a.topicId === null) !== (b.topicId === null)) return a.topicId === null ? 1 : -1;
    return (a.overall?.pct ?? 0) - (b.overall?.pct ?? 0) || a.name.localeCompare(b.name);
  });

  return { columns, rows, overall: cell(allTotal, allMentioned) };
}

/**
 * Loads the inputs with the caller's own (RLS-scoped) client. The RPC checks project
 * membership; prompts and topics are covered by their own select policies.
 */
export async function getTopicMatrix(
  supabase: SupabaseClient,
  projectId: string,
  days: number | null,
  engine: string | null,
  mode: MatrixMode,
): Promise<TopicMatrix> {
  const [vis, prompts, topics] = await Promise.all([
    supabase.rpc("metrics_prompt_visibility", { p_project: projectId, p_days: days, p_engine: engine }),
    supabase.from("prompts").select("id, topic_id, persona, intent").eq("project_id", projectId),
    supabase.from("topics").select("id, name").eq("project_id", projectId),
  ]);
  if (vis.error || prompts.error || topics.error) {
    console.error("topic matrix failed", vis.error?.message ?? prompts.error?.message ?? topics.error?.message);
    return { columns: [], rows: [], overall: null };
  }
  return buildTopicMatrix({
    visibility: (vis.data ?? []) as PromptVisibilityRaw[],
    prompts: ((prompts.data ?? []) as { id: string; topic_id: string | null; persona: string | null; intent: string | null }[]).map((p) => ({
      id: p.id,
      topicId: p.topic_id,
      persona: p.persona,
      intent: p.intent,
    })),
    topics: (topics.data ?? []) as MatrixTopic[],
    mode,
  });
}

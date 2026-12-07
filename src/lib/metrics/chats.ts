import type { SupabaseClient } from "@supabase/supabase-js";

export const CHATS_PAGE_SIZE = 25;

export type ChatStatsRaw = {
  total_answers: number | string;
  answers_mentioned: number | string;
  answers_web_search: number | string;
  avg_sources: number | string | null;
};
export type ChatStats = { totalAnswers: number; answersMentioned: number; webSearchPct: number; avgSources: number };

export type ChatBrandChip = { name: string; domain: string | null; kind: "own" | "competitor" | "discovered" };
export type ChatListRaw = {
  check_id: string;
  prompt_id: string;
  prompt_text: string;
  engine_id: string;
  run_at: string;
  mentioned: boolean;
  answer_position: number | null;
  source_count: number | string;
  web_search: boolean;
  brands: ChatBrandChip[] | null;
  total_count: number | string;
};
export type ChatRow = {
  checkId: string;
  promptId: string;
  promptText: string;
  engineId: string;
  runAt: string;
  mentioned: boolean;
  position: number | null;
  sourceCount: number;
  webSearch: boolean;
  brands: ChatBrandChip[];
};

export type ChatDetail = {
  check_id: string;
  prompt_text: string;
  engine_id: string;
  run_at: string;
  model: string | null;
  web_search: boolean;
  text: string | null;
  search_queries: unknown;
  mentioned: boolean;
  position: number | null;
  sources: { url: string; domain: string; title: string | null; url_type: string | null; domain_type: string | null }[];
  brands: {
    name: string;
    domain: string | null;
    kind: "own" | "competitor" | "discovered";
    position: number | null;
    sentiment: "positive" | "neutral" | "negative" | null;
    mentions: number;
    snippet: string | null;
  }[];
};

const n = (v: number | string | null | undefined) => Number(v ?? 0) || 0;

export function buildChatStats(raw: ChatStatsRaw | undefined): ChatStats {
  const total = n(raw?.total_answers);
  return {
    totalAnswers: total,
    answersMentioned: n(raw?.answers_mentioned),
    webSearchPct: total ? Math.round((n(raw?.answers_web_search) / total) * 100) : 0,
    avgSources: Math.round(n(raw?.avg_sources) * 10) / 10,
  };
}

export function buildChatRows(rows: ChatListRaw[]): ChatRow[] {
  return rows.map((r) => ({
    checkId: r.check_id,
    promptId: r.prompt_id,
    promptText: r.prompt_text,
    engineId: r.engine_id,
    runAt: r.run_at,
    mentioned: r.mentioned,
    position: r.answer_position,
    sourceCount: n(r.source_count),
    webSearch: r.web_search,
    brands: r.brands ?? [],
  }));
}

/** Page numbers are 1-based. Out-of-range or junk input is clamped. */
export function parsePage(value: string | undefined, totalPages: number): number {
  const p = Math.floor(Number(value));
  if (!Number.isFinite(p) || p < 1) return 1;
  return Math.min(p, Math.max(totalPages, 1));
}

export function totalPages(totalCount: number, pageSize = CHATS_PAGE_SIZE): number {
  return Math.max(1, Math.ceil(totalCount / pageSize));
}

/** "yes" / "no" from the URL; anything else means no filter. */
export function parseMentioned(value: string | undefined): boolean | null {
  return value === "yes" ? true : value === "no" ? false : null;
}

/** Accepts the JSON array stored in checks.search_queries, tolerating strings or {query} objects. */
export function normaliseSearchQueries(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const v of value) {
    const s = typeof v === "string" ? v : v && typeof v === "object" && "query" in v ? String((v as { query: unknown }).query ?? "") : "";
    if (s.trim()) out.push(s.trim());
  }
  return out;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: string | undefined): v is string => Boolean(v && UUID_RE.test(v));

export async function getChatStats(supabase: SupabaseClient, projectId: string, days: number | null, engine: string | null): Promise<ChatStats> {
  const { data, error } = await supabase.rpc("metrics_chats_stats", { p_project: projectId, p_days: days, p_engine: engine });
  if (error) console.error("metrics_chats_stats failed", error.message);
  return buildChatStats(((data ?? []) as ChatStatsRaw[])[0]);
}

export async function getChatList(
  supabase: SupabaseClient,
  projectId: string,
  f: { days: number | null; engine: string | null; promptId: string | null; mentioned: boolean | null; page: number },
): Promise<{ rows: ChatRow[]; totalCount: number }> {
  const { data, error } = await supabase.rpc("metrics_chats_list", {
    p_project: projectId,
    p_days: f.days,
    p_engine: f.engine,
    p_prompt: f.promptId,
    p_mentioned: f.mentioned,
    p_limit: CHATS_PAGE_SIZE,
    p_offset: (f.page - 1) * CHATS_PAGE_SIZE,
  });
  if (error) console.error("metrics_chats_list failed", error.message);
  const raw = (data ?? []) as ChatListRaw[];
  return { rows: buildChatRows(raw), totalCount: raw.length ? n(raw[0].total_count) : 0 };
}

export async function getChatDetail(supabase: SupabaseClient, checkId: string): Promise<ChatDetail | null> {
  const { data, error } = await supabase.rpc("metrics_chat_detail", { p_check: checkId });
  if (error) console.error("metrics_chat_detail failed", error.message);
  return (data as ChatDetail | null) ?? null;
}

import { describe, expect, it } from "vitest";
import { persistAnalysis } from "@/server/analysis";
import type { AnswerAnalysis } from "@/lib/analysis/types";

type Row = Record<string, unknown>;

// Minimal in-memory Supabase stand-in covering the calls persistAnalysis makes.
function fakeDb(opts: { failTables?: string[] } = {}) {
  const t: Record<string, Row[]> = { brands: [], check_brands: [], check_sources: [], check_results: [], checks: [{ id: "c1" }], projects: [{ id: "p1", brand_name: "Acme", brand_aliases: [], domain: "acme.com" }], competitors: [{ project_id: "p1", name: "WebFX", website: null }] };
  let n = 0;
  const from = (table: string) => {
    const fail = opts.failTables?.includes(table);
    const q = {
      _f: [] as [string, unknown][], _mode: "select", _payload: null as unknown, _like: null as string | null, _single: false,
      select() { if (q._mode === "insert") q._single = q._single; else q._mode = "select"; return q; },
      insert(p: unknown) { q._mode = "insert"; q._payload = p; return q; },
      upsert(p: Row) { q._mode = "upsert"; q._payload = p; return q; },
      update(p: unknown) { q._mode = "update"; q._payload = p; return q; },
      delete() { q._mode = "delete"; return q; },
      eq(k: string, v: unknown) { q._f.push([k, v]); return q; },
      ilike(_k: string, v: string) { q._like = v; return q; },
      single() { q._single = true; return q; },
      maybeSingle() { q._single = true; return q; },
      then(res: (v: unknown) => unknown) { return Promise.resolve(run()).then(res); },
    };
    const match = (r: Row) => q._f.every(([k, v]) => r[k] === v) && (!q._like || String(r.name).toLowerCase() === q._like.toLowerCase());
    function run() {
      if (fail) return { data: null, error: { message: "db down" } };
      const rows = t[table];
      if (q._mode === "insert") {
        const list = (Array.isArray(q._payload) ? q._payload : [q._payload]) as Row[];
        const made: Row[] = list.map((r) => ({ id: `id${++n}`, aliases: [], ...r }));
        if (table === "brands" && made.some((m) => rows.some((r) => r.project_id === m.project_id && String(r.name).toLowerCase() === String(m.name).toLowerCase()))) return { data: null, error: { message: "duplicate" } };
        rows.push(...made);
        return { data: q._single ? made[0] : made, error: null };
      }
      if (q._mode === "upsert") {
        const p = q._payload as Row;
        const i = rows.findIndex((r) => r.check_id === p.check_id);
        if (i >= 0) rows[i] = p; else rows.push(p);
        return { data: null, error: null };
      }
      if (q._mode === "update") { rows.filter(match).forEach((r) => Object.assign(r, q._payload)); return { data: null, error: null }; }
      if (q._mode === "delete") { t[table] = rows.filter((r) => !match(r)); return { data: null, error: null }; }
      const found = rows.filter(match);
      return { data: q._single ? found[0] ?? null : found, error: null };
    }
    return q;
  };
  return { db: { from } as never, t };
}

const analysis: AnswerAnalysis = {
  mentioned: true, position: 1, sentiment: "positive", visibilityScore: 100, entityConfusion: [], competitorMentions: {},
  brands: [
    { name: "Acme", domain: "acme.com", position: 1, sentiment: "positive", mentions: 2, snippet: "s", isOwn: true },
    { name: "WebFX", domain: null, position: 2, sentiment: null, mentions: 1, snippet: null, isOwn: false },
    { name: "NewCo", domain: "newco.io", position: 3, sentiment: "neutral", mentions: 1, snippet: null, isOwn: false },
  ],
  sources: [{ url: "https://a.com/x", domain: "a.com", title: null, position: 1, urlType: "article", domainType: "corporate" }],
  costUsd: 0.004,
};

describe("persistAnalysis", () => {
  it("writes results, brands with the right kinds, check_brands, sources and cost", async () => {
    const { db, t } = fakeDb();
    await persistAnalysis({ supabase: db, checkId: "c1", projectId: "p1", analysis, citations: [{ url: "https://a.com/x" }] });
    expect(t.check_results[0]).toMatchObject({ check_id: "c1", mentioned: true, visibility_score: 100 });
    expect(Object.fromEntries(t.brands.map((b) => [b.name, b.kind]))).toEqual({ Acme: "own", WebFX: "competitor", NewCo: "discovered" });
    expect(t.check_brands).toHaveLength(3);
    expect(t.check_sources).toHaveLength(1);
    expect(t.checks[0].analysis_cost_usd).toBe(0.004);
  });
  it("is idempotent per check", async () => {
    const { db, t } = fakeDb();
    const a = { supabase: db, checkId: "c1", projectId: "p1", analysis, citations: [] };
    await persistAnalysis(a);
    await persistAnalysis(a);
    expect(t.check_results).toHaveLength(1);
    expect(t.brands).toHaveLength(3);
    expect(t.check_brands).toHaveLength(3);
    expect(t.check_sources).toHaveLength(1);
  });
  it("survives a partial failure and throws only when nothing saved", async () => {
    const partial = fakeDb({ failTables: ["check_sources"] });
    await expect(persistAnalysis({ supabase: partial.db, checkId: "c1", projectId: "p1", analysis, citations: [] })).resolves.toBeUndefined();
    expect(partial.t.check_results).toHaveLength(1);
    const dead = fakeDb({ failTables: ["check_results", "brands", "check_brands", "check_sources", "checks", "projects", "competitors"] });
    await expect(persistAnalysis({ supabase: dead.db, checkId: "c1", projectId: "p1", analysis, citations: [] })).rejects.toThrow();
  });
});

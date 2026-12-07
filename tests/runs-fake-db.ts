/* eslint-disable @typescript-eslint/no-explicit-any */
// Tiny in-memory stand-in for the Supabase client, just enough for the run engine's queries.
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

export type Row = Record<string, any>;
export type Tables = Record<string, Row[]>;
export type RpcHandler = (args: Row, world: World) => any;
export type World = { tables: Tables; rpcs: Record<string, RpcHandler>; calls: { rpc: string; args: Row }[]; seq: number; insertErrors: Record<string, { code?: string; message: string }> };

class Query implements PromiseLike<any> {
  private filters: ((r: Row) => boolean)[] = [];
  private op: "select" | "insert" | "update" | "delete" | "upsert" = "select";
  private conflict = "id";
  private patch: Row | Row[] = {};
  private orderBy: { col: string; asc: boolean } | null = null;
  private max: number | null = null;
  private from = 0;
  private mode: "one" | "maybe" | null = null;
  private wantsRows = false;
  constructor(private world: World, private table: string) {}

  select() { this.wantsRows = true; return this; }
  insert(rows: Row | Row[]) { this.op = "insert"; this.patch = rows; return this; }
  upsert(row: Row, opts?: { onConflict?: string }) { this.op = "upsert"; this.patch = row; this.conflict = opts?.onConflict ?? "id"; return this; }
  update(patch: Row) { this.op = "update"; this.patch = patch; return this; }
  delete() { this.op = "delete"; return this; }
  eq(c: string, v: any) { this.filters.push((r) => r[c] === v); return this; }
  in(c: string, vs: any[]) { this.filters.push((r) => vs.includes(r[c])); return this; }
  gte(c: string, v: any) { this.filters.push((r) => String(r[c]) >= String(v)); return this; }
  lte(c: string, v: any) { this.filters.push((r) => r[c] != null && String(r[c]) <= String(v)); return this; }
  is(c: string, v: any) { this.filters.push((r) => (v === null ? r[c] == null : r[c] === v)); return this; }
  not(c: string, _op: string, v: any) { this.filters.push((r) => r[c] !== v && !(v === null && r[c] == null)); return this; }
  order(col: string, o?: { ascending?: boolean }) { this.orderBy = { col, asc: o?.ascending !== false }; return this; }
  limit(n: number) { this.max = n; return this; }
  range(from: number, to: number) { this.from = from; this.max = to + 1; return this; }
  maybeSingle() { this.mode = "maybe"; return this; }
  single() { this.mode = "one"; return this; }
  then<T1 = any, T2 = never>(res?: ((v: any) => T1 | PromiseLike<T1>) | null, rej?: ((e: any) => T2 | PromiseLike<T2>) | null) {
    return Promise.resolve(this.run()).then(res, rej);
  }

  private run(): { data: any; error: any } {
    const rows = (this.world.tables[this.table] ??= []);
    const match = () => {
      let out = rows.filter((r) => this.filters.every((f) => f(r)));
      if (this.orderBy) {
        const { col, asc } = this.orderBy;
        out = [...out].sort((a, b) => (a[col] < b[col] ? -1 : a[col] > b[col] ? 1 : 0) * (asc ? 1 : -1));
      }
      return this.max === null ? out : out.slice(this.from, this.max);
    };
    let result: Row[] = [];
    if (this.op === "insert") {
      const err = this.world.insertErrors[this.table];
      if (err) return { data: null, error: err };
      const list = Array.isArray(this.patch) ? this.patch : [this.patch];
      // Mirrors the partial unique index: one active run per project.
      for (const r of list) {
        if (this.table === "runs" && ["queued", "running"].includes(r.status ?? "queued") && rows.some((x) => x.project_id === r.project_id && ["queued", "running"].includes(x.status))) {
          return { data: null, error: { code: "23505", message: "duplicate key" } };
        }
      }
      for (const r of list) {
        const row = { id: randomUUID(), created_at: new Date(this.world.seq++ + Date.now()).toISOString(), ...(this.table === "check_jobs" ? { status: "pending", attempts: 0, seq: this.world.seq } : {}), ...(this.table === "runs" ? { status: "queued", credits_reserved: 0, credits_used: 0 } : {}), ...r };
        rows.push(row);
        result.push(row);
      }
    } else if (this.op === "upsert") {
      const row = this.patch as Row;
      // onConflict may name several columns ("a,b"): a row conflicts when all of them match.
      const keys = this.conflict.split(",").map((k) => k.trim());
      const existing = rows.find((r) => keys.every((k) => r[k] === row[k]));
      if (existing) Object.assign(existing, row);
      else rows.push({ id: randomUUID(), ...row });
      result = [existing ?? rows[rows.length - 1]];
    } else if (this.op === "update") {
      result = match();
      for (const r of result) Object.assign(r, this.patch);
    } else if (this.op === "delete") {
      result = match();
      this.world.tables[this.table] = rows.filter((r) => !result.includes(r));
      if (this.table === "runs") this.world.tables.check_jobs = (this.world.tables.check_jobs ?? []).filter((j) => !result.some((x) => x.id === j.run_id));
    } else {
      result = match();
    }
    if (this.mode) {
      if (this.mode === "one" && result.length !== 1) return { data: null, error: { message: "no row" } };
      return { data: result[0] ?? null, error: null };
    }
    return { data: this.op === "select" || this.wantsRows ? result : null, error: null };
  }
}

export function makeWorld(tables: Tables = {}, rpcs: Record<string, RpcHandler> = {}): { world: World; db: SupabaseClient } {
  const world: World = { tables, rpcs, calls: [], seq: 1, insertErrors: {} };
  const db = {
    from: (t: string) => new Query(world, t),
    rpc: async (name: string, args: Row = {}) => {
      world.calls.push({ rpc: name, args });
      const h = world.rpcs[name];
      if (!h) return { data: null, error: { message: `no rpc ${name}` } };
      try {
        return { data: h(args, world), error: null };
      } catch (e) {
        return { data: null, error: { message: (e as Error).message } };
      }
    },
  } as unknown as SupabaseClient;
  return { world, db };
}

const active = (s: string) => s === "queued" || s === "running";

/** JS mirror of the SQL functions in 0048_runs_rpc.sql and 0047 so engine logic can run without a database. */
export function standardRpcs(opts: { balance?: number } = {}) {
  const ledger = { balance: opts.balance ?? 1000, reserved: new Map<string, number>(), settled: new Map<string, number>() };
  const rpcs: Record<string, RpcHandler> = {
    provider_spend: () => [],
    credits_ensure_grant: () => ledger.balance,
    credits_reserve: (a, w) => {
      if (a.p_credits <= 0 || ledger.balance < a.p_credits) return false;
      ledger.balance -= a.p_credits;
      ledger.reserved.set(a.p_run, a.p_credits);
      const run = w.tables.runs?.find((r) => r.id === a.p_run);
      if (run) run.credits_reserved = a.p_credits;
      return true;
    },
    credits_settle: (a, w) => {
      if (ledger.settled.has(a.p_run)) return null;
      ledger.settled.set(a.p_run, a.p_actual);
      ledger.balance += (ledger.reserved.get(a.p_run) ?? 0) - a.p_actual;
      const run = w.tables.runs?.find((r) => r.id === a.p_run);
      if (run) run.credits_used = a.p_actual;
      return null;
    },
    claim_check_jobs: (a, w) => {
      const run = w.tables.runs?.find((r) => r.id === a.p_run);
      if (!run || !active(run.status)) return [];
      const picked = (w.tables.check_jobs ?? []).filter((j) => j.run_id === a.p_run && j.status === "pending").sort((x, y) => x.seq - y.seq).slice(0, a.p_limit);
      for (const j of picked) Object.assign(j, { status: "running", attempts: j.attempts + 1, locked_at: new Date().toISOString() });
      return picked.map((j) => ({ ...j }));
    },
    run_totals: (a, w) => {
      const jobs = (w.tables.check_jobs ?? []).filter((j) => j.run_id === a.p_run);
      const ok = (w.tables.checks ?? []).filter((c) => c.run_id === a.p_run && c.status === "success");
      const n = (s: string) => jobs.filter((j) => j.status === s).length;
      // 0084: what failed attempts really cost (check_jobs.failed_cost_usd) counts too.
      const failedCost = jobs.reduce((s, j) => s + (Number(j.failed_cost_usd) || 0), 0);
      const failedCredits = jobs.reduce((s, j) => s + Math.round((Number(j.failed_cost_usd) || 0) * 100 * 100) / 100, 0);
      const estimatedCredits = jobs.reduce((s, j) => s + Math.round((Number(j.failed_cost_estimated_usd) || 0) * 100 * 100) / 100, 0);
      return [{ estimated_credits: estimatedCredits, pending: n("pending"), running: n("running"), done: n("done"), failed: n("failed"), ok_checks: ok.length, credits: ok.reduce((s, c) => s + (c.credits ?? 0), 0) + failedCredits, cost_usd: ok.reduce((s, c) => s + (c.cost_usd ?? 0), 0) + failedCost }];
    },
  };
  return { rpcs, ledger };
}

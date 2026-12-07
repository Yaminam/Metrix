import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const analyze = vi.fn();
const evidence = vi.fn();
vi.mock("@/lib/opportunities/evidence", () => ({ gatherOpportunityEvidence: (...a: unknown[]) => evidence(...a) }));
vi.mock("@/server/opportunities/analyze", () => ({ generateOpportunityAnalysis: (...a: unknown[]) => analyze(...a), generateImprovementPlan: (...a: unknown[]) => analyze(...a) }));
vi.mock("@/server/supabase/service", () => ({ createServiceClient: () => ({ from: () => ({ insert: async () => ({}) }), rpc: async () => ({ data: true, error: null }) }) }));

import {
  buildAnswersCsv,
  buildBrandSummaryCsv,
  buildRankingCsv,
  buildSourcesCsv,
  csvEscape,
  safeFilename,
} from "@/lib/reports/csv-reports";
import { looksLikeShareToken, shareExpired, shareExpiry } from "@/server/reports/share-access";
import { REPORTS_UPGRADE_MESSAGE, reportsAllowed } from "@/lib/reports/plan-gate";
import { getOrGenerateImprovementPlan, getOrGenerateOpportunityAnalysis } from "@/server/reports/dashboard-report";

type Tables = Record<string, Record<string, unknown>[]>;

// A chainable, awaitable stand-in for the query builder: every filter returns the same builder,
// awaiting it yields the table's rows.
function fake(tables: Tables, rpcs: Record<string, unknown[]> = {}) {
  return {
    from(name: string) {
      const rows = tables[name] ?? [];
      const b: Record<string, unknown> = {};
      for (const m of ["select", "eq", "in", "gte", "order", "limit"]) b[m] = () => b;
      b.then = (resolve: (v: unknown) => unknown) => resolve({ data: rows, error: null });
      return b;
    },
    rpc: async (name: string) => ({ data: rpcs[name] ?? [], error: null }),
  } as never;
}

const BAD = ['=HYPERLINK("http://evil.example","x")', "+1+1", "-2+3", "@SUM(A1)", "\tcmd", "\rcmd"];

/** Every cell and header of the CSV, split on the row separator (cells here contain no commas). */
function cells(csv: string): string[][] {
  return csv
    .replace(/^﻿/, "")
    .trim()
    .split("\r\n")
    .map((line) => line.split(","));
}

describe("csvEscape", () => {
  it("quotes a bare carriage return so it cannot split a row", () => {
    expect(csvEscape("a\rb")).toBe('"a\rb"');
  });
  it("neutralises every formula trigger", () => {
    for (const bad of BAD) expect(csvEscape(bad).replace(/^"/, "").startsWith("'")).toBe(true);
  });
});

describe("safeFilename", () => {
  it("removes path and header-breaking characters", () => {
    const f = safeFilename('../../etc/pass"wd\r\nX: y', "ranking-30d");
    expect(f).not.toMatch(/[\\/:"\r\n]/);
    expect(f.endsWith("-ranking-30d.csv")).toBe(true);
    expect(f.startsWith(".")).toBe(false);
  });
  it("keeps non-Latin brand names and never returns an empty stem", () => {
    expect(safeFilename("भारत ब्रांड", "sources-30d")).toBe("भारत-ब्रांड-sources-30d.csv");
    expect(safeFilename("///", "sources-30d")).toBe("brand-sources-30d.csv");
    expect(safeFilename("x".repeat(500), "a").length).toBeLessThan(80);
  });
});

describe("plan gate and share tokens", () => {
  it("reports are paid only", () => {
    expect(reportsAllowed("trial")).toBe(false);
    expect(reportsAllowed(null)).toBe(false);
    expect(reportsAllowed(undefined)).toBe(false);
    for (const p of ["starter", "pro", "advanced"]) expect(reportsAllowed(p)).toBe(true);
    expect(REPORTS_UPGRADE_MESSAGE).toMatch(/paid plans/);
  });
  it("only real-looking share tokens reach the database", () => {
    expect(looksLikeShareToken("A".repeat(32))).toBe(true);
    for (const bad of ["", "short", "A".repeat(31), "A".repeat(33), "../".padEnd(32, "a"), "a b".padEnd(32, "c")]) expect(looksLikeShareToken(bad)).toBe(false);
  });
  it("expiry: new links last 90 days, old links without an expiry still work", () => {
    const now = new Date("2026-09-28T00:00:00Z");
    expect(new Date(shareExpiry(now)).getTime() - now.getTime()).toBe(90 * 86_400_000);
    expect(shareExpired(null, now)).toBe(false);
    expect(shareExpired("2026-09-27T00:00:00Z", now)).toBe(true);
    expect(shareExpired("2026-09-29T00:00:00Z", now)).toBe(false);
  });
});

describe("CSV builders", () => {
  it("start with a UTF-8 BOM so Excel reads non-Latin text", async () => {
    const out = await buildBrandSummaryCsv(fake({}), "Acme", "p1", 30);
    expect(out.csv.charCodeAt(0)).toBe(0xfeff);
    expect(out.csv.endsWith("\r\n")).toBe(true);
  });

  it("ranking: includes brands nobody added, and neutralises hostile names in every cell", async () => {
    const out = await buildRankingCsv(
      fake(
        {},
        {
          metrics_ranking: [
            { brand_id: "1", name: "Acme", domain: "acme.in", kind: "own", total_answers: 10, answers_mentioned: 4, mentions: 5, total_mentions: 20, avg_position: 2, positive: 3, neutral: 1, negative: 0, prev_total_answers: 10, prev_answers_mentioned: 2, prev_mentions: 2, prev_total_mentions: 10 },
            { brand_id: "2", name: "=cmd|' /C calc'!A0", domain: null, kind: "discovered", total_answers: 10, answers_mentioned: 6, mentions: 15, total_mentions: 20, avg_position: 1.4, positive: 0, neutral: 0, negative: 0, prev_total_answers: 0, prev_answers_mentioned: 0, prev_mentions: 0, prev_total_mentions: 0 },
          ],
        },
      ),
      "Acme",
      "p1",
      30,
    );
    const rows = cells(out.csv);
    expect(rows[0]).toContain("visibility_pct");
    const found = rows.find((r) => r.includes("discovered"));
    expect(found).toBeTruthy();
    // The discovered competitor ranks first (60% vs 40%) and its name is inert.
    expect(rows[1][0]).toBe("1");
    expect(found?.some((c) => c.replace(/^"/, "").startsWith("'=cmd"))).toBe(true);
    for (const row of rows.slice(1)) for (const c of row) expect(/^[=+@\t\r]/.test(c)).toBe(false);
  });

  it("sources: same domain figures as the Sources page, with the type label", async () => {
    const out = await buildSourcesCsv(
      fake({}, {
        metrics_sources_domains: [{ domain: "reddit.com", domain_type: "ugc", retrievals: 12, answers_citing: 6, total_answers: 20, is_own: false }, { domain: "acme.in", domain_type: "you", retrievals: 3, answers_citing: 3, total_answers: 20, is_own: true }],
        metrics_chats_stats: [{ total_answers: 20 }],
      }),
      "Acme",
      "p1",
      30,
    );
    const rows = cells(out.csv);
    expect(rows[0]).toEqual(["domain", "type", "retrievals", "answers_citing_pct", "is_your_domain"]);
    expect(rows.find((r) => r[0] === "reddit.com")?.[1]).toBe("UGC");
    expect(rows.find((r) => r[0] === "acme.in")?.[4]).toBe("yes");
  });

  it("answers: one row per answer, engine and model and web search shown, no cost or credit columns", async () => {
    const out = await buildAnswersCsv(
      fake({
        prompts: [{ id: "pr1", text: "=best crm in india", intent: "commercial", persona: "Founder", topic_id: null }],
        checks: [
          { id: "c1", prompt_id: "pr1", engine_id: "chatgpt", model: "gpt-5-mini", web_search: true, run_id: "run-1", run_at: "2026-09-27T10:00:00.000Z" },
          { id: "c2", prompt_id: "pr1", engine_id: "claude", model: "haiku", web_search: false, run_id: null, run_at: "2026-09-26T10:00:00.000Z" },
        ],
        check_results: [
          { check_id: "c1", mentioned: true, position: 2, sentiment: "positive" },
          { check_id: "c2", mentioned: false, position: null, sentiment: null },
        ],
        check_sources: [{ check_id: "c1" }, { check_id: "c1" }],
      }),
      "Acme",
      "p1",
      30,
    );
    const header = cells(out.csv)[0];
    expect(header).toEqual(["date_utc", "prompt", "engine", "model", "web_search", "brand_mentioned", "position", "sentiment", "sources", "intent", "persona", "run_id"]);
    expect(out.csv).not.toMatch(/cost|credit|tokens/i);
    const rows = cells(out.csv).slice(1);
    expect(rows).toHaveLength(2);
    expect(rows[0].slice(2, 9)).toEqual(["chatgpt", "gpt-5-mini", "yes", "yes", "2", "positive", "2"]);
    expect(rows[1][4]).toBe("no");
    // The prompt text starts with "=": it must arrive as text.
    expect(rows[0][1].replace(/^"/, "").startsWith("'=")).toBe(true);
  });

  it("answers: an empty project gives just the header", async () => {
    const out = await buildAnswersCsv(fake({ prompts: [] }), "Acme", "p1", 30);
    expect(cells(out.csv)).toHaveLength(1);
  });
});

describe("reading a report never spends money", () => {
  const opp = { prompt_id: "p1", prompt_text: "best crm", brand_mention_rate: 10, top_competitor_name: "Rival", top_competitor_rate: 50, gap: 40 };
  const stale = "2020-01-01T00:00:00Z";
  const analysisRow = { summary: "s", likely_reason: "r", recommended_action: "a", created_at: stale };
  const planRow = { summary: "plan", actions: ["x"], created_at: stale };

  beforeEach(() => {
    analyze.mockReset();
    evidence.mockReset();
    evidence.mockResolvedValue({ competitorSnippets: ["a"], citedDomains: ["b"] });
    analyze.mockResolvedValue({ analysis: { summary: "new", likelyReason: "r", recommendedAction: "a" }, plan: { summary: "new plan", actions: ["y"] }, costUsd: 0.01 });
  });

  it("without permission: a stale cached analysis is reused and no provider is called", async () => {
    const got = await getOrGenerateOpportunityAnalysis(fake({ opportunity_analyses: [analysisRow] }), "pr1", opp, false);
    expect(got).toEqual({ summary: "s", likelyReason: "r", recommendedAction: "a" });
    expect(analyze).not.toHaveBeenCalled();
    expect(evidence).not.toHaveBeenCalled();
  });
  it("without permission and without a cache: nothing is generated", async () => {
    expect(await getOrGenerateOpportunityAnalysis(fake({}), "pr1", opp, false)).toBeNull();
    expect(await getOrGenerateImprovementPlan(fake({}), "pr1", [opp], false)).toBeNull();
    expect(analyze).not.toHaveBeenCalled();
  });
  it("without permission: a stale plan is reused", async () => {
    expect(await getOrGenerateImprovementPlan(fake({ improvement_plans: [planRow] }), "pr1", [opp], false)).toEqual({ summary: "plan", actions: ["x"] });
    expect(analyze).not.toHaveBeenCalled();
  });
  it("with permission: a stale analysis is refreshed", async () => {
    const got = await getOrGenerateOpportunityAnalysis(fake({ opportunity_analyses: [analysisRow] }), "pr1", opp, true);
    expect(got?.summary).toBe("new");
    expect(analyze).toHaveBeenCalledTimes(1);
  });
});

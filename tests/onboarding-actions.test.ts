import { beforeEach, describe, expect, it, vi } from "vitest";

// A scripted stand-in for the Supabase client: every query is recorded, and a handler decides the
// result. It shows what the onboarding actions do to the database, and in which order.

type Call = { table: string; op: "select" | "insert" | "delete" | "update"; payload?: unknown; filters: [string, unknown][]; single: boolean; head: boolean };
type Result = { data?: unknown; error?: { message: string } | null; count?: number | null };

const h = vi.hoisted(() => ({
  calls: [] as Call[],
  handler: ((): Result => ({ data: null, error: null })) as (call: Call) => Result,
  member: { ok: true as boolean, error: "You don't have access to this workspace." },
  access: { ok: true as boolean, error: "You don't have access to this brand." },
}));

function makeQuery(table: string) {
  const call: Call = { table, op: "select", filters: [], single: false, head: false };
  const builder: Record<string, unknown> = {
    select(_cols?: string, opts?: { head?: boolean }) {
      if (opts?.head) call.head = true;
      return builder;
    },
    insert(payload: unknown) {
      call.op = "insert";
      call.payload = payload;
      return builder;
    },
    update(payload: unknown) {
      call.op = "update";
      call.payload = payload;
      return builder;
    },
    delete() {
      call.op = "delete";
      return builder;
    },
    eq(col: string, val: unknown) {
      call.filters.push([col, val]);
      return builder;
    },
    in(col: string, val: unknown) {
      call.filters.push([col, val]);
      return builder;
    },
    limit() {
      return builder;
    },
    single() {
      call.single = true;
      return builder;
    },
    maybeSingle() {
      call.single = true;
      return builder;
    },
    then(resolve: (r: Result) => unknown, reject?: (e: unknown) => unknown) {
      h.calls.push(call);
      try {
        const r = h.handler(call);
        return Promise.resolve({ data: null, error: null, count: null, ...r }).then(resolve, reject);
      } catch (e) {
        return Promise.reject(e).then(resolve, reject);
      }
    },
  };
  return builder;
}

vi.mock("@/server/supabase/server", () => ({
  createClient: async () => ({ from: (table: string) => makeQuery(table) }),
}));

vi.mock("@/server/auth/action-guards", () => ({
  requireOrgMember: async () => (h.member.ok ? { ok: true, userId: "user-1" } : { ok: false, error: h.member.error }),
  requireProjectAccess: async () => (h.access.ok ? { ok: true, userId: "user-1" } : { ok: false, error: h.access.error }),
  llmCallAllowed: async () => ({ ok: true }),
}));

vi.mock("@/server/onboarding/scrape", () => ({ scrapeSiteMeta: async () => ({}) }));
vi.mock("@/server/onboarding/draft", () => ({ draftBrandProfile: async () => ({}), draftPromptCandidates: async () => ({ candidates: [] }) }));
vi.mock("@/server/prompts/suggest", () => ({ dedupeSuggestions: () => [], suggestPrompts: async () => ({ suggestions: [] }) }));
vi.mock("@/lib/prompts/topics", () => ({ resolveTopicIds: async () => new Map<string, string>() }));

import { createDraftProject, saveSelectedEngines, saveSelectedPrompts } from "@/app/(workspace)/orgs/[orgId]/projects/new/actions";
import { ONBOARDING_CATEGORY } from "@/lib/prompts/templates";

const ORG = "org-1";
const PROJECT = "project-1";

const profile = {
  companyName: "Acme",
  category: "CRM",
  description: "d",
  country: "IN",
  language: "en",
  timezone: "Asia/Kolkata",
  aliases: [] as string[],
};

const ops = (op: Call["op"], table?: string) => h.calls.filter((c) => c.op === op && (!table || c.table === table));

beforeEach(() => {
  h.calls = [];
  h.member = { ok: true, error: "You don't have access to this workspace." };
  h.access = { ok: true, error: "You don't have access to this brand." };
  h.handler = () => ({ data: null, error: null });
});

describe("saveSelectedPrompts", () => {
  const previous = [
    { id: "p1", project_id: PROJECT, text: "Old question number one", category: ONBOARDING_CATEGORY },
    { id: "p2", project_id: PROJECT, text: "Old question number two", category: ONBOARDING_CATEGORY },
  ];
  const chosen = [
    { text: "What is the best CRM for small teams?", category: null },
    { text: "Acme vs a rival for a small business", category: null },
  ];

  function script(over: { maxPrompts?: number; orgPromptCount?: number; insertError?: string } = {}) {
    h.handler = (c) => {
      if (c.table === "orgs") return { data: { plan: "trial" } };
      if (c.table === "prompts" && c.op === "select" && c.head) return { count: over.orgPromptCount ?? previous.length };
      if (c.table === "prompts" && c.op === "select") return { data: previous };
      if (c.table === "plan_limits") return { data: { max_prompts: over.maxPrompts ?? 5 } };
      if (c.table === "projects") return { data: [{ id: PROJECT }] };
      if (c.table === "prompts" && c.op === "insert" && over.insertError && (c.payload as unknown[]).length === chosen.length) {
        return { error: { message: over.insertError } };
      }
      return { data: null, error: null };
    };
  }

  it("rejects a caller who does not own the brand, before touching any prompt", async () => {
    h.access = { ok: false, error: "You don't have access to this brand." };
    const res = await saveSelectedPrompts(ORG, PROJECT, chosen);
    expect(res.ok).toBe(false);
    expect(h.calls).toHaveLength(0);
  });

  it("replaces the earlier onboarding prompts with the new ones", async () => {
    script();
    const res = await saveSelectedPrompts(ORG, PROJECT, chosen);
    expect(res).toEqual({ ok: true, count: 2 });
    expect(ops("delete", "prompts")).toHaveLength(1);
    const inserted = ops("insert", "prompts");
    expect(inserted).toHaveLength(1);
    expect((inserted[0].payload as { category: string }[]).every((r) => r.category === ONBOARDING_CATEGORY)).toBe(true);
    // Deleted first, then inserted.
    expect(h.calls.indexOf(ops("delete", "prompts")[0])).toBeLessThan(h.calls.indexOf(inserted[0]));
  });

  it("checks the plan limit BEFORE deleting, so a rejected save keeps the earlier prompts", async () => {
    // Two other prompts elsewhere plus the two onboarding ones, and only 3 allowed: 2 kept + 2 new = 4 > 3.
    script({ maxPrompts: 3, orgPromptCount: 4 });
    const res = await saveSelectedPrompts(ORG, PROJECT, chosen);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain("up to 3 prompts");
    expect(ops("delete")).toHaveLength(0);
    expect(ops("insert")).toHaveLength(0);
  });

  it("does not count the prompts being replaced against the limit", async () => {
    // Four in the org, two of them the ones being replaced: 2 kept + 2 new = 4 <= 4.
    script({ maxPrompts: 4, orgPromptCount: 4 });
    const res = await saveSelectedPrompts(ORG, PROJECT, chosen);
    expect(res.ok).toBe(true);
  });

  it("puts the earlier prompts back when the insert fails", async () => {
    script({ insertError: "boom" });
    const res = await saveSelectedPrompts(ORG, PROJECT, chosen);
    expect(res.ok).toBe(false);
    const inserts = ops("insert", "prompts");
    expect(inserts).toHaveLength(2);
    expect(inserts[1].payload).toEqual(previous);
  });

  it("never returns the raw database message", async () => {
    script({ insertError: 'duplicate key value violates unique constraint "prompts_pkey"' });
    const res = await saveSelectedPrompts(ORG, PROJECT, chosen);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).not.toContain("prompts_pkey");
  });

  it("asks for at least one prompt and does not delete anything", async () => {
    script();
    const res = await saveSelectedPrompts(ORG, PROJECT, []);
    expect(res.ok).toBe(false);
    expect(ops("delete")).toHaveLength(0);
  });

  it("rejects a too-short question without touching the database", async () => {
    script();
    const res = await saveSelectedPrompts(ORG, PROJECT, [{ text: "short", category: null }]);
    expect(res.ok).toBe(false);
    expect(ops("delete")).toHaveLength(0);
  });

  it("saves at most five prompts", async () => {
    script({ maxPrompts: 50, orgPromptCount: 0 });
    const many = Array.from({ length: 9 }, (_, i) => ({ text: `A different long question number ${i}`, category: null }));
    const res = await saveSelectedPrompts(ORG, PROJECT, many);
    expect(res).toEqual({ ok: true, count: 5 });
  });

  it("drops duplicates sent by the client", async () => {
    script({ maxPrompts: 50, orgPromptCount: 0 });
    const res = await saveSelectedPrompts(ORG, PROJECT, [
      { text: "The same question asked twice", category: null },
      { text: "The same   question asked twice", category: null },
    ]);
    expect(res).toEqual({ ok: true, count: 1 });
  });
});

describe("saveSelectedEngines", () => {
  function script(plan: string, max: number, insertError?: string, previousEngines: unknown[] = [{ project_id: PROJECT, engine_id: "chatgpt" }]) {
    h.handler = (c) => {
      if (c.table === "orgs") return { data: { plan } };
      if (c.table === "plan_limits") return { data: { max_engines_per_project: max } };
      if (c.table === "project_engines" && c.op === "select") return { data: previousEngines };
      if (c.table === "project_engines" && c.op === "insert" && insertError && (c.payload as unknown[]).length !== previousEngines.length) {
        return { error: { message: insertError } };
      }
      return { data: null, error: null };
    };
  }

  it("rejects a brand the caller does not own, before reading the plan", async () => {
    h.access = { ok: false, error: "You don't have access to this brand." };
    const res = await saveSelectedEngines(ORG, PROJECT, ["chatgpt"]);
    expect(res.ok).toBe(false);
    expect(h.calls).toHaveLength(0);
  });

  it("lets the free trial save ChatGPT", async () => {
    script("trial", 1);
    const res = await saveSelectedEngines(ORG, PROJECT, ["chatgpt"]);
    expect(res.ok).toBe(true);
    expect(ops("delete", "project_engines")).toHaveLength(1);
    expect(ops("insert", "project_engines")[0].payload).toEqual([{ project_id: PROJECT, engine_id: "chatgpt" }]);
  });

  it("refuses any other engine on the free trial and changes nothing", async () => {
    script("trial", 1);
    const res = await saveSelectedEngines(ORG, PROJECT, ["chatgpt", "gemini"]);
    expect(res).toEqual({ ok: false, error: "The free trial only includes ChatGPT." });
    expect(ops("delete")).toHaveLength(0);
    expect(ops("insert")).toHaveLength(0);
  });

  it("refuses an empty selection", async () => {
    script("starter", 5);
    const res = await saveSelectedEngines(ORG, PROJECT, []);
    expect(res.ok).toBe(false);
    expect(ops("delete")).toHaveLength(0);
  });

  it("refuses more engines than the plan allows", async () => {
    script("pro", 2);
    const res = await saveSelectedEngines(ORG, PROJECT, ["chatgpt", "gemini", "claude"]);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain("up to 2");
    expect(ops("delete")).toHaveLength(0);
  });

  it("dedupes repeated engine ids before counting them", async () => {
    script("pro", 2);
    const res = await saveSelectedEngines(ORG, PROJECT, ["chatgpt", "chatgpt", "gemini"]);
    expect(res.ok).toBe(true);
    expect(ops("insert", "project_engines")[0].payload).toHaveLength(2);
  });

  it("puts the earlier engines back when the insert fails", async () => {
    script("pro", 3, "constraint failed");
    const res = await saveSelectedEngines(ORG, PROJECT, ["gemini", "claude"]);
    expect(res.ok).toBe(false);
    const inserts = ops("insert", "project_engines");
    expect(inserts).toHaveLength(2);
    expect(inserts[1].payload).toEqual([{ project_id: PROJECT, engine_id: "chatgpt" }]);
  });
});

describe("createDraftProject", () => {
  function script(existingProjects = 0, maxProjects = 1) {
    h.handler = (c) => {
      if (c.table === "orgs") return { data: { plan: "trial" } };
      if (c.table === "plan_limits") return { data: { max_projects: maxProjects } };
      if (c.table === "projects" && c.op === "select") return { count: existingProjects };
      if (c.table === "projects" && c.op === "insert") return { data: { id: PROJECT } };
      if (c.table === "projects" && c.op === "update") return { data: { id: PROJECT } };
      return { data: null, error: null };
    };
  }

  it("rejects a caller who is not in the workspace", async () => {
    h.member = { ok: false, error: "You don't have access to this workspace." };
    const res = await createDraftProject(ORG, "acme.com", profile);
    expect(res.ok).toBe(false);
    expect(h.calls).toHaveLength(0);
  });

  it("refuses an empty or blank brand name", async () => {
    script();
    const res = await createDraftProject(ORG, "acme.com", { ...profile, companyName: "   " });
    expect(res.ok).toBe(false);
    expect(ops("insert")).toHaveLength(0);
  });

  it("saves a cleaned profile: capped lengths and deduped aliases", async () => {
    script();
    const res = await createDraftProject(ORG, "acme.com", {
      ...profile,
      companyName: `  ${"N".repeat(300)} `,
      description: "d".repeat(2000),
      aliases: ["Acme", "acme", " ", "Acme HQ", "1", "2", "3", "4"],
    });
    expect(res.ok).toBe(true);
    const row = ops("insert", "projects")[0].payload as { brand_name: string; description: string; brand_aliases: string[] };
    expect(row.brand_name).toHaveLength(80);
    expect(row.description).toHaveLength(500);
    expect(row.brand_aliases).toEqual(["Acme", "Acme HQ", "1", "2", "3"]);
  });

  it("updates the same brand when revisited, instead of creating a second one", async () => {
    script(1, 1);
    const res = await createDraftProject(ORG, "acme.com", profile, [], PROJECT);
    expect(res).toEqual({ ok: true, projectId: PROJECT, plan: "trial" });
    expect(ops("insert", "projects")).toHaveLength(0);
    expect(ops("update", "projects")).toHaveLength(1);
  });

  it("stops at the plan's brand limit", async () => {
    script(1, 1);
    const res = await createDraftProject(ORG, "acme.com", profile);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain("Each workspace tracks one brand");
    expect(ops("insert", "projects")).toHaveLength(0);
  });

  it("keeps saved competitors on a resumed setup that has none in memory", async () => {
    script(1, 1);
    await createDraftProject(ORG, "acme.com", profile, [], PROJECT, false);
    expect(ops("delete", "competitors")).toHaveLength(0);
  });

  it("replaces competitors when the user edited the list, even down to none", async () => {
    script(1, 1);
    await createDraftProject(ORG, "acme.com", profile, [], PROJECT, true);
    expect(ops("delete", "competitors")).toHaveLength(1);
    expect(ops("insert", "competitors")).toHaveLength(0);
  });

  it("cleans the competitor list it receives", async () => {
    script();
    await createDraftProject(ORG, "acme.com", profile, [
      { name: "Rival", domain: "RIVAL.com", description: "x" },
      { name: "Rival again", domain: "rival.com", description: "" },
      { name: "", domain: "nameless.com", description: "" },
    ]);
    const rows = ops("insert", "competitors")[0].payload as { website: string }[];
    expect(rows.map((r) => r.website)).toEqual(["rival.com"]);
  });
});

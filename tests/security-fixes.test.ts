import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/server/supabase/service", () => ({ createServiceClient: () => ({}) }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

import { csvEscape } from "@/lib/reports/csv-reports";
import { jsonLdString } from "@/lib/jsonld";
import { parseSiteMeta, scrapeSiteMeta } from "@/server/onboarding/scrape";
import { orgIdForProject, requireOrgMember, requireProjectAccess } from "@/server/auth/action-guards";

describe("csvEscape", () => {
  it("neutralises spreadsheet formulas in text cells", () => {
    for (const bad of ["=HYPERLINK(\"http://evil\")", "+1+1", "-2+3", "@SUM(A1)", "\tcmd", "\rcmd"]) {
      expect(csvEscape(bad).replace(/^"/, "").startsWith("'")).toBe(true);
    }
  });
  it("leaves numbers and numeric strings alone", () => {
    expect(csvEscape(-4.5)).toBe("-4.5");
    expect(csvEscape("-4.5")).toBe("-4.5");
    expect(csvEscape("+12%")).toBe("+12%");
  });
  it("still quotes commas, quotes and newlines", () => {
    expect(csvEscape('a,"b"')).toBe('"a,""b"""');
    expect(csvEscape("=A1,2")).toBe("\"'=A1,2\"");
  });
});

describe("jsonLdString", () => {
  it("cannot close the script tag", () => {
    const out = jsonLdString({ name: "</script><script>alert(1)</script>" });
    expect(out).not.toContain("</script>");
    expect(out).not.toContain("<");
    expect(JSON.parse(out).name).toBe("</script><script>alert(1)</script>");
  });
  it("escapes line separators", () => {
    const out = jsonLdString({ v: "a\u2028b\u2029c" });
    expect(out).not.toMatch(/[\u2028\u2029]/);
    expect(JSON.parse(out).v).toBe("a\u2028b\u2029c");
  });
});

describe("onboarding scrape", () => {
  it("parses title and description", () => {
    expect(parseSiteMeta('<title> Acme </title><meta name="description" content="Widgets">')).toEqual({ title: "Acme", description: "Widgets" });
    expect(parseSiteMeta("<p>nothing</p>")).toBeNull();
  });
  it("refuses internal and non-public targets before any request", async () => {
    for (const host of ["127.0.0.1", "localhost", "169.254.169.254", "10.0.0.5:8080", "internal.local", "[::1]"]) {
      expect(await scrapeSiteMeta(host)).toBeNull();
    }
  });
});

type Row = Record<string, unknown> | null;
function fakeSupabase(opts: { user?: { id: string } | null; member?: Row; project?: Row }) {
  const builder = (row: Row) => {
    const b: Record<string, unknown> = {};
    b.select = () => b;
    b.eq = () => b;
    b.maybeSingle = async () => ({ data: row });
    return b;
  };
  return {
    auth: { getUser: async () => ({ data: { user: opts.user ?? null } }) },
    from: (table: string) => builder(table === "org_members" ? (opts.member ?? null) : (opts.project ?? null)),
  } as never;
}

describe("action guards", () => {
  it("rejects signed-out callers and non-members", async () => {
    expect((await requireOrgMember(fakeSupabase({ user: null }), "o1")).ok).toBe(false);
    expect((await requireOrgMember(fakeSupabase({ user: { id: "u1" }, member: null }), "o1")).ok).toBe(false);
    expect(await requireOrgMember(fakeSupabase({ user: { id: "u1" }, member: { role: "member" } }), "o1")).toEqual({ ok: true, userId: "u1" });
  });
  it("rejects a project that belongs to a different org than the one sent", async () => {
    const db = fakeSupabase({ user: { id: "u1" }, member: { role: "member" }, project: { org_id: "other" } });
    expect(await orgIdForProject(db, "p1")).toBe("other");
    expect((await requireProjectAccess(db, "o1", "p1")).ok).toBe(false);
    const same = fakeSupabase({ user: { id: "u1" }, member: { role: "member" }, project: { org_id: "o1" } });
    expect((await requireProjectAccess(same, "o1", "p1")).ok).toBe(true);
  });
});

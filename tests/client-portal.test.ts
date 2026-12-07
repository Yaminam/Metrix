import { describe, expect, it } from "vitest";
import { makeWorld } from "./runs-fake-db";
import { clientBrand, clientBrands, clientEmail } from "@/server/workspace/client-portal";
import { safeAdminNext } from "@/server/staff/admin-path";

const confirmed = { id: "u1", email: "Client@Brand.com", email_confirmed_at: "2026-09-01T00:00:00Z" };

function world() {
  return makeWorld({
    client_access: [
      { id: "a1", org_id: "org-a", project_id: "p1", email: "client@brand.com", revoked_at: null },
      { id: "a2", org_id: "org-a", project_id: "p2", email: "client@brand.com", revoked_at: "2026-09-10" },
      { id: "a3", org_id: "org-b", project_id: "p3", email: "client@brand.com", revoked_at: null },
      { id: "a4", org_id: "org-a", project_id: "p4", email: "client@brand.com", revoked_at: null },
      { id: "a5", org_id: "org-a", project_id: "p1", email: "someone@else.com", revoked_at: null },
    ],
    projects: [
      { id: "p1", org_id: "org-a", brand_name: "Acme", domain: "acme.com" },
      { id: "p2", org_id: "org-a", brand_name: "Revoked", domain: null },
      { id: "p3", org_id: "org-b", brand_name: "Trial brand", domain: null },
      // Access was granted by org-a, but the brand now belongs to org-c: no access.
      { id: "p4", org_id: "org-c", brand_name: "Moved", domain: null },
    ],
    orgs: [
      { id: "org-a", plan: "pro", suspended_at: null },
      { id: "org-b", plan: "trial", suspended_at: null },
      { id: "org-c", plan: "pro", suspended_at: null },
    ],
  });
}

describe("client portal access", () => {
  it("only counts a confirmed email", () => {
    expect(clientEmail(confirmed)).toBe("client@brand.com");
    expect(clientEmail({ id: "u", email: "client@brand.com", email_confirmed_at: null })).toBeNull();
    expect(clientEmail(null)).toBeNull();
  });

  it("lists only active grants on paid workspaces whose brand still belongs to them", async () => {
    const { db } = world();
    const brands = await clientBrands(db, confirmed);
    expect(brands.map((b) => b.brandName)).toEqual(["Acme"]);
    expect(await clientBrands(db, { ...confirmed, email_confirmed_at: null })).toEqual([]);
  });

  it("refuses a brand that was not shared, and records a visit to one that was", async () => {
    const { world: w, db } = world();
    expect(await clientBrand(db, confirmed, "p2")).toBeNull();
    expect(await clientBrand(db, confirmed, "p3")).toBeNull();
    expect(await clientBrand(db, { id: "x", email: "someone@else.com", email_confirmed_at: "2026-01-01" }, "p4")).toBeNull();
    const ok = await clientBrand(db, confirmed, "p1");
    expect(ok).toMatchObject({ projectId: "p1", orgId: "org-a", brandName: "Acme" });
    expect(w.tables.client_access.find((r) => r.id === "a1")!.last_seen_at).toBeTruthy();
  });

  it("lets login return to the client portal but nowhere off-site", () => {
    expect(safeAdminNext("/client")).toBe("/client");
    expect(safeAdminNext("/client/abc?x=1")).toBe("/client/abc?x=1");
    expect(safeAdminNext("/clients-evil")).toBeNull();
    expect(safeAdminNext("//evil.com/client")).toBeNull();
    expect(safeAdminNext("https://evil.com/client")).toBeNull();
    expect(safeAdminNext("/dashboard")).toBeNull();
  });
});

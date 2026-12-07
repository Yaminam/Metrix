import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeWorld, type World } from "./runs-fake-db";

let current: ReturnType<typeof makeWorld>;
vi.mock("@/server/supabase/service", () => ({ createServiceClient: () => current.db }));
vi.mock("@/server/security/rate-limit", () => ({ withinRateLimit: async () => true }));

import { bearer, generateKey, hashKey, looksLikeKey, authenticateKey } from "@/server/public-api/keys";
import { GET as listBrandsRoute } from "@/app/api/v1/brands/route";
import { GET as actionsRoute } from "@/app/api/v1/brands/[brandId]/actions/route";
import { GET as runsRoute } from "@/app/api/v1/brands/[brandId]/runs/route";

const OWN = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const key = generateKey();

function seed(over: { plan?: string; revoked?: boolean; suspended?: boolean; creatorRole?: string | null; createdBy?: string | null } = {}) {
  const createdBy = over.createdBy === undefined ? "u-admin" : over.createdBy;
  const creatorRole = over.creatorRole === undefined ? "admin" : over.creatorRole;
  current = makeWorld({
    api_keys: [{ id: "k1", org_id: "org-a", key_hash: key.hash, created_by: createdBy, revoked_at: over.revoked ? "2026-01-01" : null, last_used_at: null }],
    org_members: creatorRole ? [{ org_id: "org-a", user_id: "u-admin", role: creatorRole }] : [],
    orgs: [
      { id: "org-a", plan: over.plan ?? "pro", suspended_at: over.suspended ? "2026-01-01" : null },
      { id: "org-b", plan: "pro", suspended_at: null },
    ],
    projects: [
      { id: OWN, org_id: "org-a", brand_name: "Acme", domain: "acme.com", country: "IN", created_at: "2026-01-01" },
      { id: OTHER, org_id: "org-b", brand_name: "Rival", domain: "rival.com", country: "IN", created_at: "2026-01-02" },
    ],
    actions: [{ id: "a1", org_id: "org-a", project_id: OWN, title: "Get listed on G2", fix_type: "get_listed", status: "shipped", prompt_ids: [], competitor: null, created_at: "2026-02-01" }],
    action_measurements: [
      { action_id: "a1", kind: "baseline", offset_days: 0, status: "done", result: { answers: 4, mentionRate: 25, competitorRate: null, perPrompt: {} } },
      { action_id: "a1", kind: "remeasure", offset_days: 7, status: "done", result: { answers: 4, mentionRate: 75, competitorRate: null, perPrompt: {} } },
    ],
    runs: [],
    run_changes: [],
  });
  return current.world as World;
}

const req = (path: string, auth: string | null = `Bearer ${key.key}`) => new Request(`http://localhost/api/v1${path}`, { headers: auth ? { authorization: auth } : {} });
const params = (brandId: string) => ({ params: Promise.resolve({ brandId }) });

beforeEach(() => {
  seed();
});

describe("API keys", () => {
  it("generates keys that are only stored as a hash", () => {
    const k = generateKey();
    expect(looksLikeKey(k.key)).toBe(true);
    expect(k.hash).toBe(hashKey(k.key));
    expect(k.hash).not.toContain(k.key.slice(4));
    expect(k.prefix).toBe(k.key.slice(0, 12));
    expect(bearer("Bearer abc")).toBe("abc");
    expect(bearer("Basic abc")).toBeNull();
  });

  it("refuses missing, unknown, revoked and free-plan keys, and records use", async () => {
    expect(await authenticateKey(current.db, null)).toMatchObject({ ok: false, status: 401 });
    expect(await authenticateKey(current.db, `Bearer ${generateKey().key}`)).toMatchObject({ ok: false, status: 401 });
    const w = seed();
    expect(await authenticateKey(current.db, `Bearer ${key.key}`)).toEqual({ ok: true, orgId: "org-a", keyId: "k1" });
    expect(w.tables.api_keys[0].last_used_at).toBeTruthy();
    seed({ revoked: true });
    expect(await authenticateKey(current.db, `Bearer ${key.key}`)).toMatchObject({ ok: false, status: 401 });
    seed({ plan: "trial" });
    expect(await authenticateKey(current.db, `Bearer ${key.key}`)).toMatchObject({ ok: false, status: 403 });
    seed({ suspended: true });
    expect(await authenticateKey(current.db, `Bearer ${key.key}`)).toMatchObject({ ok: false, status: 403 });
  });

  it("stops working once its creator is no longer an owner or admin of the workspace", async () => {
    seed({ creatorRole: "owner" });
    expect(await authenticateKey(current.db, `Bearer ${key.key}`)).toMatchObject({ ok: true });
    seed({ creatorRole: null }); // removed or left
    expect(await authenticateKey(current.db, `Bearer ${key.key}`)).toMatchObject({ ok: false, status: 401 });
    seed({ creatorRole: "member" }); // demoted
    expect(await authenticateKey(current.db, `Bearer ${key.key}`)).toMatchObject({ ok: false, status: 401 });
    seed({ createdBy: null }); // account deleted
    expect(await authenticateKey(current.db, `Bearer ${key.key}`)).toMatchObject({ ok: false, status: 401 });
  });
});

describe("/api/v1", () => {
  it("lists only the key's own brands", async () => {
    const res = await listBrandsRoute(req("/brands"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { data: { id: string; name: string }[] };
    expect(body.data.map((b) => b.name)).toEqual(["Acme"]);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("returns 401 without a key", async () => {
    expect((await listBrandsRoute(req("/brands", null))).status).toBe(401);
  });

  it("never serves another workspace's brand, and says 404 rather than 403", async () => {
    const res = await actionsRoute(req(`/brands/${OTHER}/actions`), params(OTHER));
    expect(res.status).toBe(404);
    expect((await runsRoute(req("/brands/not-a-uuid/runs"), params("not-a-uuid"))).status).toBe(404);
  });

  it("returns actions with their measured before/after", async () => {
    const res = await actionsRoute(req(`/brands/${OWN}/actions`), params(OWN));
    const body = (await res.json()) as { data: { title: string; result: unknown }[] };
    expect(body.data[0]).toMatchObject({ title: "Get listed on G2", result: { before_pct: 25, after_pct: 75, delta_points: 50, after_days: 7 } });
  });

  it("validates query parameters", async () => {
    expect((await runsRoute(req(`/brands/${OWN}/runs?limit=500`), params(OWN))).status).toBe(400);
    expect((await runsRoute(req(`/brands/${OWN}/runs?limit=5`), params(OWN))).status).toBe(200);
  });
});

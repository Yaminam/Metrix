import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeWorld } from "./runs-fake-db";

let current: ReturnType<typeof makeWorld>;
vi.mock("@/server/supabase/service", () => ({ createServiceClient: () => current.db }));
vi.mock("@/server/security/rate-limit", () => ({ withinRateLimit: async () => true }));

import { generateKey } from "@/server/public-api/keys";
import { negotiateVersion } from "@/server/mcp/server";
import { GET, POST } from "@/app/api/mcp/route";

const OWN = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const key = generateKey();

beforeEach(() => {
  current = makeWorld({
    api_keys: [{ id: "k1", org_id: "org-a", key_hash: key.hash, created_by: "u-admin", revoked_at: null, last_used_at: null }],
    // A key works only while its creator is an owner or admin of the workspace.
    org_members: [{ org_id: "org-a", user_id: "u-admin", role: "admin" }],
    orgs: [{ id: "org-a", plan: "pro", suspended_at: null }],
    projects: [
      { id: OWN, org_id: "org-a", brand_name: "Acme", domain: "acme.com", country: "IN", created_at: "2026-01-01" },
      { id: OTHER, org_id: "org-b", brand_name: "Rival", domain: "rival.com", country: "IN", created_at: "2026-01-02" },
    ],
    actions: [],
    action_measurements: [],
  });
});

const call = (body: unknown, auth: string | null = `Bearer ${key.key}`) =>
  POST(new Request("http://localhost/api/mcp", { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...(auth ? { authorization: auth } : {}) }, body: typeof body === "string" ? body : JSON.stringify(body) }));
const rpc = async (method: string, params?: unknown, id: number = 1) => (await (await call({ jsonrpc: "2.0", id, method, params })).json()) as { result?: Record<string, unknown>; error?: { code: number } };

describe("MCP server", () => {
  it("requires the API key", async () => {
    const res = await call({ jsonrpc: "2.0", id: 1, method: "initialize" }, null);
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toContain("Bearer");
  });

  it("completes the handshake and negotiates the protocol version", async () => {
    const r = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } });
    expect(r.result).toMatchObject({ protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "haylow" } });
    expect(negotiateVersion("1999-01-01")).toBe("2025-11-25");
    const note = await call({ jsonrpc: "2.0", method: "notifications/initialized" });
    expect(note.status).toBe(202);
  });

  it("lists read-only tools", async () => {
    const r = await rpc("tools/list");
    const tools = (r.result as { tools: { name: string; annotations: { readOnlyHint: boolean } }[] }).tools;
    expect(tools.map((t) => t.name)).toEqual(["list_brands", "get_brand_metrics", "get_prompt_visibility", "get_recent_runs", "get_actions"]);
    expect(tools.every((t) => t.annotations.readOnlyHint)).toBe(true);
  });

  it("calls a tool and returns text and structured content, scoped to the key's workspace", async () => {
    const r = await rpc("tools/call", { name: "list_brands", arguments: {} });
    expect(r.result).toMatchObject({ isError: false, structuredContent: { items: [{ id: OWN, name: "Acme" }] } });
    expect(JSON.parse(((r.result as { content: { text: string }[] }).content[0]).text)).toHaveLength(1);

    const other = await rpc("tools/call", { name: "get_actions", arguments: { brand_id: OTHER } });
    expect(other.result).toMatchObject({ isError: true, content: [{ text: "Brand not found." }] });
  });

  it("reports bad input as a tool error and unknown methods as JSON-RPC errors", async () => {
    expect((await rpc("tools/call", { name: "get_brand_metrics", arguments: { brand_id: OWN, window: 5 } })).result).toMatchObject({ isError: true });
    expect((await rpc("tools/call", { name: "nope", arguments: {} })).error).toMatchObject({ code: -32602 });
    expect((await rpc("resources/list")).error).toMatchObject({ code: -32601 });
    expect((await call("{not json")).status).toBe(400);
    expect((await call([{ jsonrpc: "2.0", id: 1, method: "ping" }])).status).toBe(400);
    expect(GET().status).toBe(405);
  });
});

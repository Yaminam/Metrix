import "server-only";
import { SITE_NAME } from "@/config/site";
import type { ApiContext } from "@/server/public-api/handler";
import { ApiError, brandFor } from "@/server/public-api/handler";
import { brandActions, brandMetrics, brandPrompts, brandRuns, listBrands } from "@/server/public-api/data";

/**
 * A minimal, stateless MCP server (Model Context Protocol, "Streamable HTTP" transport, JSON responses).
 * It lets AI assistants read a workspace's AI visibility data with the same read-only API keys as /api/v1.
 * Implemented directly (initialize, ping, tools/list, tools/call) rather than through the SDK: the surface
 * is small and every request is authorised before it reaches here.
 * Spec: https://modelcontextprotocol.io/specification
 */

export const SUPPORTED_PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"] as const;
export const SERVER_INFO = { name: "haylow", title: SITE_NAME, version: "1.0.0" };

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
export type RpcRequest = { jsonrpc: "2.0"; id?: string | number | null; method: string; params?: Record<string, unknown> };
export type RpcResponse = { jsonrpc: "2.0"; id: string | number | null; result?: unknown; error?: { code: number; message: string } };

const BRAND_ID = { type: "string", description: "Brand id from list_brands." };
const WINDOW = { type: "integer", enum: [7, 30, 90], description: "Days of data (default 30)." };

type Tool = {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  run: (ctx: ApiContext, args: Record<string, unknown>) => Promise<unknown>;
};

function windowArg(args: Record<string, unknown>): number {
  const w = args.window === undefined ? 30 : Number(args.window);
  if (![7, 30, 90].includes(w)) throw new ApiError(400, "window must be 7, 30 or 90.");
  return w;
}
const brandArg = (args: Record<string, unknown>) => {
  if (typeof args.brand_id !== "string") throw new ApiError(400, "brand_id is required.");
  return args.brand_id;
};

export const TOOLS: Tool[] = [
  {
    name: "list_brands",
    title: "List brands",
    description: "The brands tracked in this Metrix workspace, with their ids. Call this first to get a brand_id.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: (ctx) => listBrands(ctx),
  },
  {
    name: "get_brand_metrics",
    title: "Brand AI visibility",
    description:
      "How often AI assistants (ChatGPT, Gemini, Claude, Perplexity, Grok, ...) mention the brand: visibility % of answers, share of voice among competitors, rank, average position, sentiment, per-engine breakdown and most-cited sources.",
    inputSchema: { type: "object", properties: { brand_id: BRAND_ID, window: WINDOW }, required: ["brand_id"], additionalProperties: false },
    run: async (ctx, args) => brandMetrics(ctx, await brandFor(ctx, brandArg(args)), windowArg(args)),
  },
  {
    name: "get_prompt_visibility",
    title: "Visibility per prompt",
    description: "For each tracked buyer question (prompt), how often AI answers mention the brand and at what position.",
    inputSchema: { type: "object", properties: { brand_id: BRAND_ID, window: WINDOW }, required: ["brand_id"], additionalProperties: false },
    run: async (ctx, args) => brandPrompts(ctx, await brandFor(ctx, brandArg(args)), windowArg(args)),
  },
  {
    name: "get_recent_runs",
    title: "Recent checks and what changed",
    description: "Recent visibility checks for the brand and, for each, what changed since the previous one (visibility, prompts won or lost, competitor moves, sources).",
    inputSchema: {
      type: "object",
      properties: { brand_id: BRAND_ID, limit: { type: "integer", minimum: 1, maximum: 50, description: "How many runs (default 10)." } },
      required: ["brand_id"],
      additionalProperties: false,
    },
    run: async (ctx, args) => {
      const limit = args.limit === undefined ? 10 : Number(args.limit);
      if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw new ApiError(400, "limit must be between 1 and 50.");
      return brandRuns(ctx, (await brandFor(ctx, brandArg(args))).id, limit);
    },
  },
  {
    name: "get_actions",
    title: "Actions and their measured effect",
    description: "The work planned or shipped to improve the brand's AI visibility, and for shipped actions the measured before/after on their prompts.",
    inputSchema: { type: "object", properties: { brand_id: BRAND_ID }, required: ["brand_id"], additionalProperties: false },
    run: async (ctx, args) => brandActions(ctx, (await brandFor(ctx, brandArg(args))).id),
  },
];

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

export function negotiateVersion(requested: unknown): string {
  return typeof requested === "string" && (SUPPORTED_PROTOCOL_VERSIONS as readonly string[]).includes(requested) ? requested : SUPPORTED_PROTOCOL_VERSIONS[0];
}

const ok = (id: RpcRequest["id"], result: unknown): RpcResponse => ({ jsonrpc: "2.0", id: id ?? null, result });
const err = (id: RpcRequest["id"], code: number, message: string): RpcResponse => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

/** Handles one JSON-RPC message. Returns null for notifications (no reply is sent). */
export async function handleMcpMessage(ctx: ApiContext, msg: unknown): Promise<RpcResponse | null> {
  if (!msg || typeof msg !== "object" || Array.isArray(msg)) return err(null, -32600, "Invalid request");
  const m = msg as RpcRequest;
  if (m.jsonrpc !== "2.0" || typeof m.method !== "string") return err(m.id, -32600, "Invalid request");
  const isNotification = m.id === undefined;
  if (isNotification) return null;

  switch (m.method) {
    case "initialize":
      return ok(m.id, {
        protocolVersion: negotiateVersion(m.params?.protocolVersion),
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions:
          "Read-only access to one Metrix workspace. Start with list_brands to get brand ids. Visibility = % of AI answers that mention the brand; share of voice = the brand's share of all brand mentions.",
      });
    case "ping":
      return ok(m.id, {});
    case "tools/list":
      return ok(m.id, { tools: TOOLS.map((t) => ({ name: t.name, title: t.title, description: t.description, inputSchema: t.inputSchema, annotations: READ_ONLY })) });
    case "tools/call": {
      const name = m.params?.name;
      const tool = TOOLS.find((t) => t.name === name);
      if (!tool) return err(m.id, -32602, `Unknown tool: ${String(name)}`);
      const args = (m.params?.arguments ?? {}) as Record<string, unknown>;
      if (typeof args !== "object" || Array.isArray(args)) return err(m.id, -32602, "arguments must be an object");
      try {
        const data = (await tool.run(ctx, args)) as Json;
        const structured = Array.isArray(data) ? { items: data } : data;
        return ok(m.id, { content: [{ type: "text", text: JSON.stringify(data) }], structuredContent: structured, isError: false });
      } catch (e) {
        // Input and not-found problems are tool errors the model can see and correct; anything else is hidden.
        const message = e instanceof ApiError ? e.message : "Something went wrong reading Metrix. Please try again.";
        if (!(e instanceof ApiError)) console.error(`mcp tool ${tool.name} failed:`, e instanceof Error ? e.message : e);
        return ok(m.id, { content: [{ type: "text", text: message }], isError: true });
      }
    }
    default:
      return err(m.id, -32601, `Method not found: ${m.method}`);
  }
}

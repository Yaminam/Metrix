import { createServiceClient } from "@/server/supabase/service";
import { withinRateLimit } from "@/server/security/rate-limit";
import { authenticateKey } from "@/server/public-api/keys";
import { API_RATE_PER_HOUR } from "@/server/public-api/handler";
import { handleMcpMessage } from "@/server/mcp/server";

// Remote MCP server (Streamable HTTP, stateless, JSON responses). Auth: the workspace's read-only API key,
// "Authorization: Bearer vos_...". See docs/api.md.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEADERS = { "cache-control": "no-store", "content-type": "application/json" };
const MAX_BODY = 64 * 1024;

function unauthorized(message: string, status: 401 | 403) {
  return new Response(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32001, message } }), {
    status,
    headers: { ...HEADERS, "www-authenticate": 'Bearer realm="visibility-os"' },
  });
}

export async function POST(request: Request) {
  const db = createServiceClient();
  const auth = await authenticateKey(db, request.headers.get("authorization"));
  if (!auth.ok) return unauthorized(auth.error, auth.status);
  if (!(await withinRateLimit(`api:${auth.keyId}`, API_RATE_PER_HOUR, 3600))) {
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32002, message: "Rate limit reached." } }), { status: 429, headers: HEADERS });
  }

  const raw = await request.text();
  if (raw.length > MAX_BODY) return new Response(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Request too large" } }), { status: 413, headers: HEADERS });
  let msg: unknown;
  try {
    msg = JSON.parse(raw);
  } catch {
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }), { status: 400, headers: HEADERS });
  }
  // Batches were removed from the protocol (2025-06-18); refuse them clearly.
  if (Array.isArray(msg)) return new Response(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Batch requests are not supported" } }), { status: 400, headers: HEADERS });

  const reply = await handleMcpMessage({ db, orgId: auth.orgId, keyId: auth.keyId, url: new URL(request.url) }, msg);
  // Notifications and responses from the client get 202 Accepted with no body.
  if (!reply) return new Response(null, { status: 202 });
  return new Response(JSON.stringify(reply), { status: 200, headers: HEADERS });
}

/** No server-initiated stream: this server only answers requests. */
export function GET() {
  return new Response(null, { status: 405, headers: { allow: "POST" } });
}

/** Stateless: there is no session to end. */
export function DELETE() {
  return new Response(null, { status: 405, headers: { allow: "POST" } });
}

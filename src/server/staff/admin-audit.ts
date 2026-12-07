import { headers } from "next/headers";
import { createServiceClient } from "@/server/supabase/service";
import { clientIpFromHeaders } from "@/server/security/client-ip";

// Shared by every staff mutation (org ops, content, anything future) so
// there is exactly one writer for admin_audit_log - never a second,
// drift-prone copy of the insert shape.
async function requestContext() {
  try {
    const h = await headers();
    return {
      ip: clientIpFromHeaders(h),
      user_agent: h.get("user-agent"),
      // Only a real upstream id - never a generated stand-in.
      request_id: h.get("x-request-id") ?? h.get("x-vercel-id") ?? h.get("cf-ray") ?? null,
    };
  } catch {
    // Outside a request (cron, scripts): no context to record.
    return { ip: null, user_agent: null, request_id: null };
  }
}

export async function logAdminAction(
  actorEmail: string,
  orgId: string | null,
  action: string,
  detail?: Record<string, unknown>,
) {
  const service = createServiceClient();
  // System-initiated actions (automatic downgrades) aren't tied to whoever's request triggered them.
  const ctx = actorEmail === "system" ? { ip: null, user_agent: null, request_id: null } : await requestContext();
  await service.from("admin_audit_log").insert({ actor_email: actorEmail, org_id: orgId, action, detail: detail ?? null, ...ctx });
}

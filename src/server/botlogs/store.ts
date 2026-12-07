import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { StreamResult } from "@/server/botlogs/stream";

// Persistence for an upload's aggregated counts. Uses the service client and must only be
// called after the caller has been authorized for the project. The upload row and all its
// counts are written by ONE database function (bot_logs_save_upload): a single transaction,
// serialised per project, so nothing is ever half saved and two uploads cannot interfere.

export function safeFilename(raw: string): string {
  const cleaned = raw.normalize("NFKC").replace(/[\u0000-\u001F\u007F-\u009F/\\]/g, "").replace(/\s+/g, " ").trim().slice(0, 120);
  return cleaned || "log";
}

export type SaveOutcome = { status: "saved"; uploadId: string } | { status: "duplicate"; uploadId: string };

/**
 * Stores one upload. Different files ADD to each other; the exact same file (same SHA-256 of
 * the decompressed content) is refused as a duplicate and nothing changes.
 */
export async function saveUpload(
  service: SupabaseClient,
  ctx: { projectId: string; orgId: string; userId: string; filename: string },
  result: StreamResult,
): Promise<SaveOutcome> {
  const { data, error } = await service.rpc("bot_logs_save_upload", {
    p_project: ctx.projectId,
    p_org: ctx.orgId,
    p_user: ctx.userId,
    p_filename: safeFilename(ctx.filename),
    p_format: result.format,
    p_lines_total: result.linesTotal,
    p_lines_matched: result.linesMatched,
    p_period_from: result.periodFrom,
    p_period_to: result.periodTo,
    p_sha: result.contentSha256,
    p_rows: result.rows,
  });
  if (error || !data) throw new Error("Could not save the upload");
  const out = data as { status?: string; upload_id?: string };
  if ((out.status !== "saved" && out.status !== "duplicate") || !out.upload_id) throw new Error("Could not save the upload");
  return { status: out.status, uploadId: out.upload_id };
}

import { describe, expect, it, vi } from "vitest";
import { safeFilename, saveUpload } from "@/server/botlogs/store";
import type { StreamResult } from "@/server/botlogs/stream";

const result = (over: Partial<StreamResult> = {}): StreamResult => ({
  rows: [{ day: "2026-10-10", bot: "GPTBot", category: "training", path: "/a", status_class: 2, hits: 3 }],
  linesTotal: 10,
  linesParsed: 9,
  linesMatched: 3,
  linesOutOfRange: 0,
  periodFrom: "2026-10-10",
  periodTo: "2026-10-10",
  pathsCapped: false,
  rowsCapped: false,
  format: "combined",
  linesSkippedLong: 0,
  contentSha256: "a".repeat(64),
  ...over,
});

const ctx = { projectId: "p1", orgId: "o1", userId: "u1", filename: "access.log" };
const client = (rpc: ReturnType<typeof vi.fn>) => ({ rpc }) as never;

describe("saveUpload", () => {
  it("writes the upload and its counts with one database call", async () => {
    const rpc = vi.fn(async () => ({ data: { status: "saved", upload_id: "up1" }, error: null }));
    const out = await saveUpload(client(rpc), ctx, result());
    expect(out).toEqual({ status: "saved", uploadId: "up1" });
    expect(rpc).toHaveBeenCalledTimes(1);
    const [fn, args] = rpc.mock.calls[0] as unknown as [string, Record<string, unknown>];
    expect(fn).toBe("bot_logs_save_upload");
    expect(args).toMatchObject({ p_project: "p1", p_org: "o1", p_user: "u1", p_sha: "a".repeat(64), p_format: "combined", p_lines_total: 10, p_lines_matched: 3, p_period_from: "2026-10-10" });
    expect(args.p_rows).toEqual(result().rows);
  });
  it("passes a duplicate through", async () => {
    const rpc = vi.fn(async () => ({ data: { status: "duplicate", upload_id: "up0" }, error: null }));
    expect(await saveUpload(client(rpc), ctx, result())).toEqual({ status: "duplicate", uploadId: "up0" });
  });
  it("throws a generic error when the database refuses, without leaking its message", async () => {
    const rpc = vi.fn(async () => ({ data: null, error: { message: 'duplicate key value violates unique constraint "bot_log_uploads_project_sha_key"' } }));
    await expect(saveUpload(client(rpc), ctx, result())).rejects.toThrow("Could not save the upload");
    await expect(saveUpload(client(rpc), ctx, result())).rejects.not.toThrow(/constraint|violates/);
  });
  it("throws on an unexpected reply shape", async () => {
    for (const data of [{}, { status: "weird", upload_id: "x" }, { status: "saved" }, null]) {
      const rpc = vi.fn(async () => ({ data, error: null }));
      await expect(saveUpload(client(rpc), ctx, result())).rejects.toThrow("Could not save the upload");
    }
  });
  it("sends a sanitised file name", async () => {
    const rpc = vi.fn(async () => ({ data: { status: "saved", upload_id: "u" }, error: null }));
    await saveUpload(client(rpc), { ...ctx, filename: "../../etc/passwd\u0000.log" }, result());
    const args = (rpc.mock.calls[0] as unknown as [string, Record<string, unknown>])[1];
    expect(args.p_filename).not.toMatch(/[\\/\u0000]/);
    expect(safeFilename("")).toBe("log");
    expect(safeFilename("x".repeat(500)).length).toBe(120);
  });
});

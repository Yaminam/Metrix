import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireProjectAccess } from "@/server/auth/action-guards";
import { withinRateLimit } from "@/server/security/rate-limit";
import { createClient } from "@/server/supabase/server";
import { createServiceClient } from "@/server/supabase/service";
import { CRAWLER_UPGRADE_MESSAGE, crawlerAnalyticsAllowed } from "@/lib/reports/plan-gate";
import { LogStreamError, MAX_UPLOAD_BYTES, processLogStream } from "@/server/botlogs/stream";
import { saveUpload } from "@/server/botlogs/store";

// Server Actions are capped at 1 MB by default, so log files come in through a Route
// Handler. The body is read as a stream: it is never held in memory as a whole, and the
// file itself is never stored. Only aggregated counts are kept (see 0061_bot_logs.sql).

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UPLOADS_PER_HOUR = 30;
const ALLOWED_NAME = /\.(log|txt|gz|csv|ndjson|json)$/i;

const fail = (status: number, error: string, code: string) => NextResponse.json({ ok: false, error, code }, { status });

const STREAM_ERRORS: Record<string, [number, string]> = {
  too_large: [413, "That file is too large. Upload 25 MB or less, ideally a log filtered to AI crawlers (see the tip on this page)."],
  too_large_expanded: [413, "That file is too large once unpacked. Filter the log to AI crawlers first (see the tip on this page)."],
  binary: [422, "That does not look like a text log file."],
  bad_gzip: [422, "We could not unpack that file. Upload the .log, or a valid .gz."],
  timeout: [422, "That file took too long to read. Filter the log to AI crawlers first (see the tip on this page)."],
  no_lines: [422, "That file is empty."],
};

async function* iterate(body: ReadableStream<Uint8Array>): AsyncGenerator<Uint8Array> {
  const reader = body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      if (value) yield value;
    }
  } finally {
    reader.releaseLock();
  }
}

export async function POST(request: Request) {
  const url = new URL(request.url);
  const orgId = url.searchParams.get("orgId") ?? "";
  const projectId = url.searchParams.get("projectId") ?? "";
  const filename = url.searchParams.get("filename") ?? "";
  if (!UUID.test(orgId) || !UUID.test(projectId)) return fail(400, "That upload could not be read.", "bad_request");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail(401, "Please sign in again.", "unauthorized");

  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) return fail(403, "You don't have access to this brand.", "forbidden");

  const { data: org } = await supabase.from("orgs").select("plan").eq("id", orgId).maybeSingle();
  if (!crawlerAnalyticsAllowed(org?.plan as string | undefined)) return fail(403, CRAWLER_UPGRADE_MESSAGE, "upgrade");

  // Every attempt counts, valid or not, so a month of daily logs (up to 30 files) still fits in an hour.
  if (!(await withinRateLimit(`botlog-upload:${user.id}`, UPLOADS_PER_HOUR, 3600))) return fail(429, "You have uploaded a lot in the last hour. Please try again later.", "rate_limited");

  const declared = Number(request.headers.get("content-length") ?? "");
  if (Number.isFinite(declared) && declared > MAX_UPLOAD_BYTES) return fail(413, STREAM_ERRORS.too_large[1], "too_large");
  if (filename && !ALLOWED_NAME.test(filename)) return fail(415, "Upload a .log, .txt, .csv, .ndjson or .gz file.", "unsupported");
  if (!request.body) return fail(400, "That upload could not be read.", "bad_request");

  let result;
  try {
    result = await processLogStream(iterate(request.body));
  } catch (e) {
    if (e instanceof LogStreamError) {
      const [status, message] = STREAM_ERRORS[e.code] ?? [422, "We could not read that file."];
      return fail(status, message, e.code);
    }
    return fail(422, "We could not read that file.", "unreadable");
  }

  if (result.linesParsed === 0) {
    return fail(422, "We could not find access log lines in that file. Supported: nginx and Apache logs, Cloudflare Logpush and JSON lines, and CSV with path, user agent, status and time columns.", "unrecognised");
  }
  if (result.rows.length === 0) {
    return NextResponse.json({
      ok: true,
      stored: false,
      linesTotal: result.linesTotal,
      linesParsed: result.linesParsed,
      linesMatched: 0,
      linesSkippedLong: result.linesSkippedLong,
      linesOutOfRange: result.linesOutOfRange,
      periodFrom: result.periodFrom,
      periodTo: result.periodTo,
    });
  }

  let outcome;
  try {
    outcome = await saveUpload(createServiceClient(), { projectId, orgId, userId: user.id, filename }, result);
  } catch {
    return fail(500, "Something went wrong saving the counts. Please try again in a moment.", "save_failed");
  }
  if (outcome.status === "duplicate") {
    return fail(409, "This exact file was already uploaded, so nothing was added. Upload a different log (another day, another server) to add to your counts.", "duplicate");
  }
  revalidatePath(`/orgs/${orgId}/projects/${projectId}/ai-crawlers`);
  return NextResponse.json({
    ok: true,
    stored: true,
    format: result.format,
    linesTotal: result.linesTotal,
    linesParsed: result.linesParsed,
    linesMatched: result.linesMatched,
    periodFrom: result.periodFrom,
    periodTo: result.periodTo,
    pathsCapped: result.pathsCapped,
    rowsCapped: result.rowsCapped,
    linesSkippedLong: result.linesSkippedLong,
    linesOutOfRange: result.linesOutOfRange,
  });
}

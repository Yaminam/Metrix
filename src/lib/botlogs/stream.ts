import { createHash } from "node:crypto";
import { Readable } from "node:stream";
import { createGunzip } from "node:zlib";
import { Aggregator, type AggregateResult } from "@/lib/botlogs/aggregate";
import { LineParser, MAX_LINE_BYTES } from "@/lib/botlogs/parse";

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
/** Decompressed ceiling: a small .gz must not expand into an unbounded stream (zip bomb). */
export const MAX_DECOMPRESSED_BYTES = 100 * 1024 * 1024;
export const MAX_PROCESSING_MS = 60_000;

export type StreamFailure = "too_large" | "too_large_expanded" | "binary" | "bad_gzip" | "timeout" | "no_lines";

export class LogStreamError extends Error {
  constructor(public code: StreamFailure) {
    super(code);
    this.name = "LogStreamError";
  }
}

export type StreamOptions = {
  maxRawBytes?: number;
  maxDecompressedBytes?: number;
  maxMs?: number;
  /** Clock for the processing deadline (tests). */
  now?: () => number;
  /** Clock for the accepted log-date window (tests). */
  logNow?: () => number;
};

export type StreamResult = AggregateResult & {
  format: LineParser["detectedFormat"];
  linesSkippedLong: number;
  /** SHA-256 of the decompressed log, so the exact same file cannot be counted twice. */
  contentSha256: string;
};

/** Rejects with a timeout error if `p` does not settle before `ms`; a body that stops sending cannot hang the request. */
function withDeadline<T>(p: Promise<T>, ms: number): Promise<T> {
  if (ms <= 0) return Promise.reject(new LogStreamError("timeout"));
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new LogStreamError("timeout")), ms);
  });
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer));
}

async function* withRawLimit(source: AsyncIterable<Uint8Array>, max: number): AsyncGenerator<Uint8Array> {
  let total = 0;
  for await (const chunk of source) {
    total += chunk.byteLength;
    if (total > max) throw new LogStreamError("too_large");
    yield chunk;
  }
}

function looksBinary(sample: Uint8Array): boolean {
  if (sample.length === 0) return false;
  let bad = 0;
  for (const b of sample) {
    if (b === 0) return true;
    if (b < 9 || (b > 13 && b < 32)) bad++;
  }
  return bad / sample.length > 0.1;
}

/**
 * Reads a log as a stream, line by line, never holding the whole file. Returns aggregated
 * AI-crawler counts. Throws LogStreamError for oversize, expanded-oversize, binary, broken
 * gzip and timeout.
 */
export async function processLogStream(source: AsyncIterable<Uint8Array>, opts: StreamOptions = {}): Promise<StreamResult> {
  const maxRaw = opts.maxRawBytes ?? MAX_UPLOAD_BYTES;
  const maxOut = opts.maxDecompressedBytes ?? MAX_DECOMPRESSED_BYTES;
  const maxMs = opts.maxMs ?? MAX_PROCESSING_MS;
  const now = opts.now ?? Date.now;
  const started = now();

  // Peek the first chunk to detect gzip by magic bytes.
  const limited = withRawLimit(source, maxRaw);
  const iterator = limited[Symbol.asyncIterator]();
  // Buffer until two bytes are known (a first chunk may be 0 or 1 bytes long) to look for the gzip magic.
  const headParts: Uint8Array[] = [];
  let headLen = 0;
  let sourceDone = false;
  while (headLen < 2 && !sourceDone) {
    const n = await withDeadline(iterator.next(), maxMs - (now() - started));
    if (n.done) sourceDone = true;
    else if (n.value.byteLength > 0) {
      headParts.push(n.value);
      headLen += n.value.byteLength;
    }
  }
  if (headLen === 0) throw new LogStreamError("no_lines");
  const head = headParts.length === 1 ? headParts[0] : Buffer.concat(headParts);
  const isGzip = head.length >= 2 && head[0] === 0x1f && head[1] === 0x8b;

  async function* rest(): AsyncGenerator<Uint8Array> {
    yield head;
    if (sourceDone) return;
    for (;;) {
      const n = await iterator.next();
      if (n.done) return;
      yield n.value;
    }
  }

  let chunks: AsyncIterable<Uint8Array> = rest();
  let feeder: Readable | null = null;
  let gunzip: ReturnType<typeof createGunzip> | null = null;
  if (isGzip) {
    gunzip = createGunzip();
    feeder = Readable.from(chunks, { objectMode: false });
    const g = gunzip;
    feeder.on("error", (e) => g.destroy(e));
    feeder.pipe(gunzip);
    chunks = gunzip as unknown as AsyncIterable<Uint8Array>;
  }

  const parser = new LineParser();
  const agg = new Aggregator({ now: opts.logNow });
  const hash = createHash("sha256");
  const decoder = new TextDecoder("utf-8", { fatal: false });
  let carry = "";
  let skipping = false;
  let skippedLong = 0;
  let outBytes = 0;
  let sniffed = false;

  const handleLine = (line: string) => {
    if (line.length === 0 || line === "\r") return;
    agg.countLine();
    const hit = parser.parse(line);
    if (hit) agg.add(hit);
  };

  const chunkIterator = chunks[Symbol.asyncIterator]();
  try {
    for (;;) {
      const next = await withDeadline(chunkIterator.next(), maxMs - (now() - started));
      if (next.done) break;
      const chunk = next.value;
      hash.update(chunk);
      outBytes += chunk.byteLength;
      if (outBytes > maxOut) throw new LogStreamError("too_large_expanded");
      if (now() - started > maxMs) throw new LogStreamError("timeout");
      if (!sniffed) {
        sniffed = true;
        if (looksBinary(chunk.subarray(0, 8192))) throw new LogStreamError("binary");
      }
      const text = decoder.decode(chunk, { stream: true });
      let start = 0;
      for (;;) {
        const idx = text.indexOf("\n", start);
        if (idx < 0) break;
        if (skipping) {
          skipping = false;
          skippedLong++;
          agg.countLine();
        } else {
          const line = carry + text.slice(start, idx);
          carry = "";
          if (line.length > MAX_LINE_BYTES) {
            skippedLong++;
            agg.countLine();
          } else handleLine(line);
        }
        start = idx + 1;
      }
      if (!skipping) {
        carry += text.slice(start);
        if (carry.length > MAX_LINE_BYTES) {
          skipping = true;
          carry = "";
        }
      }
    }
  } catch (e) {
    if (e instanceof LogStreamError) throw e;
    // zlib errors (bad header, truncated stream) and read failures.
    throw new LogStreamError(isGzip ? "bad_gzip" : "binary");
  } finally {
    // Stop reading (and decompressing) as soon as we are done or gave up.
    feeder?.destroy();
    gunzip?.destroy();
    void chunkIterator.return?.(undefined)?.catch?.(() => undefined);
  }
  if (!skipping && carry) handleLine(carry);
  else if (skipping) {
    skippedLong++;
    agg.countLine();
  }
  if (agg.linesTotal === 0) throw new LogStreamError("no_lines");

  const result = agg.result();
  return { ...result, format: parser.detectedFormat, linesSkippedLong: skippedLong, contentSha256: hash.digest("hex") };
}

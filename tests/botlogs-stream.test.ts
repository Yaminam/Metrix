import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { Aggregator, MAX_PATHS_PER_UPLOAD, OTHER_PATH, statusClass, utcDay } from "@/lib/botlogs/aggregate";
import { LogStreamError, processLogStream } from "@/server/botlogs/stream";

// The fixtures are dated 10 Oct 2026, so the accepted-date window is pinned to just after it.
const FIXED_NOW = () => Date.UTC(2026, 9, 12);
const run = (source: AsyncIterable<Uint8Array>, opts: Parameters<typeof processLogStream>[1] = {}) => processLogStream(source, { logNow: FIXED_NOW, ...opts });

const GPT = "Mozilla/5.0; compatible; GPTBot/1.1";
const CLAUDE = "compatible; ClaudeBot/1.0";
const line = (path: string, status: number, ua: string, time = "10/Oct/2026:13:55:36 +0000", ip = "203.0.113.7") =>
  `${ip} - - [${time}] "GET ${path} HTTP/1.1" ${status} 100 "-" "${ua}"`;

async function* chunked(text: string | Uint8Array, size = 64): AsyncGenerator<Uint8Array> {
  const bytes = typeof text === "string" ? new TextEncoder().encode(text) : text;
  for (let i = 0; i < bytes.length; i += size) yield bytes.subarray(i, i + size);
}

const codeOf = async (p: Promise<unknown>) => {
  try {
    await p;
    return null;
  } catch (e) {
    return e instanceof LogStreamError ? e.code : "other";
  }
};

describe("aggregation", () => {
  it("buckets by UTC day, bot, path and status class", async () => {
    const text = [
      line("/a?x=1", 200, GPT),
      line("/a", 200, GPT),
      line("/a/", 404, GPT),
      line("/a", 200, CLAUDE),
      line("/a", 200, "Mozilla/5.0 Chrome/126"), // not a bot
      // 01:00 at +0530 is 19:30 UTC the day before
      line("/b", 200, GPT, "11/Oct/2026:01:00:00 +0530"),
    ].join("\n");
    const r = await run(chunked(text));
    expect(r.linesTotal).toBe(6);
    expect(r.linesParsed).toBe(6);
    expect(r.linesMatched).toBe(5);
    const find = (day: string, bot: string, path: string, sc: number) => r.rows.find((x) => x.day === day && x.bot === bot && x.path === path && x.status_class === sc)?.hits;
    expect(find("2026-10-10", "GPTBot", "/a", 2)).toBe(2);
    expect(find("2026-10-10", "GPTBot", "/a", 4)).toBe(1);
    expect(find("2026-10-10", "ClaudeBot", "/a", 2)).toBe(1);
    expect(find("2026-10-10", "GPTBot", "/b", 2)).toBe(1); // UTC day, not the +0530 date
    expect(r.periodFrom).toBe("2026-10-10");
    expect(r.periodTo).toBe("2026-10-10");
  });

  it("never carries IPs, referrers or query strings into the rows", async () => {
    const text = `${line("/p?email=a@b.com&token=SECRET", 200, GPT, undefined, "198.51.100.99")}\n`;
    const r = await run(chunked(text));
    const dump = JSON.stringify(r);
    expect(dump).not.toContain("198.51.100.99");
    expect(dump).not.toContain("SECRET");
    expect(dump).not.toContain("a@b.com");
  });

  it("keeps the busiest paths and folds the tail into (other)", () => {
    const agg = new Aggregator({ now: FIXED_NOW });
    const time = Date.UTC(2026, 9, 10);
    for (let i = 0; i < MAX_PATHS_PER_UPLOAD + 50; i++) {
      agg.countLine();
      agg.add({ time, path: `/p${i}`, status: 200, userAgent: GPT });
    }
    // Make /p0 the busiest so it must survive.
    for (let i = 0; i < 5; i++) agg.add({ time, path: "/p0", status: 200, userAgent: GPT });
    const r = agg.result();
    const paths = new Set(r.rows.map((x) => x.path));
    expect(paths.has("/p0")).toBe(true);
    expect(paths.has(OTHER_PATH)).toBe(true);
    expect(paths.size).toBeLessThanOrEqual(MAX_PATHS_PER_UPLOAD + 1);
    expect(r.pathsCapped).toBe(true);
    expect(r.rows.reduce((n, x) => n + x.hits, 0)).toBe(MAX_PATHS_PER_UPLOAD + 50 + 5);
  });

  it("maps status codes to classes", () => {
    expect([statusClass(200), statusClass(204), statusClass(301), statusClass(404), statusClass(503)]).toEqual([2, 2, 3, 4, 5]);
    expect(statusClass(99)).toBeNull();
    expect(statusClass(600)).toBeNull();
    expect(utcDay(Date.UTC(2026, 0, 2, 23, 59))).toBe("2026-01-02");
  });
});

describe("streaming", () => {
  it("reads a gzip file, however the chunks fall", async () => {
    const text = [line("/a", 200, GPT), line("/b", 500, CLAUDE)].join("\n") + "\n";
    const r = await run(chunked(gzipSync(Buffer.from(text)), 7));
    expect(r.linesMatched).toBe(2);
    expect(r.format).toBe("combined");
  });

  it("handles lines split across chunks and CRLF endings", async () => {
    const text = [line("/a", 200, GPT), line("/b", 200, GPT)].join("\r\n") + "\r\n";
    const r = await run(chunked(text, 5));
    expect(r.linesMatched).toBe(2);
  });

  it("reads a final line with no newline", async () => {
    const r = await run(chunked(line("/a", 200, GPT), 9));
    expect(r.linesMatched).toBe(1);
  });

  it("skips lines over 4 KB and counts them", async () => {
    const huge = `${line("/a", 200, GPT)} ${"x".repeat(6000)}`;
    const text = [line("/ok", 200, GPT), huge, line("/ok2", 200, GPT)].join("\n") + "\n";
    const r = await run(chunked(text, 1000));
    expect(r.linesMatched).toBe(2);
    expect(r.linesSkippedLong).toBe(1);
    expect(r.linesTotal).toBe(3);
  });

  it("stops a small gzip that expands past the cap (zip bomb)", async () => {
    const bomb = gzipSync(Buffer.alloc(3 * 1024 * 1024, 0x61));
    expect(bomb.length).toBeLessThan(20_000);
    expect(await codeOf(run(chunked(bomb, 4096), { maxDecompressedBytes: 1024 * 1024 }))).toBe("too_large_expanded");
  });

  it("rejects uploads over the raw limit", async () => {
    const big = new Uint8Array(200_000).fill(0x61);
    expect(await codeOf(run(chunked(big, 50_000), { maxRawBytes: 100_000 }))).toBe("too_large");
  });

  it("rejects binary content", async () => {
    const bin = new Uint8Array(4000);
    for (let i = 0; i < bin.length; i++) bin[i] = i % 251;
    expect(await codeOf(run(chunked(bin)))).toBe("binary");
  });

  it("rejects a broken gzip stream", async () => {
    const good = gzipSync(Buffer.from(line("/a", 200, GPT) + "\n"));
    const broken = new Uint8Array(good);
    broken.fill(0xff, 12);
    expect(await codeOf(run(chunked(broken, 10)))).toBe("bad_gzip");
  });

  it("times out on a slow stream", async () => {
    let t = 0;
    const now = () => (t += 40_000);
    const text = (line("/a", 200, GPT) + "\n").repeat(10);
    expect(await codeOf(run(chunked(text, 50), { maxMs: 60_000, now }))).toBe("timeout");
  });

  it("rejects empty input", async () => {
    expect(await codeOf(run(chunked("")))).toBe("no_lines");
  });

  it("reports zero parsed lines for text that is not a log", async () => {
    const r = await run(chunked("hello\nthis is not a log\n"));
    expect(r.linesTotal).toBe(2);
    expect(r.linesParsed).toBe(0);
    expect(r.rows).toEqual([]);
  });

  it("reads Cloudflare NDJSON and CSV through the same path", async () => {
    const nd = [
      JSON.stringify({ ClientRequestPath: "/a", ClientRequestUserAgent: GPT, EdgeResponseStatus: 200, EdgeStartTimestamp: "2026-09-01T12:00:00Z" }),
      JSON.stringify({ ClientRequestPath: "/b", ClientRequestUserAgent: "Chrome", EdgeResponseStatus: 200, EdgeStartTimestamp: "2026-09-01T12:00:01Z" }),
    ].join("\n");
    const r1 = await run(chunked(nd));
    expect(r1.format).toBe("cloudflare");
    expect(r1.linesMatched).toBe(1);
    const csv = `ClientRequestPath,ClientRequestUserAgent,EdgeResponseStatus,EdgeStartTimestamp\n/a,${GPT},200,2026-09-01T12:00:00Z\n`;
    const r2 = await run(chunked(csv));
    expect(r2.format).toBe("csv");
    expect(r2.linesMatched).toBe(1);
  });
});

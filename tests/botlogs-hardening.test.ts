import { gzipSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import {
  Aggregator,
  MAX_AGGREGATE_KEYS,
  MAX_LOG_AGE_DAYS,
  MAX_ROWS_PER_UPLOAD,
  OTHER_PATH,
} from "@/lib/botlogs/aggregate";
import { BOTS, classifyUserAgent, crawlerLabel } from "@/lib/botlogs/bots";
import { crawlVsCite } from "@/lib/botlogs/crawl-vs-cite";
import {
  LineParser,
  cleanPath,
  looksLikeIdentifier,
  parseClfTime,
  parseCombinedLine,
  parseJsonLine,
  parseTimestamp,
  redactSegments,
  unescapeLog,
} from "@/lib/botlogs/parse";
import { LogStreamError, MAX_DECOMPRESSED_BYTES, processLogStream } from "@/server/botlogs/stream";
import { parseBotSummary } from "@/lib/botlogs/summary";

const NOW = Date.UTC(2026, 9, 12, 12, 0, 0); // 12 Oct 2026
const NOW_FN = () => NOW;
const GPT = "Mozilla/5.0; compatible; GPTBot/1.1";
const clfLine = (path: string, ua = GPT, time = "10/Oct/2026:13:55:36 +0000", status = 200) => `1.2.3.4 - - [${time}] "GET ${path} HTTP/1.1" ${status} 100 "-" "${ua}"`;

async function* chunks(parts: (string | Uint8Array)[]): AsyncGenerator<Uint8Array> {
  for (const p of parts) yield typeof p === "string" ? new TextEncoder().encode(p) : p;
}
const run = (source: AsyncIterable<Uint8Array>, opts: Parameters<typeof processLogStream>[1] = {}) => processLogStream(source, { logNow: NOW_FN, ...opts });
const codeOf = async (p: Promise<unknown>) => {
  try {
    await p;
    return null;
  } catch (e) {
    return e instanceof LogStreamError ? e.code : "other";
  }
};

/* ------------------------------------------------------------ Vercel log drains */

describe("Vercel log-drain JSON", () => {
  // The documented shape: the request sits under `proxy`, userAgent is an array.
  const drain = {
    id: "1573817187330377061717300000",
    deploymentId: "dpl_233NRGRjVZX1caZrXWtz5g1TAksD",
    source: "lambda",
    host: "my-app.vercel.app",
    timestamp: 1573817187330,
    projectId: "prj_abc",
    level: "info",
    message: "GET /docs/intro 200",
    proxy: {
      timestamp: Date.UTC(2026, 9, 10, 8, 30, 0),
      method: "GET",
      scheme: "https",
      host: "my-app.vercel.app",
      path: "/docs/intro?utm=1&email=a@b.com",
      userAgent: ["Mozilla/5.0; compatible; GPTBot/1.1", "second"],
      referer: "https://secret.example/",
      statusCode: 200,
      clientIp: "203.0.113.9",
      region: "sfo1",
    },
  };
  it("parses the nested proxy record with an array user agent", () => {
    const hit = parseJsonLine(JSON.stringify(drain));
    expect(hit).not.toBeNull();
    expect(hit?.path).toBe("/docs/intro");
    expect(hit?.status).toBe(200);
    expect(hit?.userAgent).toBe("Mozilla/5.0; compatible; GPTBot/1.1");
  });
  it("keeps no IP, referrer or query string", () => {
    const dump = JSON.stringify(parseJsonLine(JSON.stringify(drain)));
    expect(dump).not.toContain("203.0.113.9");
    expect(dump).not.toContain("secret.example");
    expect(dump).not.toContain("a@b.com");
    expect(dump).not.toContain("utm");
  });
  it("parses a whole drain file end to end", async () => {
    const lines = Array.from({ length: 50 }, (_, i) => JSON.stringify({ ...drain, id: String(i) })).join("\n");
    const r = await run(chunks([lines]));
    expect(r.linesParsed).toBe(50);
    expect(r.linesMatched).toBe(50);
    expect(r.format).toBe("json");
    expect(r.rows[0]).toMatchObject({ bot: "GPTBot", path: "/docs/intro", day: "2026-10-10", hits: 50 });
  });
  it("still parses the flat shape and the nested request shape", () => {
    expect(parseJsonLine(JSON.stringify({ path: "/a", userAgent: GPT, statusCode: 200, timestamp: NOW }))?.path).toBe("/a");
    expect(parseJsonLine(JSON.stringify({ request: { path: "/b", userAgent: GPT }, statusCode: 404, timestamp: NOW }))?.status).toBe(404);
  });
  it("a user agent array with no string is not a hit", () => {
    expect(parseJsonLine(JSON.stringify({ path: "/a", userAgent: [1, 2], statusCode: 200, timestamp: NOW }))).toBeNull();
  });
});

/* ------------------------------------------------------------ timestamps */

describe("timestamp sanity", () => {
  it("rejects CLF years outside 2000 to 2100 (no wrap of 0 to 99 into 1900s)", () => {
    expect(parseClfTime("10/Oct/0099:13:55:36 +0000")).toBeNull();
    expect(parseClfTime("31/Dec/9999:23:59:59 +0000")).toBeNull();
    expect(parseClfTime("10/Oct/1999:13:55:36 +0000")).toBeNull();
    expect(parseClfTime("10/Oct/2026:13:55:36 +0000")).toBe(Date.UTC(2026, 9, 10, 13, 55, 36));
  });
  it("rejects ISO strings with extreme or tiny years so Postgres never sees an invalid day", () => {
    expect(parseTimestamp("+275760-09-13T00:00:00.000Z")).toBeNull();
    expect(parseTimestamp("0050-01-01T00:00:00Z")).toBeNull();
    expect(parseTimestamp("9999-12-31T00:00:00Z")).toBeNull();
    expect(parseTimestamp("2026-10-10T08:30:00Z")).toBe(Date.UTC(2026, 9, 10, 8, 30));
  });
  it("rejects a line with a garbage year at the parser level", () => {
    expect(parseCombinedLine(clfLine("/a", GPT, "31/Dec/9999:23:59:59 +0000"))).toBeNull();
  });
});

describe("accepted date window", () => {
  const hit = (ms: number, path = "/a") => ({ time: ms, path, status: 200, userAgent: GPT });
  it("ignores and counts lines older than 400 days or more than a day ahead", () => {
    const agg = new Aggregator({ now: NOW_FN });
    agg.add(hit(NOW - 100 * 86_400_000)); // fine
    agg.add(hit(NOW - (MAX_LOG_AGE_DAYS + 5) * 86_400_000)); // too old
    agg.add(hit(NOW + 30 * 86_400_000)); // future
    agg.add(hit(NOW + 3_600_000)); // an hour ahead: clock skew is fine
    const r = agg.result();
    expect(r.linesParsed).toBe(4);
    expect(r.linesOutOfRange).toBe(2);
    expect(r.linesMatched).toBe(2);
  });
  it("forged dates do not move the reported period", () => {
    const agg = new Aggregator({ now: NOW_FN });
    agg.add(hit(Date.UTC(2026, 9, 1)));
    agg.add(hit(Date.UTC(2099, 0, 1)));
    agg.add(hit(Date.UTC(2001, 0, 1)));
    const r = agg.result();
    expect(r.periodFrom).toBe("2026-10-01");
    expect(r.periodTo).toBe("2026-10-01");
  });
  it("the stream reports out-of-range lines", async () => {
    const text = [clfLine("/a"), clfLine("/b", GPT, "10/Oct/2020:00:00:00 +0000"), clfLine("/c", GPT, "10/Oct/2030:00:00:00 +0000")].join("\n");
    const r = await run(chunks([text]));
    expect(r.linesOutOfRange).toBe(2);
    expect(r.linesMatched).toBe(1);
  });
});

/* ------------------------------------------------------------ memory and row caps */

describe("aggregate caps", () => {
  it("caps distinct keys and keeps every hit", () => {
    const agg = new Aggregator({ now: NOW_FN });
    const paths = 600;
    const days = 380;
    let hits = 0;
    for (let d = 0; d < days; d++) {
      for (let p = 0; p < paths; p++) {
        agg.add({ time: NOW - d * 86_400_000, path: `/p${p}`, status: 200, userAgent: GPT });
        hits++;
      }
    }
    expect(hits).toBeGreaterThan(MAX_AGGREGATE_KEYS); // 228,000 distinct keys attempted
    const r = agg.result();
    expect(r.rows.reduce((n, x) => n + x.hits, 0)).toBe(hits);
    expect(r.rows.some((x) => x.path === OTHER_PATH)).toBe(true);
  });
  it("caps rows per upload by folding the smallest into (other), conserving every hit", () => {
    const agg = new Aggregator({ now: NOW_FN });
    const bots = ["GPTBot", "ClaudeBot", "PerplexityBot", "Bytespider"];
    let total = 0;
    // Distinct (day, bot, path, status) rows beyond the cap, but under the key cap: 4 bots x 380 days x 80 paths x 2 statuses = 243,200 > 200k, so use fewer paths.
    for (let d = 0; d < 380; d++) {
      for (const bot of bots) {
        for (let p = 0; p < 70; p++) {
          for (const status of [200, 404]) {
            agg.add({ time: NOW - d * 86_400_000, path: `/p${p}`, status, userAgent: `compatible; ${bot}/1.0` });
            total++;
          }
        }
      }
    }
    const r = agg.result();
    expect(r.rowsCapped).toBe(true);
    expect(r.rows.length).toBeLessThanOrEqual(MAX_ROWS_PER_UPLOAD);
    expect(r.rows.reduce((n, x) => n + x.hits, 0)).toBe(total);
    expect(r.rows.every((x) => x.hits > 0)).toBe(true);
  }, 60_000);
  it("does not cap a normal upload", () => {
    const agg = new Aggregator({ now: NOW_FN });
    for (let i = 0; i < 1000; i++) agg.add({ time: NOW - (i % 30) * 86_400_000, path: `/p${i % 200}`, status: 200, userAgent: GPT });
    const r = agg.result();
    expect(r.rowsCapped).toBe(false);
    expect(r.pathsCapped).toBe(false);
  });
});

/* ------------------------------------------------------------ stream: hash, deadline, first chunk */

describe("stream", () => {
  const body = [clfLine("/a"), clfLine("/b"), clfLine("/a", "compatible; ClaudeBot/1.0")].join("\n") + "\n";

  it("uses a 100 MB decompressed ceiling", () => {
    expect(MAX_DECOMPRESSED_BYTES).toBe(100 * 1024 * 1024);
  });
  it("hashes the decompressed content: plain and gzip of the same log match", async () => {
    const plain = await run(chunks([body]));
    const zipped = await run(chunks([gzipSync(Buffer.from(body))]));
    expect(plain.contentSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(zipped.contentSha256).toBe(plain.contentSha256);
  });
  it("hashes differently for different content, and ignores how the bytes are chunked", async () => {
    const a = await run(chunks([body]));
    const b = await run(chunks([body + clfLine("/c") + "\n"]));
    const c = await run(chunks(body.split("").map((ch) => ch)));
    expect(b.contentSha256).not.toBe(a.contentSha256);
    expect(c.contentSha256).toBe(a.contentSha256);
  });
  it("accepts a first chunk of one byte (gzip magic across chunks)", async () => {
    const gz = gzipSync(Buffer.from(body));
    const r = await run(chunks([gz.subarray(0, 1), gz.subarray(1, 2), gz.subarray(2)]));
    expect(r.linesMatched).toBe(3);
  });
  it("accepts empty leading chunks", async () => {
    const r = await run(chunks([new Uint8Array(0), new Uint8Array(0), body]));
    expect(r.linesMatched).toBe(3);
    const gz = gzipSync(Buffer.from(body));
    const g = await run(chunks([new Uint8Array(0), gz]));
    expect(g.linesMatched).toBe(3);
  });
  it("an empty file is refused, and a one-byte file yields no log lines", async () => {
    expect(await codeOf(run(chunks([new Uint8Array(0)])))).toBe("no_lines");
    expect(await codeOf(run(chunks([])))).toBe("no_lines");
    const r = await run(chunks(["x"]));
    expect(r.linesParsed).toBe(0); // the route answers "unrecognised" for this
  });
  it("times out a body that stops sending, without waiting for the next chunk", async () => {
    async function* stalled(): AsyncGenerator<Uint8Array> {
      yield new TextEncoder().encode(clfLine("/a") + "\n");
      await new Promise(() => undefined); // never sends again
    }
    const t = performance.now();
    expect(await codeOf(run(stalled(), { maxMs: 250 }))).toBe("timeout");
    expect(performance.now() - t).toBeLessThan(2000);
  });
  it("times out a body that never sends its first byte", async () => {
    async function* silent(): AsyncGenerator<Uint8Array> {
      await new Promise(() => undefined);
      yield new Uint8Array(0);
    }
    expect(await codeOf(run(silent(), { maxMs: 200 }))).toBe("timeout");
  });
  it("counts lines skipped for length and surfaces them", async () => {
    const long = `${clfLine("/a")}\n1.2.3.4 - - [10/Oct/2026:13:55:36 +0000] "GET /${"x".repeat(5000)} HTTP/1.1" 200 1 "-" "${GPT}"\n${clfLine("/b")}\n`;
    const r = await run(chunks([long]));
    expect(r.linesSkippedLong).toBe(1);
    expect(r.linesMatched).toBe(2);
  });
  it("a bomb over the ceiling is still refused", async () => {
    const bomb = gzipSync(Buffer.alloc(3 * 1024 * 1024, "a\n"));
    expect(await codeOf(run(chunks([bomb]), { maxDecompressedBytes: 1024 * 1024 }))).toBe("too_large_expanded");
  });
});

/* ------------------------------------------------------------ log escapes */

describe("log escapes", () => {
  it("decodes nginx \\xNN escapes and Apache backslash escapes", () => {
    expect(unescapeLog('quote \\x22 here')).toBe('quote " here');
    expect(unescapeLog("a\\x20b")).toBe("a b");
    expect(unescapeLog('say \\"hi\\"')).toBe('say "hi"');
    expect(unescapeLog("back\\\\slash")).toBe("back\\slash");
  });
  it("reads a user agent containing an escaped quote", () => {
    const line = `1.2.3.4 - - [10/Oct/2026:13:55:36 +0000] "GET /a HTTP/1.1" 200 1 "-" "Bot \\x22GPTBot/1.1\\x22 test"`;
    const hit = parseCombinedLine(line);
    expect(hit?.userAgent).toBe('Bot "GPTBot/1.1" test');
    expect(classifyUserAgent(hit?.userAgent ?? "")?.name).toBe("GPTBot");
  });
  it("does not leave a stray 'x22' in the user agent", () => {
    const hit = parseCombinedLine(`1.2.3.4 - - [10/Oct/2026:13:55:36 +0000] "GET /a HTTP/1.1" 200 1 "-" "A\\x22B"`);
    expect(hit?.userAgent).toBe('A"B');
  });
});

/* ------------------------------------------------------------ classification */

describe("classifyUserAgent", () => {
  const name = (ua: string) => classifyUserAgent(ua)?.name ?? null;
  it("matches the GoogleOther variants", () => {
    expect(name("Mozilla/5.0 (compatible; GoogleOther)")).toBe("GoogleOther");
    expect(name("GoogleOther-Image/1.0")).toBe("GoogleOther");
    expect(name("GoogleOther-Video/1.0")).toBe("GoogleOther");
    expect(name("Mozilla/5.0 (compatible; GoogleOtherX)")).toBeNull();
  });
  it("knows OAI-AdsBot, Claude-Web and ChatGPT-User versions", () => {
    expect(name("Mozilla/5.0; OAI-AdsBot/1.0")).toBe("OAI-AdsBot");
    expect(name("Claude-Web/1.0")).toBe("Claude-Web");
    expect(name("Mozilla/5.0 AppleWebKit/537.36; compatible; ChatGPT-User/1.0; +https://openai.com/bot")).toBe("ChatGPT-User");
    expect(name("ChatGPT-User/2.0")).toBe("ChatGPT-User");
  });
  it("picks the token that appears first when a user agent names two bots", () => {
    expect(name("Perplexity-User PerplexityBot")).toBe("Perplexity-User");
    expect(name("PerplexityBot Perplexity-User")).toBe("PerplexityBot");
    expect(name("Mozilla/5.0 compatible; ClaudeBot/1.0 Claude-User/1.0")).toBe("ClaudeBot");
    expect(name("Mozilla/5.0 compatible; Claude-User/1.0 ClaudeBot/1.0")).toBe("Claude-User");
  });
  it("still refuses look-alikes and ordinary browsers", () => {
    expect(name("notGPTBot/1.0")).toBeNull();
    expect(name("MyGPTBotFake")).toBeNull();
    expect(name("GPTBots")).toBeNull();
    expect(name("Mozilla/5.0 (Windows NT 10.0) Chrome/126 Safari/537.36")).toBeNull();
    expect(name("Googlebot/2.1")).toBeNull();
    expect(name("")).toBeNull();
  });
  it("has a label for every bot", () => {
    for (const b of BOTS) expect(crawlerLabel(b).length).toBeGreaterThan(3);
  });
});

/* ------------------------------------------------------------ path redaction */

describe("path redaction", () => {
  it("blanks emails, uuids, hex and base64-like tokens", () => {
    expect(cleanPath("/users/jane@example.com/profile")).toBe("/users/:redacted/profile");
    expect(cleanPath("/orders/3f2504e0-4f89-11d3-9a0c-0305e82c3301")).toBe("/orders/:redacted");
    expect(cleanPath("/reset/5d41402abc4b2a76b9719d911017c592")).toBe("/reset/:redacted");
    expect(cleanPath("/invite/aB3dE5gH7jK9mN1pQ3sT5vW7")).toBe("/invite/:redacted");
    expect(cleanPath("/reports/AbCdEfGhIjKlMnOpQrStUv12_3")).toBe("/reports/:redacted");
  });
  it("drops path parameters such as session ids", () => {
    expect(cleanPath("/cart;jsessionid=ABC123DEF456")).toBe("/cart");
    expect(cleanPath("/a/b;sid=xyz/c")).toBe("/a/b/c");
  });
  it("leaves normal pages and long slugs alone", () => {
    expect(cleanPath("/")).toBe("/");
    expect(cleanPath("/blog/how-to-choose-prompts-to-track-ai-visibility")).toBe("/blog/how-to-choose-prompts-to-track-ai-visibility");
    expect(cleanPath("/blog/top-10-crm-tools-in-india-for-2026-teams")).toBe("/blog/top-10-crm-tools-in-india-for-2026-teams");
    expect(cleanPath("/product/visibility-tracking")).toBe("/product/visibility-tracking");
    expect(cleanPath("/docs/v2/getting-started")).toBe("/docs/v2/getting-started");
    expect(cleanPath("/compare/peec-ai-alternative-india")).toBe("/compare/peec-ai-alternative-india");
  });
  it("merges many different identifiers into one page", () => {
    const a = cleanPath("/orders/3f2504e0-4f89-11d3-9a0c-0305e82c3301/invoice");
    const b = cleanPath("/orders/7c9e6679-7425-40de-944b-e07fc1f90ae7/invoice");
    expect(a).toBe(b);
  });
  it("redactSegments and looksLikeIdentifier are consistent", () => {
    expect(redactSegments("/a/b@c.io")).toBe("/a/:redacted");
    expect(looksLikeIdentifier("hello-world")).toBe(false);
    expect(looksLikeIdentifier("g".repeat(30))).toBe(false); // one long word, no digits, not hex
    expect(looksLikeIdentifier("a".repeat(30))).toBe(true); // 30 hex characters
    expect(looksLikeIdentifier("0123456789abcdef01234567")).toBe(true);
  });
  it("redaction runs on every format (combined line)", () => {
    expect(parseCombinedLine(clfLine("/u/jane@x.com/settings?token=abc"))?.path).toBe("/u/:redacted/settings");
  });
});

/* ------------------------------------------------------------ crawled vs cited */

describe("crawl vs cite uses the full crawled list", () => {
  it("does not call a crawled page 'cited but not crawled' (196-page scenario)", () => {
    const crawledPaths = Array.from({ length: 196 }, (_, i) => ({ path: i < 100 ? `/blog/post-${i}` : `/docs/topic-${i - 100}`, hits: 200 - i }));
    const summary = parseBotSummary({
      empty: false,
      period_from: "2026-09-01",
      period_to: "2026-09-30",
      days: 30,
      totals: { hits: 1000, bots: 3, paths: 196, error_hits: 0 },
      other_hits: 12,
      crawled_paths: crawledPaths,
      top_paths: crawledPaths.slice(0, 50).map((p) => ({ ...p, s2: p.hits, s3: 0, s4: 0, s5: 0, bots: 1 })),
      uploads: 1,
    });
    expect(summary?.crawledPaths).toHaveLength(196);
    expect(summary?.otherHits).toBe(12);
    const cited = [{ url: "https://acme.com/blog/post-90", domain: "acme.com" }, { url: "https://acme.com/docs/topic-80", domain: "acme.com" }, { url: "https://acme.com/never-crawled", domain: "acme.com" }];
    const r = crawlVsCite(summary!.crawledPaths, cited, ["acme.com"]);
    expect(r?.citedNotCrawled.map((x) => x.path)).toEqual(["/never-crawled"]);
    expect(r?.both.map((x) => x.path).sort()).toEqual(["/blog/post-90", "/docs/topic-80"]);
    // The old input (the top 50 only) got this wrong:
    const old = crawlVsCite(summary!.topPaths.map((p) => ({ path: p.path, hits: p.hits })), cited, ["acme.com"]);
    expect(old?.citedNotCrawled.length).toBeGreaterThan(1);
  });
  it("still reads the older array-of-strings shape", () => {
    const s = parseBotSummary({ empty: false, totals: {}, crawled_paths: ["/a", "/b"], uploads: 0 });
    expect(s?.crawledPaths).toEqual([{ path: "/a", hits: 0 }, { path: "/b", hits: 0 }]);
  });
  it("ignores malformed crawled_paths entries and defaults other_hits to zero", () => {
    const s = parseBotSummary({ empty: false, totals: {}, crawled_paths: [null, 7, { hits: 3 }, { path: "/ok", hits: 2 }], uploads: 0 });
    expect(s?.crawledPaths).toEqual([{ path: "/ok", hits: 2 }]);
    expect(s?.otherHits).toBe(0);
  });
});

/* ------------------------------------------------------------ mixed input still parses */

describe("LineParser regression", () => {
  it("still reads combined, cloudflare json and csv lines", () => {
    const p = new LineParser();
    expect(p.parse(clfLine("/a"))?.path).toBe("/a");
    expect(new LineParser().parse(JSON.stringify({ ClientRequestPath: "/x", ClientRequestUserAgent: GPT, EdgeResponseStatus: 200, EdgeStartTimestamp: "2026-10-10T08:00:00Z" }))?.path).toBe("/x");
    const csv = new LineParser();
    expect(csv.parse("ClientRequestPath,ClientRequestUserAgent,EdgeResponseStatus,EdgeStartTimestamp")).toBeNull();
    expect(csv.parse(`/y,"${GPT}",200,2026-10-10T08:00:00Z`)?.path).toBe("/y");
  });
});

vi.setConfig({ testTimeout: 30_000 });
